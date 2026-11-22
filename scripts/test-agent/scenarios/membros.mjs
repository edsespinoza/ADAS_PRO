import { assertCond } from '../utils.mjs';
import { ensureLoggedIn, gotoAndReady, hasVisible } from './_helpers.mjs';

export const membrosScenario = {
  id: 'membros',
  name: 'Members Area / Bulletins',
  requiresAuth: true,
  tests: [
    {
      id: 'membros-loads',
      expected: 'Área de membros carrega para usuário autenticado',
      fixHint: 'Verificar membros.html, guard de sessão, redirecionamentos.',
      async run({ page, config }) {
        const role = config.users.membro.email ? 'membro' : 'superadmin';
        await ensureLoggedIn(page, config, role);
        await gotoAndReady(page, `${config.baseUrl}/membros.html`, config.timeout);
        await page.waitForTimeout(2000);
        const url = page.url();
        assertCond(!url.includes('login.html'), 'Membros redirecionou para login', { url }, 'Verificar sessão/guard de membros.');
        const body = await hasVisible(page, 'body');
        assertCond(body, 'Página membros não renderizou', { url }, 'Verificar membros.html/JS.');
        return { url, roleUsed: role };
      }
    },
    {
      id: 'boletins-ui',
      expected: 'Aba Boletins exibe stats, busca, filtros e grid/cards ou estado vazio',
      fixHint: 'Verificar membros.html seção boletins, renderBulletinsDynamic, CSS blt-*.',
      async run({ page, config }) {
        const role = config.users.membro.email ? 'membro' : 'superadmin';
        await ensureLoggedIn(page, config, role);
        await gotoAndReady(page, `${config.baseUrl}/membros.html?page=boletins`, config.timeout);
        await page.waitForTimeout(2500);
        const stats = await hasVisible(page, '#bltStatsStrip, .blt-stats, [id*="bltStats"]');
        const search = await hasVisible(page, '#bltSearchInput, input[placeholder*="Buscar"]');
        const grid = await hasVisible(page, '#bltGrid, .blt-grid, [id*="bltGrid"]');
        const anyCard = await page.locator('#bltGrid .blt-card, .blt-card').count().catch(() => 0);
        assertCond(grid || stats, 'UI de boletins não encontrada', { stats, search, grid, anyCard }, 'Revisar renderBulletinsDynamic e markup boletins.');
        return { stats, search, grid, anyCard };
      }
    },
    {
      id: 'boletins-search-filter',
      expected: 'Busca/filtro de boletins reage sem erro JS',
      fixHint: 'Verificar handlers de busca/filtro/ordenação em membros.html.',
      async run({ page, config }) {
        const role = config.users.membro.email ? 'membro' : 'superadmin';
        await ensureLoggedIn(page, config, role);
        await gotoAndReady(page, `${config.baseUrl}/membros.html?page=boletins`, config.timeout);
        await page.waitForTimeout(2500);
        const search = page.locator('#bltSearchInput').first();
        if (await search.isVisible().catch(() => false)) {
          await search.fill('ABS');
          await page.waitForTimeout(800);
          await search.fill('');
          await page.waitForTimeout(500);
        }
        const sort = page.locator('#bltSort, select[id*="bltSort"]').first();
        if (await sort.isVisible().catch(() => false)) {
          await sort.selectOption({ index: 1 }).catch(() => {});
          await page.waitForTimeout(500);
        }
        const errors = [];
        page.on('pageerror', e => errors.push(String(e.message || e)));
        await page.waitForTimeout(500);
        assertCond(errors.length === 0, 'Erros JS ao interagir com boletins', errors, 'Corrigir handlers de busca/filtro.');
        return { searchUsed: await search.isVisible().catch(() => false), sortUsed: await sort.isVisible().catch(() => false) };
      }
    }
  ]
};
