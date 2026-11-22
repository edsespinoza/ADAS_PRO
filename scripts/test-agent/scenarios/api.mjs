import { assertCond } from '../utils.mjs';

export const apiScenario = {
  id: 'api',
  name: 'Safe API / Edge Health Checks',
  tests: [
    {
      id: 'public-assets-ok',
      expected: 'Assets críticos respondem (js/css/config)',
      fixHint: 'Verificar deploy, paths, cache, build de config/CSP.',
      async run({ page, config }) {
        const paths = ['/js/auth.js', '/css/auth.css', '/login.html'];
        const results = [];
        for (const p of paths) {
          const resp = await page.request.get(`${config.baseUrl}${p}`, { timeout: config.timeout });
          results.push({ path: p, status: resp.status() });
          assertCond(resp.status() < 400, `Asset falhou: ${p}`, { path: p, status: resp.status() }, `Verificar publicação do arquivo ${p}.`);
        }
        return results;
      }
    },
    {
      id: 'supabase-config-present',
      expected: 'supabase-config.js existe e não expõe service role',
      fixHint: 'Verificar build-config.js, env vars públicas, exposição de segredos.',
      async run({ page, config }) {
        const resp = await page.request.get(`${config.baseUrl}/js/supabase-config.js`, { timeout: config.timeout });
        const status = resp.status();
        const body = status < 400 ? await resp.text() : '';
        assertCond(status < 400, 'supabase-config.js não disponível', { status }, 'Verificar build/deploy de js/supabase-config.js.');
        assertCond(!/service_role|SUPABASE_SERVICE_ROLE_KEY|eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[^.]+\.[^.]+/.test(body) || /anon|publishable/i.test(body), 'Possível segredo no config público', { status }, 'Remover segredos do supabase-config.js.');
        assertCond(/SUPABASE_URL|supabaseUrl|createClient/i.test(body), 'supabase-config.js sem configuração esperada', { status }, 'Verificar geração do config.');
        return { status, length: body.length };
      }
    }
  ]
};
