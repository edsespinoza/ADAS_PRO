import { assertCond, waitForAny } from '../utils.mjs';

export async function gotoAndReady(page, url, timeout = 30000) {
  const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
  await page.waitForTimeout(1200);
  return resp;
}

async function loginAsOnce(page, config, role = 'superadmin') {
  const creds = config.users[role] || config.users.superadmin;
  assertCond(creds?.email && creds?.password, `Credenciais ausentes para role ${role}`, { role, hasEmail: !!creds?.email }, 'Defina TEST_USER_EMAIL/TEST_USER_PASSWORD ou variáveis por role.');
  await page.goto(`${config.baseUrl}/login.html`, { waitUntil: 'domcontentloaded', timeout: config.timeout });
  await page.waitForTimeout(1200);
  await page.fill('#email, input[type="email"], input[name="email"]', creds.email);
  await page.fill('#password, input[type="password"], input[name="password"]', creds.password);
  await Promise.allSettled([
    page.click('button[type="submit"], #btnLogin, .btn-login, button:has-text("Entrar")', { timeout: 5000 }),
  ]);
  // aguarda redirect/sessão (Supabase + app podem levar alguns segundos)
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(1000);
    const url = page.url();
    const session = await page.evaluate(() => {
      try { return !!localStorage.getItem('adaspro_session') || !!localStorage.getItem('sb-zqydyyticvtmirjzskly-auth-token'); } catch { return false; }
    });
    if (session && !url.includes('/login')) return { url, session, email: creds.email };
    if (!url.includes('/login')) return { url, session, email: creds.email };
  }
  const url = page.url();
  const session = await page.evaluate(() => {
    try { return !!localStorage.getItem('adaspro_session') || !!localStorage.getItem('sb-zqydyyticvtmirjzskly-auth-token'); } catch { return false; }
  });
  return { url, session, email: creds.email };
}

export async function loginAs(page, config, role = 'superadmin') {
  const first = await loginAsOnce(page, config, role);
  const ok = first?.session || !String(first?.url || '').includes('/login');
  if (ok) return first;
  // retry once after backoff (rate limit / transient auth)
  await page.waitForTimeout(8000);
  return loginAsOnce(page, config, role);
}

export async function ensureLoggedIn(page, config, role = 'superadmin') {
  // Reutiliza sessão existente no mesmo contexto para evitar rate limit/logins repetidos
  const currentUrl = page.url();
  const hasSession = await page.evaluate(() => {
    try { return !!localStorage.getItem('adaspro_session') || !!localStorage.getItem('sb-zqydyyticvtmirjzskly-auth-token'); } catch { return false; }
  }).catch(() => false);
  const onLogin = /\/login(\.html)?($|[?#])/.test(currentUrl || '') || (currentUrl || '').endsWith('/login');
  if (hasSession && !onLogin) return { url: currentUrl, session: true, email: config.users?.[role]?.email || config.users?.superadmin?.email || '', reused: true };

  const r = await loginAs(page, config, role);
  const stillLogin = /\/login(\.html)?($|[?#])/.test(r.url || '') || (r.url || '').endsWith('/login');
  assertCond(r.session || !stillLogin, `Login falhou para ${role}`, r, 'Verificar credenciais, MFA, bloqueio, rate limit, Supabase Auth ou seletor de login.');
  return r;
}

export async function logout(page, config) {
  // try UI logout
  const candidates = ['[data-act="logout"]', 'button:has-text("Sair")', 'a:has-text("Sair")', '#btnLogout'];
  for (const sel of candidates) {
    const loc = page.locator(sel).first();
    if (await loc.isVisible().catch(() => false)) {
      await loc.click().catch(() => {});
      await page.waitForTimeout(1500);
      break;
    }
  }
  await page.evaluate(() => {
    try {
      const keys = Object.keys(localStorage);
      for (const k of keys) {
        if (/^adaspro_|^sb-.*-auth-token$|supabase/i.test(k)) localStorage.removeItem(k);
      }
      sessionStorage.clear();
    } catch {}
  });
  await page.context().clearCookies().catch(() => {});
  await page.goto(`${config.baseUrl}/login.html`, { waitUntil: 'domcontentloaded', timeout: config.timeout }).catch(() => {});
}

export async function getVisibleText(page, selector) {
  try { return (await page.locator(selector).first().innerText({ timeout: 3000 })).trim(); } catch { return ''; }
}

export async function hasVisible(page, selector) {
  try { return await page.locator(selector).first().isVisible({ timeout: 2000 }); } catch { return false; }
}

export async function countVisible(page, selector) {
  try { return await page.locator(selector).count(); } catch { return 0; }
}

export async function openAdminPage(page, config, pageId) {
  await gotoAndReady(page, `${config.baseUrl}/admin.html`);
  await page.waitForTimeout(1200);
  // click nav
  const nav = page.locator(`[data-act="navPage"][data-page="${pageId}"]`).first();
  if (await nav.isVisible().catch(() => false)) {
    await nav.click().catch(() => {});
    await page.waitForTimeout(1200);
  }
  return hasVisible(page, `#page${pageId.charAt(0).toUpperCase() + pageId.slice(1)}, #page${pageId}, .page.active#page${pageId}`);
}
