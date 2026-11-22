import { assertCond } from '../utils.mjs';
import { ensureLoggedIn, gotoAndReady, hasVisible } from './_helpers.mjs';

export const auditScenario = {
  id: 'audit',
  name: 'Audit / Activity Tracking',
  requiresAuth: true,
  tests: [
    {
      id: 'audit-page-renders',
      expected: 'Aba Auditoria renderiza logs administrativos e seção de atividade/caminho',
      fixHint: 'Verificar admin.html auditoria, AUTH.getAuditLogs/getActivityLogs, migration user_activity_logs.',
      async run({ page, config }) {
        await ensureLoggedIn(page, config, 'superadmin');
        await gotoAndReady(page, `${config.baseUrl}/admin.html`, config.timeout);
        await page.waitForTimeout(1200);
        const nav = page.locator('[data-act="navPage"][data-page="auditoria"]').first();
        if (await nav.isVisible().catch(() => false)) await nav.click();
        await page.waitForTimeout(1500);
        const body = await page.content();
        const hasAudit = /auditoria|logs administrativos|atividade e caminho|user_activity/i.test(body);
        assertCond(hasAudit, 'Conteúdo de auditoria não encontrado', { hasAudit, url: page.url() }, 'Revisar renderização da página Auditoria.');
        return { hasAudit };
      }
    },
    {
      id: 'activity-table-or-empty-state',
      expected: 'Tabela/estado de atividade está presente (mesmo sem registros)',
      fixHint: 'Verificar renderActivityLogs, tabela #activityTable, migration/RLS em user_activity_logs.',
      async run({ page, config }) {
        await ensureLoggedIn(page, config, 'superadmin');
        await gotoAndReady(page, `${config.baseUrl}/admin.html`, config.timeout);
        await page.locator('[data-act="navPage"][data-page="auditoria"]').first().click().catch(() => {});
        await page.waitForTimeout(1500);
        // try to click activity tab if exists
        const actTab = page.locator('[data-act="auditTab"][data-tab="atividade"], button:has-text("Atividade"), .page-tab:has-text("Atividade")').first();
        if (await actTab.isVisible().catch(() => false)) { await actTab.click().catch(()=>{}); await page.waitForTimeout(1000); }
        const hasTable = await hasVisible(page, '#activityTable, #activityLog, table');
        const text = (await page.innerText('body').catch(() => '')).toLowerCase();
        const hasState = hasTable || /atividade|caminho|nenhum|sem registro|page_view|route_change/.test(text);
        assertCond(hasState, 'Seção de atividade/caminho não encontrada', { hasTable }, 'Verificar aba Atividade e caminho dos usuários.');
        return { hasTable };
      }
    }
  ]
};
