// Testes Deno para get-download-url/handler.ts.
//
// Cobre os achados do #114 nesta função:
//   B2 — era a única função do projeto SEM rate limit → agora 30/min + 300/dia
//        por usuário, fail-closed (503 quando o limiter falha)
//   B3 — teto de body real no stream (o content-length sozinho é forjável)
//   B5 — JSON inválido respondia 500 (erro do cliente) → agora 400
//   M5 — MFA fail-closed (sem como determinar o nível → 403)

import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { handler, type DownloadUrlDeps } from './handler.ts';
import { CONTENT_MAP } from '../_shared/content-map.ts';

interface Overrides {
  tokenError?: string | null;
  aalNextLevel?: string;
  aalError?: string | null;
  minCount?: number;
  dayCount?: number;
  rateLimitError?: string | null;
  user?: { id: string; role: string; status: string; permissions: string[]; plan: string } | null;
  /** JWT válido mas SEM linha em public.users (ex.: delete em cascata). */
  noUserRow?: boolean;
  moduleAccess?: Record<string, { enabled?: boolean; minLevel?: number }> | null;
  /** B14: consulta de settings falha → tem que virar 503 (não pular o check). */
  settingsError?: string | null;
  signError?: string | null;
  auditInsertError?: string | null;
}

interface FakeState {
  rpcCalls: Array<Record<string, unknown>>;
  auditLogs: Array<Record<string, unknown>>;
  signedPaths: Array<{ path: string; expiresIn: number }>;
}

const USER = {
  id: 'u-1',
  role: 'membro',
  status: 'active',
  permissions: ['honda'] as string[],
  plan: 'premium',
};

function makeDeps(overrides: Overrides = {}) {
  const state: FakeState = { rpcCalls: [], auditLogs: [], signedPaths: [] };
  const user = overrides.user !== undefined ? overrides.user : USER;

  const deps: DownloadUrlDeps = {
    createUserClient: () => ({
      auth: {
        getUser: async () =>
          overrides.tokenError
            ? { data: { user: null }, error: { message: overrides.tokenError } }
            : { data: { user: user ? { id: user.id } : null }, error: null },
        mfa: {
          getAuthenticatorAssuranceLevel: async () =>
            overrides.aalError
              ? { data: null, error: { message: overrides.aalError } }
              : {
                  data: { nextLevel: overrides.aalNextLevel ?? 'aal1', currentLevel: 'aal1' },
                  error: null,
                },
        },
      },
    }),
    createAdminClient: () => ({
      rpc: async (_fn: string, args: Record<string, unknown>) => {
        state.rpcCalls.push(args);
        if (overrides.rateLimitError) {
          return { data: null, error: { message: overrides.rateLimitError } };
        }
        const bucket = String(args.p_bucket ?? '');
        if (bucket.startsWith('dl:min:')) return { data: overrides.minCount ?? 1, error: null };
        if (bucket.startsWith('dl:day:')) return { data: overrides.dayCount ?? 1, error: null };
        return { data: 1, error: null };
      },
      from: (table: string) => {
        let eqValue: unknown = null;
        const b: any = {
          select: () => b,
          eq: (_c: string, v: unknown) => { eqValue = v; return b; },
          single: async () => {
            if (table === 'users') {
              if (overrides.noUserRow) return { data: null, error: { message: 'not found' } };
              if (!user || eqValue !== user.id) return { data: null, error: { message: 'not found' } };
              return { data: { ...user }, error: null };
            }
            return { data: null, error: null };
          },
          maybeSingle: async () => {
            if (table === 'settings') {
              if (overrides.settingsError) return { data: null, error: { message: overrides.settingsError } };
              return { data: { value: { moduleAccess: overrides.moduleAccess ?? {} } }, error: null };
            }
            return { data: null, error: null };
          },
          insert: async (row: Record<string, unknown>) => {
            if (table === 'audit_logs') state.auditLogs.push(row);
            return overrides.auditInsertError ? { error: { message: overrides.auditInsertError } } : { error: null };
          },
        };
        return b;
      },
      storage: {
        from: (_bucket: string) => ({
          createSignedUrl: async (path: string, expiresIn: number) => {
            state.signedPaths.push({ path, expiresIn });
            if (overrides.signError) return { data: null, error: { message: overrides.signError } };
            return { data: { signedUrl: `https://storage.test/assinada?path=${path}` }, error: null };
          },
        }),
      },
    }),
  };

  return { deps, state };
}

function post(body: unknown, headers: Record<string, string> = {}) {
  return new Request('http://test.local/', {
    method: 'POST',
    headers: { authorization: 'Bearer t', 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

const OK_BODY = { contentId: 'honda-lkas' };

/* ═══════════ Portão HTTP ═══════════ */

Deno.test('OPTIONS responde 200 com CORS', async () => {
  const { deps } = makeDeps();
  const res = await handler(new Request('http://test.local/', { method: 'OPTIONS' }), deps);
  assertEquals(res.status, 200);
  assertEquals(res.headers.get('access-control-allow-origin'), 'https://adaspro.com.br');
});

Deno.test('método não-POST → 405', async () => {
  const { deps } = makeDeps();
  const res = await handler(new Request('http://test.local/', { method: 'GET' }), deps);
  assertEquals(res.status, 405);
});

Deno.test('B3: content-length acima de 8KB → 413 (atalho)', async () => {
  const { deps } = makeDeps();
  const res = await handler(post(OK_BODY, { 'content-length': '9000' }), deps);
  assertEquals(res.status, 413);
});

Deno.test('sem authorization → 401', async () => {
  const { deps } = makeDeps();
  const res = await handler(new Request('http://test.local/', { method: 'POST', body: '{}' }), deps);
  assertEquals(res.status, 401);
});

Deno.test('token inválido → 401', async () => {
  const { deps } = makeDeps({ tokenError: 'bad token' });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 401);
});

/* ═══════════ MFA (M5) ═══════════ */

Deno.test('MFA: falha ao consultar o nível → 403 fail-closed', async () => {
  const { deps } = makeDeps({ aalError: 'boom' });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 403);
});

Deno.test('MFA: sessão aal1 com fator configurado → 403', async () => {
  const { deps } = makeDeps({ aalNextLevel: 'aal2' });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 403);
});

/* ═══════════ B2: rate limit ═══════════ */

Deno.test('B2: usa os buckets dl:min/dl:day por usuário (era a única função sem limiter)', async () => {
  const { deps, state } = makeDeps();
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 200);
  const buckets = state.rpcCalls.map((c) => String(c.p_bucket)).sort();
  assertEquals(buckets, ['dl:day:u-1', 'dl:min:u-1']);
  assertEquals(state.rpcCalls[0]?.p_limit !== undefined, true, 'limite precisa ser informado à RPC');
});

Deno.test('B2: limiter indisponível → 503 fail-closed (não 429, não passa)', async () => {
  const { deps } = makeDeps({ rateLimitError: 'db down' });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 503);
  assertEquals((await res.json()).error, 'Serviço temporariamente indisponível. Tente novamente.');
});

Deno.test('B2: acima de 30/min → 429', async () => {
  const { deps } = makeDeps({ minCount: 31 });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 429);
});

Deno.test('B2: acima de 300/dia → 429', async () => {
  const { deps } = makeDeps({ dayCount: 301 });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 429);
});

Deno.test('B2: exatamente no limite continua permitindo', async () => {
  const { deps } = makeDeps({ minCount: 30, dayCount: 300 });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 200);
});

/* ═══════════ B3/B5: body ═══════════ */

Deno.test('B3: body grande SEM content-length é cortado no stream → 413', async () => {
  const { deps } = makeDeps();
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      const chunk = new TextEncoder().encode('x'.repeat(4 * 1024));
      for (let i = 0; i < 6; i++) c.enqueue(chunk); // 24 KB, sem header
      c.close();
    },
  });
  const req = new Request('http://test.local/', {
    method: 'POST',
    headers: { authorization: 'Bearer t' },
    body: stream,
    duplex: 'half',
  } as RequestInit);
  assertEquals(req.headers.get('content-length'), null, 'premissa do teste: sem content-length');
  const res = await handler(req, deps);
  assertEquals(res.status, 413);
});

Deno.test('B5: JSON inválido → 400 (antes era 500, erro do cliente como erro do servidor)', async () => {
  const { deps } = makeDeps();
  const res = await handler(post('{nao é json'), deps);
  assertEquals(res.status, 400);
  assertEquals((await res.json()).error, 'JSON inválido.');
});

Deno.test('contentId ausente → 400', async () => {
  const { deps } = makeDeps();
  const res = await handler(post({}), deps);
  assertEquals(res.status, 400);
  assertEquals((await res.json()).error, 'contentId obrigatório.');
});

Deno.test('contentId com caracteres inválidos → 400 (sem path traversal)', async () => {
  const { deps } = makeDeps();
  for (const contentId of ['../etc/passwd', 'honda/lkas', 'A B', 'x'.repeat(65)]) {
    const res = await handler(post({ contentId }), deps);
    assertEquals(res.status, 400, contentId);
  }
});

/* ═══════════ Autorização ═══════════ */

Deno.test('usuário sem linha em public.users → 403', async () => {
  const { deps } = makeDeps({ noUserRow: true });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 403);
});

Deno.test('conta pendente/bloqueada → 403', async () => {
  const { deps } = makeDeps({ user: { ...USER, status: 'pending' } });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 403);
});

Deno.test('conteúdo inexistente → 404', async () => {
  const { deps } = makeDeps();
  const res = await handler(post({ contentId: 'nao-existe' }), deps);
  assertEquals(res.status, 404);
});

Deno.test('item sem filePath (catálogo sem upload) → 404', async () => {
  const { deps } = makeDeps();
  const res = await handler(post({ contentId: 'honda-acc' }), deps);
  assertEquals(res.status, 404);
  assertEquals((await res.json()).error, 'Arquivo ainda não disponível.');
});

Deno.test('membro SEM a categoria → 403', async () => {
  const { deps } = makeDeps({ user: { ...USER, permissions: ['toyota'] } });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 403);
  assertEquals((await res.json()).error, 'Sem permissão para este conteúdo.');
});

Deno.test('plano free não vê item de nível 2 → 403', async () => {
  const { deps } = makeDeps({ user: { ...USER, plan: 'free' } });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 403);
  assertEquals((await res.json()).error, 'Seu plano não permite visualizar este conteúdo.');
});

Deno.test('plano com nível de visualização mas sem downloadLevel → 403', async () => {
  // honda-lkas: accessLevel 2, downloadLevel 3 → nível 2 (modulo) vê, não baixa.
  const { deps } = makeDeps({ user: { ...USER, plan: 'modulo' } });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 403);
  assertEquals((await res.json()).error, 'Seu plano não permite baixar este conteúdo.');
});

Deno.test('módulo desativado nega membro mas não staff', async () => {
  const mod = { honda: { enabled: false } };
  const membro = makeDeps({ moduleAccess: mod });
  const r1 = await handler(post(OK_BODY), membro.deps);
  assertEquals(r1.status, 403);
  assertEquals((await r1.json()).error, 'Este módulo está desativado.');

  const staff = makeDeps({
    moduleAccess: mod,
    user: { ...USER, role: 'admin', permissions: [] },
  });
  const r2 = await handler(post(OK_BODY), staff.deps);
  assertEquals(r2.status, 200, 'staff ignora módulo desativado');
});

Deno.test('minLevel do módulo nega plano baixo', async () => {
  const { deps } = makeDeps({
    moduleAccess: { honda: { minLevel: 4 } },
    user: { ...USER, plan: 'pro' }, // nível 3 < 4
  });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 403);
  assertEquals((await res.json()).error, 'Seu plano não permite acesso a este módulo.');
});

/* ═══════════ Sucesso / auditoria ═══════════ */

Deno.test('sucesso: devolve URL assinada de 1h e audita o download', async () => {
  const { deps, state } = makeDeps();
  const res = await handler(post(OK_BODY), deps);
  const body = await res.json();
  assertEquals(res.status, 200);
  assertEquals(body.ok, true);
  assertEquals(body.expiresIn, 3600);
  assertEquals(typeof body.url, 'string');
  assertEquals(state.signedPaths[0]?.path, CONTENT_MAP['honda-lkas'].filePath);
  assertEquals(state.signedPaths[0]?.expiresIn, 3600);
  assertEquals(state.auditLogs.length, 1);
  assertEquals(state.auditLogs[0]?.action, 'download_content');
  assertEquals(state.auditLogs[0]?.actor_id, 'u-1');
  assertEquals(state.auditLogs[0]?.target_id, 'honda-lkas');
});

Deno.test('falha na assinatura do Storage → 500', async () => {
  const { deps } = makeDeps({ signError: 'bucket ausente' });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 500);
});

Deno.test('falha ao gravar auditoria → 500 (não entrega download sem trilha)', async () => {
  const { deps } = makeDeps({ auditInsertError: 'rls' });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 500);
  assertEquals((await res.json()).error, 'Erro ao registrar auditoria de download.');
});

/* ─── Rodada 2 da auditoria #114 — B14 (settings fail-open) ─── */

Deno.test('B14: settings indisponível → 503 fail-closed (não pula o check de módulo)', async () => {
  // Antes: `const { data } = ...` descartava o error → mod = null → as
  // checagens enabled/minLevel eram silenciosamente puladas (fail-open).
  const { deps } = makeDeps({ settingsError: 'db down' });
  const res = await handler(post(OK_BODY), deps);
  assertEquals(res.status, 503);
  assertEquals((await res.json()).error, 'Serviço temporariamente indisponível. Tente novamente.');
});
