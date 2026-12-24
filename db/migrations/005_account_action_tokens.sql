BEGIN;
CREATE TABLE account_action_tokens (
 token_hash bytea PRIMARY KEY CHECK(octet_length(token_hash)=32),
 account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 purpose text NOT NULL CHECK(purpose IN ('verify_email','reset_password')),
 created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 consumed_at timestamptz,
 CHECK(expires_at>created_at)
);
CREATE INDEX account_action_tokens_account_idx ON account_action_tokens(account_id,purpose);
REVOKE ALL ON account_action_tokens FROM PUBLIC;
COMMIT;
