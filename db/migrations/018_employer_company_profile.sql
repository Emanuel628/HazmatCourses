-- Versioned company display-name changes; do not grant UPDATE on employers.
BEGIN;
ALTER TABLE employers ADD COLUMN profile_version bigint NOT NULL DEFAULT 1 CHECK(profile_version>0);
ALTER TABLE employer_audit_events DROP CONSTRAINT employer_audit_events_event_type_check;
ALTER TABLE employer_audit_events ADD CONSTRAINT employer_audit_events_event_type_check
 CHECK(event_type IN ('contacts.created','contacts.updated','contacts.deleted','contacts.deleted_all','contacts.imported','department.changed','training.review_recorded','training.review_withdrawn','company.profile_changed'));
-- The caller cannot supply a tenant or an actor. Even direct runtime execution
-- needs the digest of a current, recently reauthenticated owner session.
CREATE FUNCTION public.update_employer_company_profile(p_token_hash bytea,p_expected_version bigint,p_company text)
RETURNS TABLE(outcome text,company text,version text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
DECLARE
 target_employer uuid;
 actor uuid;
 recent boolean;
 old_name text;
 old_version bigint;
BEGIN
 IF p_token_hash IS NULL OR octet_length(p_token_hash)<>32 OR p_expected_version IS NULL OR p_expected_version<1
  OR p_company IS NULL OR char_length(p_company) NOT BETWEEN 1 AND 120 OR p_company<>btrim(p_company)
  OR p_company ~ '[[:cntrl:]]' THEN
  RETURN QUERY SELECT 'INVALID_PROFILE'::text,NULL::text,NULL::text; RETURN;
 END IF;
 SELECT o.employer_id,s.account_id,coalesce(s.reauthenticated_at>clock_timestamp()-interval '5 minutes',false)
 INTO target_employer,actor,recent
 FROM public.sessions s JOIN public.accounts a ON a.id=s.account_id JOIN public.employer_owners o ON o.account_id=a.id
 WHERE s.token_hash=p_token_hash AND s.expires_at>clock_timestamp() AND s.last_seen_at>clock_timestamp()-interval '15 minutes'
  AND a.verified_at IS NOT NULL FOR SHARE OF s;
 IF NOT FOUND THEN RETURN QUERY SELECT 'UNAUTHENTICATED'::text,NULL::text,NULL::text; RETURN; END IF;
 IF NOT recent THEN RETURN QUERY SELECT 'REAUTH_REQUIRED'::text,NULL::text,NULL::text; RETURN; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(target_employer::text,0));
 SELECT e.name,e.profile_version INTO old_name,old_version FROM public.employers e WHERE e.id=target_employer FOR UPDATE;
 IF NOT FOUND THEN RETURN QUERY SELECT 'UNAUTHENTICATED'::text,NULL::text,NULL::text; RETURN; END IF;
 IF old_version<>p_expected_version THEN RETURN QUERY SELECT 'PROFILE_CONFLICT'::text,NULL::text,NULL::text; RETURN; END IF;
 IF old_name=p_company THEN RETURN QUERY SELECT 'ok'::text,old_name,old_version::text; RETURN; END IF;
 UPDATE public.employers e SET name=p_company,profile_version=e.profile_version+1 WHERE e.id=target_employer
  RETURNING e.name,e.profile_version INTO old_name,old_version;
 PERFORM set_config('app.employer_id',target_employer::text,true);
 INSERT INTO public.employer_audit_events(employer_id,actor_id,event_type,affected_count)
 VALUES(target_employer,actor,'company.profile_changed',1);
 RETURN QUERY SELECT 'ok'::text,old_name,old_version::text;
END;
$$;
REVOKE ALL ON FUNCTION public.update_employer_company_profile(bytea,bigint,text) FROM PUBLIC;
COMMIT;
