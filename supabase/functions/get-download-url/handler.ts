// ADAS PRO — Edge Function: get-download-url — lógica
// Valida permissões no servidor e retorna URL assinada do Storage (1 h).
// A entrada (serve/createClient/Deno.env) fica em index.ts; esta lógica é
// testável sem importar módulos remotos nem o runtime Deno.
//
// SYNCHRONIZATION: o catálogo vive em _shared/content-map.ts (importado
// também pelo api-gateway). Adicionar um PDF exige _shared/content-map.ts +
// DEFAULT_CONTENT em js/auth.js + deploy das duas funções.

import { CONTENT_MAP as CONTENT_CATALOG } from '../_shared/content-map.ts';
import { readJsonBodyStrict } from '../_shared/body.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin':  'https://adaspro.com.br',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const CONTENT_MAP = CONTENT_CATALOG;

/** Teto real do body — o atalho por `content-length` é forjável (chunked). */
const MAX_BODY_BYTES = 8 * 1024;
/** Downloads por usuário: 30/min e 300/dia (assina URL que vale 1 h). */
const RATE_MIN_LIMIT = 30;
const RATE_DAY_LIMIT = 300;
const MIN_MS = 60_000;
const DAY_MS = 86_400_000;

const PLAN_LEVELS: Record<string, number> = { free: 1, modulo: 2, pro: 3, premium: 4 };
const STAFF_ROLES = ['admin', 'gestor', 'superadmin'];

export interface DownloadUrlDeps {
  createUserClient(authHeader: string): {
    auth: {
      getUser(): Promise<{
        data: { user: { id: string } | null } | null;
        error: { message: string } | null;
      }>;
      mfa: {
        getAuthenticatorAssuranceLevel(): Promise<{
          data: { nextLevel: string | null; currentLevel: string | null } | null;
          error: { message: string } | null;
        }>;
      };
    };
  };
  createAdminClient(): {
    from(table: string): any;
    rpc(fn: string, args: Record<string, unknown>): Promise<{
      data: number | null;
      error: { message: string } | null;
    }>;
    storage: {
      from(bucket: string): {
        createSignedUrl(path: string, expiresIn: number): Promise<{
          data: { signedUrl: string } | null;
          error: { message: string } | null;
        }>;
      };
    };
  };
  /** Injetável para testes determinísticos das janelas de rate limit. */
  now?: number;
}

export async function handler(req: Request, deps: DownloadUrlDeps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const cl = parseInt(req.headers.get('content-length') || '0');
  if (cl > MAX_BODY_BYTES) return json({ error: 'Payload muito grande.' }, 413);

  try {
    /* ─── 1. Validar JWT ─── */
    const authHeader = req.headers.get('authorization');
    if (!authHeader) return json({ error: 'Não autorizado.' }, 401);

    const supabaseUser = deps.createUserClient(authHeader);
    const { data: authData, error: userError } = await supabaseUser.auth.getUser();
    const user = authData?.user ?? null;
    if (userError || !user) return json({ error: 'Token inválido.' }, 401);

    // MFA: conta com fator configurado mas sessão aal1 → 2ª etapa obrigatória.
    // Fail-closed: sem como determinar o nível, nega (paridade com api-gateway,
    // approve-user e notify).
    const aal = await supabaseUser.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal.error || !aal.data) {
      return json({ error: 'Não foi possível determinar o nível de autenticação.' }, 403);
    }
    if (aal.data.nextLevel === 'aal2' && aal.data.currentLevel !== 'aal2') {
      return json({ error: 'Autenticação em duas etapas (MFA) é obrigatória para esta ação.' }, 403);
    }

    /* ─── 2. Rate limit por usuário (B2) — fail-closed, paridade com M4 ─── */
    // Era a única função do projeto sem limiter: um usuário autenticado podia
    // assinar URLs em loop (e o insert em audit_logs custava 1 linha cada).
    const supabaseAdmin = deps.createAdminClient();
    const now = deps.now ?? Date.now();
    const [minR, dayR] = await Promise.all([
      supabaseAdmin.rpc('increment_rate_limit', {
        p_bucket: `dl:min:${user.id}`,
        p_window: new Date(Math.floor(now / MIN_MS) * MIN_MS).toISOString(),
        p_limit: RATE_MIN_LIMIT, p_window_ms: MIN_MS,
      }),
      supabaseAdmin.rpc('increment_rate_limit', {
        p_bucket: `dl:day:${user.id}`,
        p_window: new Date(Math.floor(now / DAY_MS) * DAY_MS).toISOString(),
        p_limit: RATE_DAY_LIMIT, p_window_ms: DAY_MS,
      }),
    ]);
    if (minR.error || dayR.error || typeof minR.data !== 'number' || typeof dayR.data !== 'number') {
      console.error('[get-download-url] rate limit indisponível:', minR.error?.message || dayR.error?.message);
      return json({ error: 'Serviço temporariamente indisponível. Tente novamente.' }, 503);
    }
    if (minR.data > RATE_MIN_LIMIT) return json({ error: 'Muitas requisições. Aguarde 1 minuto.' }, 429);
    if (dayR.data > RATE_DAY_LIMIT) return json({ error: 'Limite diário de downloads atingido.' }, 429);

    /* ─── 3. Body (M11: teto real no STREAM — o content-length sozinho não basta) ─── */
    const read = await readJsonBodyStrict(req, MAX_BODY_BYTES);
    if (!read.ok) {
      return read.reason === 'too_large'
        ? json({ error: 'Payload muito grande.' }, 413)
        : json({ error: 'JSON inválido.' }, 400);
    }
    const body = read.data;
    const contentId = body.contentId;
    if (!contentId || typeof contentId !== 'string') return json({ error: 'contentId obrigatório.' }, 400);
    if (contentId.length > 64) return json({ error: 'contentId inválido.' }, 400);
    if (!/^[a-z0-9_-]+$/.test(contentId)) return json({ error: 'contentId contém caracteres inválidos.' }, 400);

    /* ─── 4. Permissões do usuário (não confiar no frontend) ─── */
    const { data: userData } = await supabaseAdmin
      .from('users')
      .select('role, status, permissions, plan')
      .eq('id', user.id)
      .single();

    if (!userData) return json({ error: 'Usuário não encontrado.' }, 403);
    if (userData.status !== 'active') return json({ error: 'Conta inativa ou pendente de aprovação.' }, 403);

    /* ─── 5. Permissão para o conteúdo ─── */
    const content = CONTENT_MAP[contentId];
    if (!content) return json({ error: 'Conteúdo não encontrado.' }, 404);
    if (!content.filePath) return json({ error: 'Arquivo ainda não disponível.' }, 404);

    const role = userData.role;
    const isStaff = STAFF_ROLES.includes(role);
    const hasPermission = isStaff || (userData.permissions || []).includes(content.cat);
    if (!hasPermission) return json({ error: 'Sem permissão para este conteúdo.' }, 403);

    // Nível do usuário — staff (nível 4) sempre passa, como no cliente.
    const userLevel = isStaff ? 4 : PLAN_LEVELS[userData.plan] || 1;

    // O mais restritivo dos dois (downloadLevel) rege a URL assinada, que
    // habilita visualização e download; validamos ambos.
    if (!isStaff) {
      if (userLevel < (content.accessLevel || 1)) {
        return json({ error: 'Seu plano não permite visualizar este conteúdo.' }, 403);
      }
      if (userLevel < (content.downloadLevel || 2)) {
        return json({ error: 'Seu plano não permite baixar este conteúdo.' }, 403);
      }
    }

    // Módulo desativado ou com nível mínimo (staff sempre passa).
    // B14: descartar o `error` da consulta fazia o check de módulo ser
    // silenciosamente PULADO quando settings falha (fail-open) — contra a
    // postura fail-closed do resto. Falhou → nega serviço, não ignora.
    const { data: settingsData, error: settingsErr } = await supabaseAdmin
      .from('settings')
      .select('value')
      .eq('key', 'app')
      .maybeSingle();
    if (settingsErr) {
      console.error('[get-download-url] settings indisponível:', settingsErr.message);
      return json({ error: 'Serviço temporariamente indisponível. Tente novamente.' }, 503);
    }
    const mod = settingsData?.value?.moduleAccess?.[content.cat];
    if (mod && mod.enabled === false && !isStaff) return json({ error: 'Este módulo está desativado.' }, 403);
    if (mod && mod.minLevel && !isStaff) {
      if (userLevel < mod.minLevel) {
        return json({ error: 'Seu plano não permite acesso a este módulo.' }, 403);
      }
    }

    /* ─── 6. URL assinada (1 h) ─── */
    const { data: signedData, error: signErr } = await supabaseAdmin.storage
      .from('materiais')
      .createSignedUrl(content.filePath, 3600);
    if (signErr || !signedData) return json({ error: 'Erro ao gerar URL de download.' }, 500);

    /* ─── 7. Auditoria — fail-safe: bloqueia se o log falhar ─── */
    // Diferente do api-gateway (loga e segue), aqui a trilha de auditoria é
    // obrigatória: download de material pago sem registro é indistinguível de
    // vazamento na investigação.
    const { error: logErr } = await supabaseAdmin.from('audit_logs').insert({
      action: 'download_content',
      actor_id: user.id,
      target_id: contentId,
      details: { cat: content.cat, filePath: content.filePath },
      created_at: new Date().toISOString(),
    });
    if (logErr) {
      console.error('[get-download-url] logAudit falhou:', logErr.message);
      return json({ error: 'Erro ao registrar auditoria de download.' }, 500);
    }

    return json({ ok: true, url: signedData.signedUrl, expiresIn: 3600 });

  } catch (e) {
    console.error('[get-download-url] unhandled:', e instanceof Error ? e.message : 'unknown');
    return json({ error: 'Erro interno do servidor.' }, 500);
  }
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}
