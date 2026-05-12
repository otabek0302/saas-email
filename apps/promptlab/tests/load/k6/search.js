/**
 * PromptLab search load test — 200 RPS sustained, p95 < 500ms.
 *
 * Threshold contract (TASK-151 + TR-NFR-03):
 *   - p95 < 500ms (the SoW NFR target on first 10k records)
 *   - error rate < 1%
 *   - 200 RPS sustained for 3 minutes
 *
 * Prereqs:
 *   - K6_AUTH_TOKEN exported (workspace-scoped session cookie or PAT)
 *   - Target environment seeded with ≥ 10k records (use the e2e seeder)
 *
 * Run:
 *   K6_BASE_URL=https://staging.trypromptlab.com \
 *   K6_AUTH_TOKEN=... \
 *   k6 run search.js
 */

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.K6_BASE_URL || 'http://localhost:4000';
const TOKEN = __ENV.K6_AUTH_TOKEN || '';

const QUERIES = [
  'supplier:acme',
  'currency:USD',
  'incoterm:FOB',
  'SKU-1234',
  'FOB Shanghai',
  'invoice 2026',
  'payment:net30',
  'quantity:>=1000',
];

export const options = {
  scenarios: {
    search_load: {
      executor: 'constant-arrival-rate',
      rate: 200,
      timeUnit: '1s',
      duration: '3m',
      preAllocatedVUs: 200,
      maxVUs: 400,
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.01'],
    'search_success_rate': ['rate>0.99'],
  },
};

const successRate = new Rate('search_success_rate');
const latency = new Trend('search_latency_ms');

export default function () {
  const q = QUERIES[Math.floor(Math.random() * QUERIES.length)];
  const url = `${BASE_URL}/api/inbox/extracted?q=${encodeURIComponent(q)}&limit=25&offset=0`;
  const res = http.get(url, {
    headers: {
      authorization: TOKEN ? `Bearer ${TOKEN}` : '',
      'x-load-test': 'k6-search',
    },
  });
  latency.add(res.timings.duration);
  const ok = check(res, {
    'status 200': (r) => r.status === 200,
    'has rows array': (r) => {
      try {
        const j = r.json();
        return Array.isArray(j.rows ?? j.items ?? j.data);
      } catch (_e) {
        return false;
      }
    },
  });
  successRate.add(ok);
  sleep(Math.random() * 0.02);
}
