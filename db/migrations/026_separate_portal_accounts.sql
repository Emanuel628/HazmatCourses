-- Each portal owns a separate credential and account ID, even for the same email.
BEGIN;
LOCK TABLE public.accounts,public.employer_owners,public.student_accounts IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.employer_owners e JOIN public.student_accounts s ON s.account_id=e.account_id) THEN
  RAISE EXCEPTION 'Account role separation requires operator review: an existing identity belongs to both portals';
 END IF;
END $$;
ALTER TABLE public.accounts ADD COLUMN account_role text NOT NULL DEFAULT 'employer' CHECK(account_role IN ('employer','student'));
UPDATE public.accounts a SET account_role='student' WHERE EXISTS(SELECT 1 FROM public.student_accounts s WHERE s.account_id=a.id);
DROP INDEX public.accounts_email_unique;
CREATE UNIQUE INDEX accounts_role_email_unique ON public.accounts(account_role,lower(email));
ALTER TABLE public.accounts ADD CONSTRAINT accounts_id_role_unique UNIQUE(id,account_role);
-- Constant role columns and composite FKs prevent an account ID from ever being linked to both portals.
ALTER TABLE public.employer_owners ADD COLUMN account_role text NOT NULL DEFAULT 'employer' CHECK(account_role='employer');
ALTER TABLE public.employer_owners ADD CONSTRAINT employer_owner_role_fk FOREIGN KEY(account_id,account_role) REFERENCES public.accounts(id,account_role);
ALTER TABLE public.student_accounts ADD COLUMN account_role text NOT NULL DEFAULT 'student' CHECK(account_role='student');
ALTER TABLE public.student_accounts ADD CONSTRAINT student_account_role_fk FOREIGN KEY(account_id,account_role) REFERENCES public.accounts(id,account_role);
-- A student account must never have an employer session. Existing real sessions
-- for the correct portal are retained.
DELETE FROM public.sessions s USING public.accounts a WHERE s.account_id=a.id AND a.account_role='student';
CREATE OR REPLACE FUNCTION public.register_student(p_email text,p_hash text,p_first text,p_last text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE target uuid;
BEGIN
 IF p_email IS NULL OR p_email<>lower(btrim(p_email)) OR char_length(p_email) NOT BETWEEN 3 AND 254
 OR p_hash IS NULL OR p_hash !~ '^scrypt-v1[$][a-f0-9]{32}[$][a-f0-9]{64}$'
 OR p_first IS NULL OR char_length(btrim(p_first)) NOT BETWEEN 1 AND 80
 OR p_last IS NULL OR char_length(btrim(p_last)) NOT BETWEEN 1 AND 80 THEN RETURN false; END IF;
 INSERT INTO public.accounts(email,password_hash,account_role) VALUES(p_email,p_hash,'student') ON CONFLICT DO NOTHING RETURNING id INTO target;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.student_accounts(account_id,first_name,last_name) VALUES(target,btrim(p_first),btrim(p_last));
 RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.issue_auth_session(p_account uuid,p_password_hash text,p_token_hash bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF p_account IS NULL OR p_password_hash IS NULL OR p_token_hash IS NULL OR octet_length(p_token_hash)<>32 THEN RETURN false; END IF;
 PERFORM a.id FROM public.accounts a JOIN public.employer_owners o ON o.account_id=a.id
 WHERE a.id=p_account AND a.account_role='employer' AND a.verified_at IS NOT NULL AND a.password_hash=p_password_hash FOR UPDATE OF a;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO public.sessions(token_hash,account_id,expires_at) VALUES(p_token_hash,p_account,now()+interval '12 hours');
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.register_student(text,text,text,text),public.issue_auth_session(uuid,text,bytea) FROM PUBLIC;
COMMIT;
