import { assertCond } from '../utils.mjs';
import { gotoAndReady, loginAs, ensureLoggedIn, logout, hasVisible } from './_helpers.mjs';

export const authScenario = {
  id: 'auth',
  name: 'Authentication & Session',
  requiresAuth: false,
  tests: [
    {
      id: 'login-form-visible',
      expected: 'Formulário de login visível e utilizável',
      fixHint: 'Verificar login.html, campos #email/#password, botão submit.',
      async run({ page, config }) {
        await gotoAndReady(page, `${config.baseUrl}/login.html`, config.timeout);
        const email = await hasVisible(page, '#email, input[type="email"]');
        const pass = await hasVisible(page, '#password, input[type="password"]');
        const submit = await hasVisible(page, 'button[type="submit"], #btnLogin, .btn-login');
        assertCond(email && pass && submit, 'Formulário de login incompleto', { email, pass, submit }, 'Revisar login.html/js/login.js.');
        return { email, pass, submit };
      }
    },
    {
      id: 'invalid-login-feedback',
      expected: 'Login inválido mostra feedback e não cria sessão',
      fixHint: 'Verificar tratamento de erro em js/auth.js/login.js e mensagens de UI.',
      async run({ page, config }) {
        // Garante estado limpo (storageState pode ter sessão pré-carregada)
        await page.context().clearCookies();
        await page.goto(`${config.baseUrl}/login.html`, { waitUntil: 'domcontentloaded', timeout: config.timeout });
        await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} });
        await page.reload({ waitUntil: 'domcontentloaded', timeout: config.timeout });
        await page.waitForTimeout(1200);
        await page.fill('#email, input[type="email"]', 'invalido+teste@adaspro.local');
        await page.fill('#password, input[type="password"]', 'senha-errada-123');
        await page.click('button[type="submit"], #btnLogin, .btn-login');
        await page.waitForTimeout(2500);
        const session = await page.evaluate(() => !!localStorage.getItem('adaspro_session'));
        const url = page.url();
        const feedback = await page.evaluate(() => {
          const t = document.body.innerText || '';
          return /inválid|incorret|erro|não encontrad|credencial|falha/i.test(t);
        });
        assertCond(!session, 'Sessão criada com credencial inválida', { session, url }, 'Bloquear login inválido no auth.');
        assertCond(feedback || url.includes('login'), 'Sem feedback claro para login inválido', { feedback, url }, 'Exibir mensagem de erro de login.');
        return { session, feedback, url };
      }
    },
    {
      id: 'valid-login-superadmin',
      requiresAuth: true,
      expected: 'Credencial superadmin autentica e acessa área protegida',
      fixHint: 'Verificar Supabase Auth, credenciais, perfil/role, redirecionamento pós-login.',
      async run({ page, config }) {
        const r = await ensureLoggedIn(page, config, 'superadmin');
        return r;
      }
    },
    {
      id: 'logout-clears-session',
      requiresAuth: true,
      expected: 'Logout limpa sessão e protege rota',
      fixHint: 'Verificar AUTH.logout, limpeza localStorage/sessionStorage e guards.',
      async run({ page, config }) {
        await ensureLoggedIn(page, config, 'superadmin');
        await logout(page, config);
        await page.goto(`${config.baseUrl}/admin.html`, { waitUntil: 'domcontentloaded', timeout: config.timeout });
        await page.waitForTimeout(2000);
        const url = page.url();
        const session = await page.evaluate(() => !!localStorage.getItem('adaspro_session'));
        assertCond(!session || url.includes('login'), 'Sessão permaneceu após logout', { url, session }, 'Corrigir logout/limpeza de sessão/guard.');
        return { url, session };
      }
    },
    {
      id: 'reset-password-page',
      expected: 'Página reset-password carrega e exibe estado de recuperação (formulário ou validação de link)',
      fixHint: 'Verificar js/reset-password.js, query params code/token_hash, estados da página e validação.',
      async run({ page, config }) {
        await gotoAndReady(page, `${config.baseUrl}/reset-password.html?type=recovery`, config.timeout);
        await page.waitForTimeout(2000);
        const hasField = await hasVisible(page, '#newPassword, #password, input[type="password"]');
        const hasSubmit = await hasVisible(page, 'button[type="submit"], #btnReset, button:has-text("Redefinir"), button:has-text("Salvar")');
        const body = await page.content();
        const hasRecoveryState = /redefinir|senha|link|expirad|inválid|token|recovery|validando/i.test(body);
        assertCond(hasField || hasRecoveryState, 'Página reset-password sem estado de recuperação esperado', { hasField, hasSubmit, hasRecoveryState }, 'Revisar reset-password.html/js.');
        return { hasField, hasSubmit, hasRecoveryState };
      }
    }
  ]
};
