-- ================================================
-- ADAS PRO — User activity/path tracking
-- Projeto Supabase: zqydyyticvtmirjzskly
-- Data: 2026-11-19
--
-- Cria tabela para rastrear caminho/navegação e eventos de atividade
-- de todos os usuários autenticados (membros, gestores, admins, superadmins).
-- Idempotente.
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

-- Leitura: equipe administrativa (admin/gestor/superadmin) vê tudo;
-- usuário autenticado pode ver apenas seus próprios registros.
CREATE POLICY "user_activity_select" ON public.user_activity_logs
  FOR SELECT USING (
    public.is_admin() OR user_id = auth.uid()
  );

-- Inserção: qualquer usuário autenticado pode registrar apenas sua própria atividade.
-- Edge Functions (service_role) ignoram RLS.
CREATE POLICY "user_activity_insert" ON public.user_activity_logs
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND user_id = auth.uid()
  );

COMMENT ON TABLE  public.user_activity_logs IS 'Rastreamento de navegação/caminho e eventos de atividade dos usuários (todos os papéis)';
COMMENT ON COLUMN public.user_activity_logs.action IS 'page_view | route_change | login | logout | mfa_verify | access_denied | profile_update | etc.';
COMMENT ON COLUMN public.user_activity_logs.details IS 'Dados contextuais mínimos (sem segredos/senhas/tokens)';

SELECT 'user_activity_logs criado/atualizado com sucesso' AS status;
