import { assertCond } from '../utils.mjs';
import { ensureLoggedIn, gotoAndReady } from './_helpers.mjs';

const VIEWPORTS = [
  ['desktop', { width: 1366, height: 900 }],
  ['tablet', { width: 768, height: 1024 }],
  ['mobile', { width: 390, height: 844 }],
];

export const responsiveScenario = {
  id: 'responsive',
  name: 'Responsive / Layout Sanity',
  requiresAuth: true,
  tests: VIEWPORTS.map(([name, vp]) => ({
    id: `admin-layout-${name}`,
    expected: `Admin sem overflow horizontal grave em ${name}`,
    fixHint: 'Revisar CSS responsivo, grids, modais e tabelas em admin/superadmin.',
    async run({ page, config }) {
      await page.setViewportSize(vp);
      await ensureLoggedIn(page, config, 'superadmin');
      await gotoAndReady(page, `${config.baseUrl}/admin.html`, config.timeout);
      await page.waitForTimeout(2000);
      const overflow = await page.evaluate(() => {
        const de = document.documentElement;
        return { scrollWidth: de.scrollWidth, clientWidth: de.clientWidth, overflow: de.scrollWidth - de.clientWidth };
      });
      assertCond(overflow.overflow <= 40, `Overflow horizontal em ${name}`, { ...overflow, viewport: vp }, 'Ajustar CSS responsivo/tabelas/modais para evitar overflow.');
      return { viewport: vp, ...overflow };
    }
  }))
};
