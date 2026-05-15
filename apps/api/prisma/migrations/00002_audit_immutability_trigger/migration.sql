-- Audit immutability — make audit_events append-only.
-- BEFORE UPDATE/DELETE triggers raise an exception, even for SUPER_ADMIN
-- via the application. SUPER_ADMIN reads are themselves audited via
-- application-layer meta-audit.
--
-- This trigger is the DB-level enforcement layer. The application also
-- grants only INSERT + SELECT on audit_events to the `app_runtime` role
-- (see security setup).
--
-- DROP TRIGGER IF EXISTS … CREATE TRIGGER is used in lieu of
-- "CREATE OR REPLACE TRIGGER" (unsupported on Postgres) to keep
-- this migration idempotent at boot.

CREATE OR REPLACE FUNCTION audit_events_immutable()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_events is append-only (trigger %)', TG_OP
    USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS audit_events_block_update ON audit_events;
CREATE TRIGGER audit_events_block_update
  BEFORE UPDATE ON audit_events
  FOR EACH ROW
  EXECUTE FUNCTION audit_events_immutable();

DROP TRIGGER IF EXISTS audit_events_block_delete ON audit_events;
CREATE TRIGGER audit_events_block_delete
  BEFORE DELETE ON audit_events
  FOR EACH ROW
  EXECUTE FUNCTION audit_events_immutable();
