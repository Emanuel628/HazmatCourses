-- Keep the existing per-evidence notice history, but require explicit tenant
-- authorization and current exact contact identity before any delivery.
BEGIN;
CREATE TABLE renewal_notice_preferences (
 employer_id uuid PRIMARY KEY REFERENCES employers(id),
 enabled boolean NOT NULL DEFAULT false,
 include_overdue boolean NOT NULL DEFAULT false,
 enabled_on date,
 version bigint NOT NULL DEFAULT 1 CHECK (version>0),
 changed_by uuid NOT NULL REFERENCES accounts(id),
 changed_at timestamptz NOT NULL DEFAULT now(),
 last_leased_at timestamptz,
 CHECK ((enabled AND enabled_on IS NOT NULL) OR (NOT enabled AND enabled_on IS NULL AND NOT include_overdue))
);
ALTER TABLE renewal_notice_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE renewal_notice_preferences FORCE ROW LEVEL SECURITY;
CREATE POLICY renewal_preferences_tenant ON renewal_notice_preferences
 USING (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid)
 WITH CHECK (employer_id=nullif(current_setting('app.employer_id',true),'')::uuid);
REVOKE ALL ON renewal_notice_preferences FROM PUBLIC;
-- verified_at alone is NOT ownership proof: the temporary registration bypass
-- sets it without email confirmation. Successful verification consumes a token
-- and sets verified_at in the same transaction, using the same now().
CREATE FUNCTION public.renewal_owner_verified()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT EXISTS (
  SELECT 1 FROM public.employer_owners o JOIN public.accounts a ON a.id=o.account_id
  WHERE o.employer_id=nullif(current_setting('app.employer_id',true),'')::uuid AND a.verified_at IS NOT NULL
   AND EXISTS(SELECT 1 FROM public.account_action_tokens t WHERE t.account_id=a.id
    AND t.purpose='verify_email' AND t.consumed_at=a.verified_at AND t.expires_at>t.consumed_at)
 )
$$;
REVOKE ALL ON FUNCTION public.renewal_owner_verified() FROM PUBLIC;
ALTER TABLE training_notification_outbox ADD COLUMN recipient_contact_id uuid;
ALTER TABLE training_notification_outbox ADD COLUMN first_attempt_at timestamptz;
ALTER TABLE training_notification_outbox DROP CONSTRAINT training_notification_outbox_stopped_reason_check;
ALTER TABLE training_notification_outbox ADD CONSTRAINT training_notification_outbox_stopped_reason_check
 CHECK (stopped_reason IN ('delivery_failed','withdrawn','access_revoked','contact_changed','superseded','not_authorized','date_changed','retry_window'));
-- Old pending jobs had no per-employer consent/contact binding. Retire them
-- rather than sending on upgrade. Temporarily remove FORCE for the migration
-- owner only (in this exclusive DDL transaction); restore FORCE immediately.
ALTER TABLE training_notification_outbox NO FORCE ROW LEVEL SECURITY;
UPDATE training_notification_outbox SET failed_at=now(),stopped_reason='not_authorized',encrypted_payload=''::bytea,lease_id=NULL,lease_until=NULL
 WHERE sent_at IS NULL AND failed_at IS NULL;
ALTER TABLE training_notification_outbox FORCE ROW LEVEL SECURITY;
ALTER TABLE training_notification_outbox ADD CHECK (sent_at IS NOT NULL OR failed_at IS NOT NULL OR recipient_contact_id IS NOT NULL);
CREATE INDEX training_notification_pending ON training_notification_outbox(employer_id,next_attempt_at,id)
 WHERE sent_at IS NULL AND failed_at IS NULL;
COMMIT;
