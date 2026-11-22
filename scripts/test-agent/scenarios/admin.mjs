import { assertCond } from '../utils.mjs';
import { ensureLoggedIn, gotoAndReady, hasVisible, countVisible } from './_helpers.mjs';

async function openAdmin(page, config) {
  await ensureLoggedIn(page, config, 'superadmin');
  await gotoAndReady(page, `${config.baseUrl}/admin.html`, config.timeout);
  await page.waitForTimeout(1800);
  assertCond(!page.url().includes('login'), 'Redirecionado para login ao acessar admin', { url: page.url() }, 'Verificar auth/role/guard do admin.');
}

async function nav(page, pageId) {
  const sel = `[data-act="navPage"][data-page="${pageId}"]`;
  const el = page.locator(sel).first();
  if (await el.isVisible().catch(() => false)) {
    await el.click({ timeout: 5000 });
    await page.waitForTimeout(1200);
  }
}

export const adminScenario = {
  id: 'admin',
  name: 'Admin Panel - Full Coverage',
  requiresAuth: true,
  tests: [
    {
      id: 'admin-loads',
      expected: 'Painel admin carrega após login',
      fixHint: 'Verificar admin.html, auth guard, console JS, CSP.',
      async run({ page, config }) {
        await openAdmin(page, config);
        const sidebar = await hasVisible(page, '.sidebar, #sidebar, nav');
        const content = await hasVisible(page, '#pageDashboard, .page.active, .admin-content, main');
        assertCond(sidebar || content, 'Layout admin não renderizou', { sidebar, content, url: page.url() }, 'Verificar admin.html e erros de JS.');
        return { sidebar, content, url: page.url() };
      }
    },
    {
      id: 'users-page-loads',
      expected: 'Página de usuários carrega tabela/lista',
      fixHint: 'Verificar renderização de usuários, AUTH.getUsers, tabela #usersTable.',
      async run({ page, config }) {
        await openAdmin(page, config);
        await nav(page, 'usuarios');
        const table = await hasVisible(page, '#usersTable, table, .users-table, [data-users]');
        assertCond(table, 'Tabela de usuários não visível', { table }, 'Verificar página Usuários no admin.');
        return { table };
      }
    },
    {
      id: 'permissions-modal-opens',
      expected: 'Modal Gerenciar acesso abre sem erro de layout/JS',
      fixHint: 'Verificar openPermModal, #permModal, data-act handlers, erros console em admin.html.',
      async run({ page, config }) {
        await openAdmin(page, config);
        await nav(page, 'usuarios');
        await page.waitForTimeout(1500);
        await page.waitForSelector('[data-act="openPerm"]', { timeout: 10000 }).catch(() => {});
        const btns = page.locator('[data-act="openPerm"]');
        const count = await btns.count();
        assertCond(count > 0, 'Nenhum botão de gerenciar acesso encontrado', { count }, 'Verificar renderização da lista de usuários e botões de permissão.');
        let btn = btns.first();
        for (let i = 0; i < count; i++) {
          const cand = btns.nth(i);
          if (await cand.isVisible().catch(() => false)) { btn = cand; break; }
        }
        await btn.scrollIntoViewIfNeeded().catch(() => {});
        await btn.click({ timeout: 5000, force: true });
        await page.waitForTimeout(1200);
        const modal = await hasVisible(page, '#permModal');
        assertCond(modal, 'Modal de permissões não abriu', { modal }, 'Verificar JS openPermModal/data-act binding.');
        const grid = await hasVisible(page, '#pPerms');
        const items = await countVisible(page, '#pPerms input[type="checkbox"]');
        const bulk = await countVisible(page, '[data-act="permBulk"]');
        assertCond(grid, 'Grid de permissões não visível', { grid, items, bulk }, 'Verificar #pPerms e renderização de categorias.');
        assertCond(items >= 1, 'Nenhum checkbox de permissão renderizado', { items }, 'Verificar CATS/render de permissões.');
        // layout sanity checks
        const layout = await page.evaluate(() => {
          const modal = document.querySelector('#permModal .modal, #permModal');
          const grid = document.querySelector('#pPerms');
          const m = modal?.getBoundingClientRect();
          const g = grid?.getBoundingClientRect();
          const overflow = g ? (g.scrollWidth - g.clientWidth) : 0;
          return { modalW: m?.width, modalH: m?.height, gridW: g?.width, gridH: g?.height, overflowX: overflow };
        });
        assertCond((layout.modalW || 0) > 280, 'Modal com largura suspeita', layout, 'Revisar CSS .modal/#permModal largura/responsividade.');
        return { modal, grid, items, bulk, layout };
      }
    },
    {
      id: 'permissions-bulk-actions',
      expected: 'Ações em massa (Permitir/Negar todas) atualizam checkboxes e contador',
      fixHint: 'Verificar permBulkAction, syncPermItemState, updatePermCount em admin.html.',
      async run({ page, config }) {
        await openAdmin(page, config);
        await nav(page, 'usuarios');
        await page.waitForTimeout(1500);
        await page.waitForSelector('[data-act="openPerm"]', { timeout: 10000 }).catch(() => {});
        const btns = page.locator('[data-act="openPerm"]');
        const count = await btns.count();
        assertCond(count > 0, 'Nenhum botão de gerenciar acesso encontrado', { count }, 'Verificar renderização da lista de usuários e botões de permissão.');
        let btn = btns.first();
        for (let i = 0; i < count; i++) {
          const cand = btns.nth(i);
          if (await cand.isVisible().catch(() => false)) { btn = cand; break; }
        }
        await btn.scrollIntoViewIfNeeded().catch(() => {});
        await btn.click({ timeout: 5000, force: true });
        await page.waitForTimeout(1200);
        const allBtn = page.locator('[data-act="permBulk"][data-mode="all"]').first();
        const noneBtn = page.locator('[data-act="permBulk"][data-mode="none"]').first();
        if (await allBtn.isVisible().catch(() => false)) await allBtn.click();
        await page.waitForTimeout(500);
        const checkedAll = await page.evaluate(() => [...document.querySelectorAll('#pPerms input[type="checkbox"]')].every(i => i.checked));
        if (await noneBtn.isVisible().catch(() => false)) await noneBtn.click();
        await page.waitForTimeout(500);
        const checkedNone = await page.evaluate(() => [...document.querySelectorAll('#pPerms input[type="checkbox"]')].every(i => !i.checked));
        assertCond(checkedAll, 'Permitir todas não marcou todos checkboxes', { checkedAll, checkedNone }, 'Corrigir permBulkAction mode=all.');
        assertCond(checkedNone, 'Negar todas não desmarcou checkboxes', { checkedAll, checkedNone }, 'Corrigir permBulkAction mode=none.');
        const label = await page.locator('#permCountLabel').first().innerText().catch(() => '');
        return { checkedAll, checkedNone, label };
      }
    },
    {
      id: 'permissions-save-guarded',
      expected: 'Salvar permissões funciona (somente com TEST_ALLOW_WRITES=true e target user)',
      fixHint: 'Verificar savePerms, AUTH.updatePermissions, feedback UI e auditoria.',
      async run({ page, config }) {
        assertCond(config.allowWrites, 'Escritas desabilitadas (TEST_ALLOW_WRITES=false)', { allowWrites: config.allowWrites }, 'Defina TEST_ALLOW_WRITES=true para testar gravação.');
        await openAdmin(page, config);
        await nav(page, 'usuarios');
        await page.waitForTimeout(1200);
        // pick target user if provided, else skip save to avoid touching random user
        if (config.targetUserEmail) {
          await page.fill('#userSearch', config.targetUserEmail).catch(() => {});
          await page.waitForTimeout(1000);
        } else {
          return { skipped: true, reason: 'Defina TEST_TARGET_USER_EMAIL para salvar permissões em usuário específico com segurança.' };
        }
        await page.waitForSelector('[data-act="openPerm"]', { timeout: 10000 }).catch(() => {});
        const btns = page.locator('[data-act="openPerm"]');
        assertCond(await btns.count() > 0, 'Usuário alvo não encontrado para teste de permissão', { target: config.targetUserEmail }, 'Verificar TEST_TARGET_USER_EMAIL.');
        let btn = btns.first();
        for (let i = 0; i < await btns.count(); i++) { const cand = btns.nth(i); if (await cand.isVisible().catch(() => false)) { btn = cand; break; } }
        await btn.scrollIntoViewIfNeeded().catch(() => {});
        await btn.click({ timeout: 5000, force: true });
        await page.waitForTimeout(1000);
        const save = page.locator('[data-act="savePerms"], button:has-text("Salvar")').first();
        assertCond(await save.isVisible().catch(() => false), 'Botão salvar permissões não visível', {}, 'Verificar modal de permissões.');
        await save.click({ timeout: 5000 });
        await page.waitForTimeout(1500);
        const modalOpen = await hasVisible(page, '#permModal');
        return { savedAttempted: true, modalStillOpen: modalOpen };
      }
    },
    {
      id: 'admin-audit-page',
      expected: 'Página Auditoria carrega logs/atividade',
      fixHint: 'Verificar página auditoria, tabs de logs/atividade, AUTH.getAuditLogs/getActivityLogs.',
      async run({ page, config }) {
        await openAdmin(page, config);
        await nav(page, 'auditoria');
        await page.waitForTimeout(1500);
        const pageVisible = await hasVisible(page, '#pageAuditoria, [id*="auditoria"], .page.active');
        const content = await page.evaluate(() => (document.body.innerText || '').toLowerCase());
        const hasAudit = /auditoria|log|atividade|caminho/.test(content);
        assertCond(pageVisible || hasAudit, 'Página de auditoria não carregou', { pageVisible, hasAudit }, 'Verificar seção Auditoria no admin.');
        return { pageVisible, hasAudit };
      }
    },
  ]
};
