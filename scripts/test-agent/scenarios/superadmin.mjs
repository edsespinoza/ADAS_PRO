import { assertCond } from '../utils.mjs';
import { ensureLoggedIn, gotoAndReady, hasVisible } from './_helpers.mjs';

export const superadminScenario = {
  id: 'superadmin',
  name: 'Superadmin Panel',
  requiresAuth: true,
  tests: [
    {
      id: 'superadmin-loads',
      expected: 'Superadmin carrega para credencial autorizada',
      fixHint: 'Verificar superadmin.html guard, role superadmin, auth.',
      async run({ page, config }) {
        await ensureLoggedIn(page, config, 'superadmin');
        await gotoAndReady(page, `${config.baseUrl}/superadmin.html`, config.timeout);
        await page.waitForTimeout(2000);
        const url = page.url();
        const denied = /login|acesso|negado|403/i.test(await page.content().catch(() => ''));
        assertCond(!url.includes('login.html'), 'Superadmin redirecionou para login', { url }, 'Verificar sessão/role superadmin.');
        assertCond(!denied || url.includes('superadmin'), 'Acesso superadmin pode ter sido negado', { url }, 'Confirmar role superadmin da conta de teste.');
        return { url };
      }
    },
    {
      id: 'superadmin-has-user-management',
      expected: 'Superadmin exibe gestão de usuários/permissões',
      fixHint: 'Verificar superadmin.html seções de usuários, modais e handlers.',
      async run({ page, config }) {
        await ensureLoggedIn(page, config, 'superadmin');
        await gotoAndReady(page, `${config.baseUrl}/superadmin.html`, config.timeout);
        await page.waitForTimeout(2000);
        const text = (await page.content()).toLowerCase();
        const hasUsers = /usuário|usuarios|permiss|acesso|membro/.test(text);
        assertCond(hasUsers, 'Superadmin sem sinais de gestão de usuários', { hasUsers, url: page.url() }, 'Revisar superadmin.html.');
        return { hasUsers };
      }
    }
  ]
};
