-- ============================================================
-- 007_password_reset_and_rls_fix.sql
-- 1) Corrige la política RLS UPDATE en users para permitir bypass_rls
--    (necesario para actualización de técnicos y restablecimiento de contraseña).
-- 2) Crea la tabla password_reset_tokens para recuperación de contraseña.
-- ============================================================

DROP POLICY IF EXISTS "Users can update own profile" ON users;

CREATE POLICY "Users can update own profile" ON users
  FOR UPDATE USING (
    current_setting('app.bypass_rls', true) = 'true'
    OR (
      current_user_id() IS NOT NULL
      AND (current_user_id()::text = id::text OR is_admin())
    )
  );

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash VARCHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id
  ON password_reset_tokens(user_id);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires_at
  ON password_reset_tokens(expires_at);

ALTER TABLE password_reset_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE password_reset_tokens FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Only service can access password reset tokens" ON password_reset_tokens;

CREATE POLICY "Only service can access password reset tokens" ON password_reset_tokens
  FOR ALL USING (current_setting('app.bypass_rls', true) = 'true')
  WITH CHECK (current_setting('app.bypass_rls', true) = 'true');

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'sgm_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE password_reset_tokens TO sgm_app;
  END IF;
END
$$;
