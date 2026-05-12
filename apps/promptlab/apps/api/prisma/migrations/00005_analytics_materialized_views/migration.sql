-- S5 ANALYTICS-SERVICE — TASK-112
-- ------------------------------------------------------------------
-- Custom in-house analytics: append-only fact tables + materialized
-- views. The application writes fact rows on every business event
-- (see modules/analytics/sinks.ts). MVs aggregate the facts (and the
-- subscriptions OLTP table for MRR) and are refreshed CONCURRENTLY
-- every 15 minutes by refresh.cron.ts.
--
-- HARD CONTRACT
--   * Analytics reads only analytics_* and mv_*. No cross-module
--     JOINs in MV definitions except mv_mrr_snapshot which inspects
--     `subscriptions` (the canonical billing-state table; the only
--     way to compute "active subs / MRR" without losing fidelity).
--   * Each MV carries a UNIQUE INDEX so REFRESH MATERIALIZED VIEW
--     CONCURRENTLY can run without long write-locks.
--   * Idempotent — every statement uses IF NOT EXISTS or replaces.
--
-- Naming conventions: column names below MUST stay in sync with
-- apps/api/src/modules/analytics/repository.ts.

-- ══════════════════════════════════════════════════════════════════
--  Fact tables (event projections — append-only)
-- ══════════════════════════════════════════════════════════════════

-- Signup / activation funnel ----------------------------------------
CREATE TABLE IF NOT EXISTS analytics_signup_facts (
  user_id     uuid        PRIMARY KEY,
  occurred_at timestamptz NOT NULL,
  verified    boolean     NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS analytics_signup_facts_occurred_at_idx
  ON analytics_signup_facts (occurred_at);

-- Subscription lifecycle --------------------------------------------
CREATE TABLE IF NOT EXISTS analytics_subscription_facts (
  id              bigserial   PRIMARY KEY,
  workspace_id    uuid        NOT NULL,
  action          text        NOT NULL,
  occurred_at     timestamptz NOT NULL,
  mrr_delta_cents integer     NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS analytics_subscription_facts_ws_occurred_idx
  ON analytics_subscription_facts (workspace_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS analytics_subscription_facts_action_occurred_idx
  ON analytics_subscription_facts (action, occurred_at DESC);

-- Mailbox sync runs -------------------------------------------------
CREATE TABLE IF NOT EXISTS analytics_sync_facts (
  id           bigserial   PRIMARY KEY,
  account_id   uuid        NOT NULL,
  workspace_id uuid        NOT NULL,
  action       text        NOT NULL,
  occurred_at  timestamptz NOT NULL,
  duration_ms  integer     NULL
);

CREATE INDEX IF NOT EXISTS analytics_sync_facts_account_occurred_idx
  ON analytics_sync_facts (account_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS analytics_sync_facts_occurred_at_idx
  ON analytics_sync_facts (occurred_at);

-- LLM extraction runs (cost per workspace+provider) -----------------
CREATE TABLE IF NOT EXISTS analytics_extraction_facts (
  id           bigserial   PRIMARY KEY,
  workspace_id uuid        NOT NULL,
  provider     text        NOT NULL,
  occurred_at  timestamptz NOT NULL,
  cost_cents   integer     NOT NULL DEFAULT 0,
  tokens_in    integer     NOT NULL DEFAULT 0,
  tokens_out   integer     NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS analytics_extraction_facts_ws_occurred_idx
  ON analytics_extraction_facts (workspace_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS analytics_extraction_facts_occurred_at_idx
  ON analytics_extraction_facts (occurred_at);

-- Export volume -----------------------------------------------------
CREATE TABLE IF NOT EXISTS analytics_export_facts (
  id           bigserial   PRIMARY KEY,
  workspace_id uuid        NOT NULL,
  format       text        NOT NULL,
  action       text        NOT NULL,
  occurred_at  timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS analytics_export_facts_ws_occurred_idx
  ON analytics_export_facts (workspace_id, occurred_at DESC);

-- ══════════════════════════════════════════════════════════════════
--  Materialized views
--
--  Action-name vocabulary used in the WHERE clauses below mirrors the
--  EVENT_NAMES constants emitted by other services and persisted by
--  modules/analytics/sinks.ts (e.g. 'subscription.trial.started',
--  'account.sync.completed'). Do NOT replace these strings without
--  touching sinks.ts in lockstep.
-- ══════════════════════════════════════════════════════════════════

-- mv_mrr_snapshot ----------------------------------------------------
-- One-row snapshot of recurring revenue, active subscriptions, churn.
-- MRR is derived from the canonical `subscriptions` table because that
-- is the only source of truth for "active right now". A CASE expression
-- maps plan + billing_cycle + seat_count → monthly recurring cents.
--
-- Pricing assumptions (mirrors product pricing page; revisit when
-- billing changes):
--   trial / free / custom  → €0
--   pro     monthly         → €19   per workspace
--   pro     yearly          → €190  per workspace ÷ 12 = ~€15.83
--   enterprise monthly      → €49   per seat
--   enterprise yearly       → €490  per seat ÷ 12 = ~€40.83
-- Cents are integer-truncated to keep the math deterministic.
DROP MATERIALIZED VIEW IF EXISTS mv_mrr_snapshot;
CREATE MATERIALIZED VIEW mv_mrr_snapshot AS
WITH plan_mrr AS (
  SELECT
    CASE
      WHEN s.plan = 'pro'        AND s.billing_cycle = 'monthly' THEN 1900
      WHEN s.plan = 'pro'        AND s.billing_cycle = 'yearly'  THEN 19000 / 12
      WHEN s.plan = 'enterprise' AND s.billing_cycle = 'monthly' THEN 4900  * GREATEST(s.seat_count, 1)
      WHEN s.plan = 'enterprise' AND s.billing_cycle = 'yearly'  THEN (49000 / 12) * GREATEST(s.seat_count, 1)
      ELSE 0
    END AS mrr_cents,
    s.status,
    s.updated_at
  FROM subscriptions s
)
SELECT
  COALESCE(SUM(mrr_cents) FILTER (WHERE status = 'active'), 0)::bigint           AS mrr_cents,
  (COALESCE(SUM(mrr_cents) FILTER (WHERE status = 'active'), 0) * 12)::bigint    AS arr_cents,
  COUNT(*) FILTER (WHERE status = 'active')::bigint                              AS active_subscriptions,
  COUNT(*) FILTER (
    WHERE status = 'canceled'
      AND updated_at >= now() - INTERVAL '30 days'
  )::bigint                                                                       AS churn_30d,
  now() AS as_of
FROM plan_mrr;

CREATE UNIQUE INDEX IF NOT EXISTS mv_mrr_snapshot_as_of_idx
  ON mv_mrr_snapshot (as_of);

-- mv_trial_funnel ---------------------------------------------------
-- Three rows: signup → trial → conversion funnels for 7d / 30d / 90d.
DROP MATERIALIZED VIEW IF EXISTS mv_trial_funnel;
CREATE MATERIALIZED VIEW mv_trial_funnel AS
WITH windows(window_days) AS (
  VALUES (7), (30), (90)
)
SELECT
  w.window_days::integer AS window_days,
  (
    SELECT COUNT(*)::bigint
    FROM analytics_signup_facts s
    WHERE s.occurred_at >= now() - (w.window_days || ' days')::interval
  ) AS total_signups,
  (
    SELECT COUNT(*)::bigint
    FROM analytics_subscription_facts f
    WHERE f.action = 'subscription.trial.started'
      AND f.occurred_at >= now() - (w.window_days || ' days')::interval
  ) AS trial_started,
  (
    SELECT COUNT(*)::bigint
    FROM analytics_subscription_facts f
    WHERE f.action = 'subscription.trial.extended'
      AND f.occurred_at >= now() - (w.window_days || ' days')::interval
  ) AS trial_extended_to_7,
  (
    SELECT COUNT(*)::bigint
    FROM analytics_subscription_facts f
    WHERE f.action = 'subscription.upgraded'
      AND f.occurred_at >= now() - (w.window_days || ' days')::interval
  ) AS trial_converted,
  (
    SELECT COUNT(*)::bigint
    FROM analytics_subscription_facts f
    WHERE f.action = 'subscription.trial.expired'
      AND f.occurred_at >= now() - (w.window_days || ' days')::interval
  ) AS trial_expired_to_free
FROM windows w;

CREATE UNIQUE INDEX IF NOT EXISTS mv_trial_funnel_window_idx
  ON mv_trial_funnel (window_days);

-- mv_sync_health ----------------------------------------------------
-- Per-account 24h success rate, median latency, and failure count.
DROP MATERIALIZED VIEW IF EXISTS mv_sync_health;
CREATE MATERIALIZED VIEW mv_sync_health AS
SELECT
  account_id,
  -- Surface the workspace_id for the account that appears most often
  -- in the window. In practice an account belongs to exactly one
  -- workspace, but using MIN() keeps the GROUP BY deterministic.
  MIN(workspace_id) AS workspace_id,
  CASE
    WHEN COUNT(*) FILTER (WHERE action IN ('account.sync.completed', 'account.sync.failed')) = 0
      THEN 1.0
    ELSE
      (COUNT(*) FILTER (WHERE action = 'account.sync.completed'))::numeric
      / COUNT(*) FILTER (WHERE action IN ('account.sync.completed', 'account.sync.failed'))::numeric
  END                                                                                 AS success_rate_24h,
  COALESCE(
    percentile_cont(0.5) WITHIN GROUP (ORDER BY duration_ms) FILTER (WHERE duration_ms IS NOT NULL),
    0
  )::integer                                                                          AS median_latency_ms,
  COUNT(*) FILTER (WHERE action = 'account.sync.failed')::bigint                      AS failures_24h
FROM analytics_sync_facts
WHERE occurred_at >= now() - INTERVAL '24 hours'
GROUP BY account_id;

CREATE UNIQUE INDEX IF NOT EXISTS mv_sync_health_account_idx
  ON mv_sync_health (account_id);

-- mv_llm_cost -------------------------------------------------------
-- Daily LLM cost rollup by workspace + provider, last 365 days.
DROP MATERIALIZED VIEW IF EXISTS mv_llm_cost;
CREATE MATERIALIZED VIEW mv_llm_cost AS
SELECT
  workspace_id,
  provider,
  SUM(cost_cents)::bigint                                AS cost_cents,
  SUM(tokens_in)::bigint                                 AS tokens_in,
  SUM(tokens_out)::bigint                                AS tokens_out,
  COUNT(*)::bigint                                       AS runs,
  (date_trunc('day', occurred_at))::date                 AS day
FROM analytics_extraction_facts
WHERE occurred_at >= now() - INTERVAL '365 days'
GROUP BY workspace_id, provider, (date_trunc('day', occurred_at))::date;

CREATE UNIQUE INDEX IF NOT EXISTS mv_llm_cost_ws_provider_day_idx
  ON mv_llm_cost (workspace_id, provider, day);

-- mv_exports --------------------------------------------------------
-- Daily completed-export count per workspace + format, last 365 days.
DROP MATERIALIZED VIEW IF EXISTS mv_exports;
CREATE MATERIALIZED VIEW mv_exports AS
SELECT
  workspace_id,
  format,
  COUNT(*)::bigint                                       AS count,
  (date_trunc('day', occurred_at))::date                 AS day
FROM analytics_export_facts
WHERE action = 'export.downloaded'
  AND occurred_at >= now() - INTERVAL '365 days'
GROUP BY workspace_id, format, (date_trunc('day', occurred_at))::date;

CREATE UNIQUE INDEX IF NOT EXISTS mv_exports_ws_format_day_idx
  ON mv_exports (workspace_id, format, day);

-- ══════════════════════════════════════════════════════════════════
--  Initial populate (without CONCURRENTLY — empty MVs cannot be
--  refreshed concurrently for the first time).
-- ══════════════════════════════════════════════════════════════════

REFRESH MATERIALIZED VIEW mv_mrr_snapshot;
REFRESH MATERIALIZED VIEW mv_trial_funnel;
REFRESH MATERIALIZED VIEW mv_sync_health;
REFRESH MATERIALIZED VIEW mv_llm_cost;
REFRESH MATERIALIZED VIEW mv_exports;
