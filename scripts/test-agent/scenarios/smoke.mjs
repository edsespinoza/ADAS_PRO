import { assertCond } from '../utils.mjs';
import { gotoAndReady, hasVisible } from './_helpers.mjs';

const PUBLIC_PAGES = [
  ['/', 'Home', ['body', 'header, nav, main']],
  ['/login.html', 'Login', ['#email, input[type="email"]', '#password, input[type="password"]']],
  ['/reset-password.html', 'Reset Password', ['form', '#stateForm, #stateError, #stateSuccess, #newPassword, input[type="password"]', 'body']],
  ['/membros.html', 'Membros (redirect/guard)', ['body']],
];

export const smokeScenario = {
  id: 'smoke',
  name: 'Smoke / Public Pages',
  requiresAuth: false,
  tests: [
    ...PUBLIC_PAGES.map(([path, name, selectors]) => ({
      id: `page-${name.toLowerCase().replace(/[^a-z0-9]+/g,'-')}`,
      expected: `${name} carrega com HTTP < 400 e seletores principais`,
      fixHint: `Verificar rota ${path}, deploy, assets, console/CSP.`,
      async run({ page, config }) {
        const resp = await gotoAndReady(page, `${config.baseUrl}${path}`, config.timeout);
        const status = resp?.status() ?? 0;
        assertCond(status > 0 && status < 400, `HTTP inesperado em ${path}`, { status }, `Verificar deploy/rota ${path}.`);
        const found = [];
        for (const sel of selectors) {
          if (await hasVisible(page, sel)) found.push(sel);
        }
        assertCond(found.length > 0, `Nenhum seletor principal visível em ${path}`, { found, selectors }, `Verificar HTML/CSS/JS da página ${path}.`);
        return { status, found };
      }
    })),
    {
      id: 'no-critical-console',
      expected: 'Home sem pageerror crítico',
      fixHint: 'Verificar js/*.js, CSP, assets ausentes, erros de runtime.',
      async run({ page, config }) {
        const errors = [];
        page.on('pageerror', e => errors.push(String(e.message || e)));
        await gotoAndReady(page, `${config.baseUrl}/`, config.timeout);
        await page.waitForTimeout(2000);
        const critical = errors.filter(e => !/ResizeObserver|favicon/i.test(e));
        assertCond(critical.length === 0, 'Erros de página detectados na home', critical.slice(0, 10), 'Corrigir erros JS indicados no console.');
        return { errors: critical.length };
      }
    }
  ]
};
