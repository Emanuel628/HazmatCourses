-- Why a renewal notice stopped, so employers can tell a failed send from a
-- withheld one. Rows stopped before this migration keep a null reason.
BEGIN;
ALTER TABLE training_notification_outbox ADD COLUMN stopped_reason text
 CHECK (stopped_reason IN ('delivery_failed','withdrawn','access_revoked','contact_changed','superseded'));
COMMIT;
