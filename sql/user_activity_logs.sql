-- ================================================
-- ADAS PRO — User activity/path tracking (sql copy)
-- Execute no SQL Editor do Supabase se a migration não foi aplicada.
-- ================================================

CREATE TABLE IF NOT EXISTS public.user_activity_logs (
  id          uuid        DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id     uuid        REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email  text,
  user_role   text,
  action      text        NOT NULL,
  page        text,
  path        text,
  referrer    text,
  details     jsonb,
  created_at  timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_activity_user_id    ON public.user_activity_logs (user_id);
CREATE INDEX IF NOT EXISTS idx_user_activity_created_at ON public.user_activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_activity_action     ON public.user_activity_logs (action);
CREATE INDEX IF NOT EXISTS idx_user_activity_page       ON public.user_activity_logs (page);

ALTER TABLE public.user_activity_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_activity_select" ON public.user_activity_logs;
DROP POLICY IF EXISTS "user_activity_insert" ON public.user_activity_logs;

CREATE POLICY "user_activity_select" ON public.user_activity_logs
  FOR SELECT USING (
    public.is_admin() OR user_id = auth.uid()
  );

CREATE POLICY "user_activity_insert" ON public.user_activity_logs
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND user_id = auth.uid()
  );

COMMENT ON TABLE public.user_activity_logs IS 'Rastreamento de navegação/caminho e eventos de atividade dos usuários (todos os papéis)';
