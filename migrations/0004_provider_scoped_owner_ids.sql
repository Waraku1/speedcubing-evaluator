BEGIN;

ALTER TABLE saved_analyses
  ADD CONSTRAINT saved_analyses_owner_id_v2 CHECK (
    owner_id COLLATE "C" ~ '^(github:[0-9]{1,20}|google:[A-Za-z0-9_-]{1,255})$'
  ),
  DROP CONSTRAINT saved_analyses_owner_id_v1;

ALTER TABLE procedure_logs
  ADD CONSTRAINT procedure_logs_owner_id_v2 CHECK (
    owner_id COLLATE "C" ~ '^(github:[0-9]{1,20}|google:[A-Za-z0-9_-]{1,255})$'
  ),
  DROP CONSTRAINT procedure_logs_owner_id_v1;

COMMIT;
