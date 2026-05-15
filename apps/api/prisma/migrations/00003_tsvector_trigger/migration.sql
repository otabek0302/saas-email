-- tsvector maintenance for extracted_records.search_tsv
-- Indexes the procurement fields + the linked raw_emails.subject for FTS.
--
-- Acceptance target: sub-500ms p95 search on first 10k records.
--
-- DROP TRIGGER IF EXISTS … CREATE TRIGGER pattern keeps this idempotent
-- at boot (Postgres has no CREATE OR REPLACE TRIGGER).

CREATE OR REPLACE FUNCTION extracted_records_tsv_update()
RETURNS TRIGGER AS $$
DECLARE
  subj text;
BEGIN
  SELECT COALESCE(subject, '') INTO subj
  FROM raw_emails
  WHERE id = NEW.raw_email_id;

  NEW.search_tsv :=
    setweight(to_tsvector('simple', COALESCE(NEW.fields->>'supplier', '')), 'A') ||
    setweight(to_tsvector('simple', COALESCE(NEW.fields->>'product_or_sku', '')), 'A') ||
    setweight(to_tsvector('simple', subj), 'B') ||
    setweight(to_tsvector('simple', COALESCE(NEW.fields->>'payment_terms', '')), 'C') ||
    setweight(to_tsvector('simple', COALESCE(NEW.fields->>'lead_time', '')), 'C');

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS extracted_records_tsv_ins ON extracted_records;
CREATE TRIGGER extracted_records_tsv_ins
  BEFORE INSERT ON extracted_records
  FOR EACH ROW
  EXECUTE FUNCTION extracted_records_tsv_update();

DROP TRIGGER IF EXISTS extracted_records_tsv_upd ON extracted_records;
CREATE TRIGGER extracted_records_tsv_upd
  BEFORE UPDATE OF fields, raw_email_id ON extracted_records
  FOR EACH ROW
  EXECUTE FUNCTION extracted_records_tsv_update();

-- GIN index for sub-500ms FTS
CREATE INDEX IF NOT EXISTS extracted_records_search_tsv_idx
  ON extracted_records USING GIN (search_tsv);

-- Also speed up jsonb containment filters on fields
CREATE INDEX IF NOT EXISTS extracted_records_fields_idx
  ON extracted_records USING GIN (fields jsonb_path_ops);
