-- Seat-count sync: keep subscriptions.seat_count in lockstep with the
-- count of paid roles in workspace_members. Only meaningful for Enterprise
-- plan (per-seat billing); Free / Pro have fixed inclusions.
--
-- A "paid role" = workspace_owner | workspace_admin | workspace_reviewer.
-- workspace_member counts as a paid seat as well in MVP.
-- All roles consume one seat. (Adjust if free roles are introduced.)
--
-- DROP TRIGGER IF EXISTS … CREATE TRIGGER pattern keeps this idempotent
-- at boot (Postgres has no CREATE OR REPLACE TRIGGER).

CREATE OR REPLACE FUNCTION sync_subscription_seat_count(p_workspace_id uuid)
RETURNS void AS $$
DECLARE
  active_count int;
BEGIN
  SELECT COUNT(*) INTO active_count
  FROM workspace_members
  WHERE workspace_id = p_workspace_id AND removed_at IS NULL;

  UPDATE subscriptions
  SET seat_count = GREATEST(active_count, 1),
      updated_at = now()
  WHERE workspace_id = p_workspace_id
    AND plan = 'enterprise';
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION workspace_members_seat_sync()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM sync_subscription_seat_count(OLD.workspace_id);
    RETURN OLD;
  ELSE
    PERFORM sync_subscription_seat_count(NEW.workspace_id);
    RETURN NEW;
  END IF;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS workspace_members_seat_sync_ins ON workspace_members;
CREATE TRIGGER workspace_members_seat_sync_ins
  AFTER INSERT ON workspace_members
  FOR EACH ROW
  EXECUTE FUNCTION workspace_members_seat_sync();

DROP TRIGGER IF EXISTS workspace_members_seat_sync_upd ON workspace_members;
CREATE TRIGGER workspace_members_seat_sync_upd
  AFTER UPDATE OF removed_at ON workspace_members
  FOR EACH ROW
  EXECUTE FUNCTION workspace_members_seat_sync();

DROP TRIGGER IF EXISTS workspace_members_seat_sync_del ON workspace_members;
CREATE TRIGGER workspace_members_seat_sync_del
  AFTER DELETE ON workspace_members
  FOR EACH ROW
  EXECUTE FUNCTION workspace_members_seat_sync();
