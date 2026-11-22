import { assertCond } from '../utils.mjs';
import { gotoAndReady, ensureLoggedIn, hasVisible } from './_helpers.mjs';

const PUBLIC_PAGES = [
  ['/', 'Home'],
  ['/login.html', 'Login'],
  ['/reset-password.html', 'Reset Password'],
  ['/lgpd.html', 'LGPD'],
  ['/certifications.html', 'Certifications'],
  ['/verificar.html', 'Verificar'],
  ['/api-docs.html', 'API Docs'],
];

async function safeGoto(page, baseUrl, path, timeout) {
  const resp = await gotoAndReady(page, `${baseUrl}${path}`, timeout);
  return { status: resp?.status?.() ?? null, url: page.url() };
}

async function noCriticalPageErrors(page) {
  const errors = [];
  const handler = (e) => errors.push(String(e?.message || e));
  page.on('pageerror', handler);
  await page.waitForTimeout(800);
  page.off('pageerror', handler);
  return errors.filter(e => !/ResizeObserver|Non-Error promise rejection/i.test(e));
}

async function checkLayoutOverflow(page) {
  return page.evaluate(() => {
    const de = document.documentElement;
    const body = document.body;
    return {
      scrollW: Math.max(de?.scrollWidth || 0, body?.scrollWidth || 0),
      clientW: de?.clientWidth || window.innerWidth,
      overflow: Math.max(de?.scrollWidth || 0, body?.scrollWidth || 0) - (de?.clientWidth || window.innerWidth),
    };
  });
}

const BASE_TESTS = [
    {
      id: 'persona-curioso-explorador',
      expected: 'Usuário curioso navega páginas públicas sem erros críticos',
      fixHint: 'Verificar links, assets, console errors e layout básico nas páginas públicas.',
      async run({ page, config }) {
        const results = [];
        for (const [path, name] of PUBLIC_PAGES) {
          const r = await safeGoto(page, config.baseUrl, path, config.timeout);
          const errs = await noCriticalPageErrors(page);
          const overflow = await checkLayoutOverflow(page);
          results.push({ path, name, ...r, errs: errs.length, overflow: overflow.overflow });
          assertCond((r.status ?? 200) < 400, `${name} retornou status ruim`, r, `Verificar rota ${path}`);
          assertCond(errs.length === 0, `Erros JS em ${name}`, { path, errs }, `Corrigir JS em ${path}`);
        }
        return results;
      }
    },
    {
      id: 'persona-apressado-duplo-clique',
      expected: 'Cliques rápidos/duplos não quebram login ou geram estado inconsistente',
      fixHint: 'Adicionar debounce/disable em submit e proteger handlers contra duplo clique.',
      async run({ page, config }) {
        await gotoAndReady(page, `${config.baseUrl}/login.html`, config.timeout);
        await page.fill('#email, input[type="email"]', 'apressado+teste@adaspro.local');
        await page.fill('#password, input[type="password"]', 'senha-errada');
        const submit = page.locator('button[type="submit"], #btnLogin, .btn-login').first();
        await submit.dblclick().catch(() => submit.click());
        await page.waitForTimeout(500);
        await submit.click({ force: true }).catch(() => {});
        await page.waitForTimeout(2500);
        const session = await page.evaluate(() => !!localStorage.getItem('adaspro_session'));
        const errs = await noCriticalPageErrors(page);
        assertCond(!session, 'Sessão criada em cenário de login inválido/apressado', { session }, 'Bloquear login inválido e evitar race no submit.');
        assertCond(errs.length === 0, 'Erros JS após duplo clique', { errs }, 'Proteger handlers de clique/submit.');
        return { session, errs };
      }
    },
    {
      id: 'persona-mobile-touch',
      expected: 'Páginas públicas principais funcionam em viewport mobile sem overflow grave',
      fixHint: 'Ajustar CSS responsivo, menu mobile e containers com overflow.',
      async run({ page, config }) {
        await page.setViewportSize({ width: 390, height: 844 });
        const paths = ['/', '/login.html', '/membros.html', '/lgpd.html'];
        const out = [];
        for (const p of paths) {
          await gotoAndReady(page, `${config.baseUrl}${p}`, config.timeout);
          const ov = await checkLayoutOverflow(page);
          const errs = await noCriticalPageErrors(page);
          out.push({ p, overflow: ov.overflow, errs: errs.length });
          assertCond(ov.overflow <= 24, `Overflow horizontal em mobile: ${p}`, ov, `Corrigir CSS responsivo em ${p}`);
          assertCond(errs.length === 0, `Erro JS mobile em ${p}`, { errs }, `Corrigir JS responsivo em ${p}`);
        }
        await page.setViewportSize({ width: 1366, height: 900 });
        return out;
      }
    },
    {
      id: 'persona-teclado-acessibilidade',
      expected: 'Formulário de login recebe foco por teclado e botões são acionáveis',
      fixHint: 'Garantir tabindex/ordem de foco e estilos :focus-visible em login.',
      async run({ page, config }) {
        await gotoAndReady(page, `${config.baseUrl}/login.html`, config.timeout);
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        const focused = await page.evaluate(() => ({ tag: document.activeElement?.tagName, id: document.activeElement?.id, type: document.activeElement?.getAttribute('type') }));
        const hasFocusable = await page.evaluate(() => !!document.querySelector('input,button,a,select,textarea'));
        assertCond(hasFocusable, 'Nenhum elemento focável no login', {}, 'Adicionar controles acessíveis no login.');
        return { focused };
      }
    },
    {
      id: 'persona-dados-invalidos',
      expected: 'Inputs inválidos/longos não causam crash nem criam sessão',
      fixHint: 'Validar tamanho/formato no frontend e backend; tratar erros com segurança.',
      async run({ page, config }) {
        await gotoAndReady(page, `${config.baseUrl}/login.html`, config.timeout);
        const long = 'a'.repeat(300) + '@test.local';
        await page.fill('#email, input[type="email"]', long);
        await page.fill('#password, input[type="password"]', 'x'.repeat(200));
        await page.click('button[type="submit"], #btnLogin, .btn-login').catch(() => {});
        await page.waitForTimeout(2500);
        const session = await page.evaluate(() => !!localStorage.getItem('adaspro_session'));
        const errs = await noCriticalPageErrors(page);
        assertCond(!session, 'Sessão criada com dados inválidos/longos', { session }, 'Validar e rejeitar entrada inválida.');
        assertCond(errs.length === 0, 'Erro JS com dados inválidos', { errs }, 'Tratar exceções de validação/input.');
        return { session, longLen: long.length, errs: errs.length };
      }
    },
    {
      id: 'persona-navegacao-confusa',
      expected: 'Back/forward/refresh/deep links não deixam página em estado quebrado',
      fixHint: 'Revisar roteamento, guards, history.replaceState e inicialização por query param.',
      async run({ page, config }) {
        await gotoAndReady(page, `${config.baseUrl}/`, config.timeout);
        await gotoAndReady(page, `${config.baseUrl}/login.html`, config.timeout);
        await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => {});
        await page.waitForTimeout(800);
        await page.goForward({ waitUntil: 'domcontentloaded' }).catch(() => {});
        await page.waitForTimeout(800);
        await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
        await page.waitForTimeout(800);
        const errs = await noCriticalPageErrors(page);
        const url = page.url();
        assertCond(errs.length === 0, 'Erro JS após navegação confusa', { errs, url }, 'Verificar handlers de history/route.');
        // deep link guard
        await gotoAndReady(page, `${config.baseUrl}/membros.html?page=boletins`, config.timeout);
        await page.waitForTimeout(1500);
        const guarded = page.url().includes('/login') || await page.evaluate(() => !!document.getElementById('appShell') || !!document.getElementById('authLoading'));
        assertCond(guarded, 'Deep link de membros sem guard claro', { url: page.url() }, 'Verificar guard de autenticação/redirecionamento.');
        return { url: page.url(), guarded };
      }
    },
    {
      id: 'persona-admin-poweruser',
      requiresAuth: true,
      expected: 'Admin navega tabs, filtra usuários e abre modal de permissões sem erro',
      fixHint: 'Verificar navegação admin, filtros, modal de permissões e handlers.',
      async run({ page, config }) {
        await ensureLoggedIn(page, config, 'superadmin');
        await gotoAndReady(page, `${config.baseUrl}/admin.html`, config.timeout);
        await page.waitForTimeout(2500);
        const adminOk = await page.evaluate(() => !!document.querySelector('#sidebar, .sidebar, [data-page], #pageUsers, #usersTbody'));
        assertCond(adminOk, 'Painel admin não carregou', { url: page.url() }, 'Verificar admin.html/auth guard.');
        // nav through main pages
        for (const p of ['usuarios','suporte','configuracoes','auditoria']) {
          const nav = page.locator(`[data-act="navPage"][data-page="${p}"], [data-page="${p}"]`).first();
          if (await nav.isVisible().catch(() => false)) { await nav.click().catch(() => {}); await page.waitForTimeout(700); }
        }
        await page.locator('[data-act="navPage"][data-page="usuarios"], [data-page="usuarios"]').first().click().catch(() => {});
        await page.waitForTimeout(1200);
        const search = page.locator('#userSearch').first();
        if (await search.isVisible().catch(() => false)) { await search.fill('a').catch(() => {}); await page.waitForTimeout(500); await search.fill('').catch(() => {}); }
        const permBtn = page.locator('[data-act="openPerm"]').first();
        const hasPerm = await permBtn.count() > 0;
        if (hasPerm) {
          await permBtn.scrollIntoViewIfNeeded().catch(() => {});
          await permBtn.click({ force: true }).catch(() => {});
          await page.waitForTimeout(1000);
          const modalVisible = await page.evaluate(() => {
            const m = document.getElementById('permModal'); if (!m) return false;
            const s = getComputedStyle(m); const r = m.getBoundingClientRect();
            return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 100;
          });
          assertCond(modalVisible, 'Modal de permissões não abriu no fluxo power user', {}, 'Verificar openPermModal/handlers.');
          await page.keyboard.press('Escape').catch(() => {});
        }
        const errs = await noCriticalPageErrors(page);
        assertCond(errs.length === 0, 'Erros JS no fluxo admin power user', { errs }, 'Corrigir erros no admin.');
        return { adminOk, hasPerm, errs: errs.length };
      }
    },
    {
      id: 'persona-membro-engajado',
      requiresAuth: true,
      expected: 'Membro navega boletins, busca/filtra/ordena sem erro',
      fixHint: 'Verificar renderBulletinsDynamic, filtros, search e deep-link de boletins.',
      async run({ page, config }) {
        await ensureLoggedIn(page, config, 'superadmin');
        await gotoAndReady(page, `${config.baseUrl}/membros.html?page=boletins`, config.timeout);
        await page.waitForTimeout(3500);
        const active = await page.evaluate(() => document.querySelector('.page.active')?.id || null);
        assertCond(active === 'pageBoletins', 'Deep link boletins não ativou página', { active, url: page.url() }, 'Verificar _initialPage/showPage em membros.html.');
        const stats = await hasVisible(page, '#bltStatsStrip');
        const search = await hasVisible(page, '#bltSearchInput');
        const grid = await hasVisible(page, '#bltGrid');
        assertCond(stats && search && grid, 'UI de boletins incompleta', { stats, search, grid }, 'Revisar markup/render boletins.');
        if (search) { await page.fill('#bltSearchInput', 'ADAS').catch(() => {}); await page.waitForTimeout(500); await page.fill('#bltSearchInput', '').catch(() => {}); }
        const sort = page.locator('#bltSortSelect').first();
        if (await sort.isVisible().catch(() => false)) { await sort.selectOption('alpha').catch(() => {}); await page.waitForTimeout(300); }
        const errs = await noCriticalPageErrors(page);
        assertCond(errs.length === 0, 'Erros JS em boletins', { errs }, 'Corrigir JS de boletins.');
        return { active, stats, search, grid };
      }
    },
    {
      id: 'persona-superadmin-gestor',
      requiresAuth: true,
      expected: 'Superadmin abre áreas principais e não encontra erro JS crítico',
      fixHint: 'Verificar superadmin.html navegação, drawers e renderizações.',
      async run({ page, config }) {
        await ensureLoggedIn(page, config, 'superadmin');
        await gotoAndReady(page, `${config.baseUrl}/superadmin.html`, config.timeout);
        await page.waitForTimeout(3500);
        const ok = await page.evaluate(() => !!document.querySelector('#sidebar, .sidebar, main, .page, body'));
        assertCond(ok, 'Superadmin não carregou', { url: page.url() }, 'Verificar superadmin.html.');
        // try open/close new user drawer if present
        const opened = await page.evaluate(() => { if (typeof openDrawerNewUser === 'function') { openDrawerNewUser(); return true; } return false; });
        if (opened) {
          await page.waitForTimeout(800);
          const drawerOpen = await hasVisible(page, '#drawerNewUser.open, #drawerNewUser[style*="display"] , #drawerNewUser');
          await page.keyboard.press('Escape').catch(() => {});
          await page.evaluate(() => { if (typeof closeDrawerNewUser === 'function') closeDrawerNewUser(); }).catch(() => {});
          return { ok, opened, drawerOpen };
        }
        const errs = await noCriticalPageErrors(page);
        assertCond(errs.length === 0, 'Erros JS no superadmin', { errs }, 'Corrigir superadmin.html.');
        return { ok, opened };
      }
    },
    {
      id: 'persona-edge-recuperacao',
      expected: 'Páginas de recuperação/verificação lidam bem com estados inválidos/sem token',
      fixHint: 'Verificar reset-password, mfa-verify, verificar, api-docs, email-config guard.',
      async run({ page, config }) {
        const checks = [];
        for (const [path, name] of [['/reset-password.html','reset'], ['/mfa-verify.html','mfa'], ['/verificar.html','verificar'], ['/api-docs.html','api-docs'], ['/email-config.html','email-config']]) {
          await gotoAndReady(page, `${config.baseUrl}${path}`, config.timeout);
          await page.waitForTimeout(1200);
          const errs = await noCriticalPageErrors(page);
          const status = await page.evaluate(() => ({ url: location.href, title: document.title, hasBody: !!document.body?.innerText?.trim() }));
          checks.push({ path, name, errs: errs.length, ...status });
          assertCond(errs.length === 0, `Erro JS em ${name}`, { path, errs }, `Corrigir ${path}`);
        }
        return checks;
      }
    },
  ];

const REPEAT = Math.max(1, Number(process.env.TEST_EXPLORATORY_ROUNDS || 10));
const tests = [];
for (let round = 1; round <= REPEAT; round++) {
  for (const t of BASE_TESTS) {
    tests.push({
      ...t,
      id: `r${round}-${t.id}`,
      expected: `[Round ${round}/${REPEAT}] ${t.expected}`,
      async run(ctx) {
        // small jitter between rounds to vary timing
        if (round > 1) await ctx.page.waitForTimeout(150 * (round % 5));
        return t.run(ctx);
      },
    });
  }
}

export const exploratoryScenario = {
  id: 'exploratory',
  name: `Exploratory Human-Like Personas (${REPEAT}x)`,
  requiresAuth: false,
  tests,
};
