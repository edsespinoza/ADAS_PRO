#!/usr/bin/env node
/**
 * ADAS PRO - System Test Agent
 * Agente automatizado de smoke/E2E com logs estruturados.
 *
 * Requisitos:
 *   npm i -D @playwright/test
 *   npx playwright install chromium
 *
 * Uso:
 *   TEST_BASE_URL=https://adaspro.com.br \
 *   TEST_USER_EMAIL=... TEST_USER_PASSWORD=... \
 *   node scripts/system-test-agent.mjs
 *
 * Saídas:
 *   reports/system-test-agent/<timestamp>/report.json
 *   reports/system-test-agent/<timestamp>/report.md
 *   reports/system-test-agent/<timestamp>/screenshots/*.png
 *   reports/system-test-agent/<timestamp>/console.log
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { chromium } from '@playwright/test';

const BASE_URL = (process.env.TEST_BASE_URL || 'https://adaspro.com.br').replace(/\/$/, '');
const USER_EMAIL = process.env.TEST_USER_EMAIL || '';
const USER_PASSWORD = process.env.TEST_USER_PASSWORD || '';
const HEADLESS = process.env.TEST_HEADLESS !== 'false';
const TIMEOUT = Number(process.env.TEST_TIMEOUT || 30000);
const ts = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = path.resolve('reports/system-test-agent', ts);
const shotsDir = path.join(outDir, 'screenshots');
fs.mkdirSync(shotsDir, { recursive: true });

const results = [];
const consoleEvents = [];
const now = () => new Date().toISOString();

function logLine(msg) { console.log(msg); fs.appendFileSync(path.join(outDir, 'console.log'), msg + '\n'); }

async function screenshot(page, name) {
  const file = path.join(shotsDir, `${name.replace(/[^a-z0-9-_]/gi, '_')}.png`);
  try { await page.screenshot({ path: file, fullPage: true }); return file; } catch { return null; }
}

async function runStep(page, step) {
  const entry = {
    id: step.id,
    name: step.name,
    expected: step.expected,
    status: 'running',
    startedAt: now(),
    endedAt: null,
    observed: null,
    error: null,
    screenshot: null,
    fixHint: step.fixHint || null,
    url: null,
  };
  logLine(`\n[STEP] ${step.id} ${step.name}`);
  try {
    const observed = await step.run(page);
    entry.status = 'pass';
    entry.observed = observed ?? 'ok';
    logLine(`  PASS: ${entry.observed}`);
  } catch (e) {
    entry.status = 'fail';
    entry.observed = e?.observed || null;
    entry.error = e?.stack || String(e);
    logLine(`  FAIL: ${entry.error}`);
    entry.screenshot = await screenshot(page, `fail-${step.id}`);
  } finally {
    entry.endedAt = now();
    entry.url = page.url();
    if (!entry.screenshot) entry.screenshot = await screenshot(page, `step-${step.id}`);
    results.push(entry);
  }
}

function assertCond(cond, message, observed) {
  if (!cond) {
    const err = new Error(message);
    err.observed = observed;
    throw err;
  }
}

async function login(page) {
  await page.goto(`${BASE_URL}/login.html`, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
  await page.waitForTimeout(1500);
  if (!USER_EMAIL || !USER_PASSWORD) throw new Error('TEST_USER_EMAIL/TEST_USER_PASSWORD não definidos');
  await page.fill('#email, input[type="email"]', USER_EMAIL);
  await page.fill('#password, input[type="password"]', USER_PASSWORD);
  await page.click('button[type="submit"], #btnLogin, .btn-login');
  await page.waitForTimeout(3000);
}

const steps = [
  {
    id: 'home-load',
    name: 'Home carrega',
    expected: 'Página inicial responde e exibe conteúdo principal',
    fixHint: 'Verificar deploy/Vercel, index.html, erros de console e CSP.',
    async run(page) {
      const resp = await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
      assertCond(resp && resp.status() < 400, `HTTP inesperado: ${resp?.status()}`, `status=${resp?.status()}`);
      await page.waitForTimeout(1500);
      const title = await page.title();
      assertCond(title.length > 0, 'Título vazio', `title=${title}`);
      return `status=${resp.status()} title=${title}`;
    },
  },
  {
    id: 'login-page',
    name: 'Página de login carrega',
    expected: 'Formulário de login visível',
    fixHint: 'Verificar login.html, js/login.js, js/auth.js, console/CSP.',
    async run(page) {
      await page.goto(`${BASE_URL}/login.html`, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
      await page.waitForTimeout(1500);
      const emailVisible = await page.locator('#email, input[type="email"]').first().isVisible().catch(() => false);
      const passVisible = await page.locator('#password, input[type="password"]').first().isVisible().catch(() => false);
      assertCond(emailVisible && passVisible, 'Campos de login não visíveis', { emailVisible, passVisible });
      return { emailVisible, passVisible };
    },
  },
  {
    id: 'auth-login',
    name: 'Login com credencial de teste',
    expected: 'Autenticação concluída e redirecionamento/área autenticada disponível',
    fixHint: 'Verificar js/auth.js, Supabase Auth, credenciais de teste, MFA, bloqueio/expiração.',
    async run(page) {
      await login(page);
      const url = page.url();
      const hasSession = await page.evaluate(() => !!localStorage.getItem('adaspro_session'));
      assertCond(hasSession || !url.includes('/login.html'), 'Login não estabeleceu sessão', { url, hasSession });
      return { url, hasSession };
    },
  },
  {
    id: 'admin-permissions-modal',
    name: 'Admin abre modal de permissões',
    expected: 'Modal Gerenciar acesso abre com grid de permissões e ações em massa',
    fixHint: 'Verificar admin.html (permModal, pPerms, permBulk), css/auth.css, handlers data-act e console JS.',
    async run(page) {
      await page.goto(`${BASE_URL}/admin`, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
      await page.waitForTimeout(2500);
      const editBtn = page.locator('[data-act="openPerm"], button[title="Gerenciar acesso"], button:has-text("⚙")').first();
      const count = await editBtn.count().catch(() => 0);
      if (count > 0) await editBtn.click({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(1500);
      const modalVisible = await page.locator('#permModal').first().isVisible().catch(() => false);
      const permsGrid = await page.locator('#pPerms, .permissions-grid').first().isVisible().catch(() => false);
      const bulkAll = await page.locator('[data-act="permBulk"][data-mode="all"], button:has-text("Permitir todas")').first().isVisible().catch(() => false);
      assertCond(modalVisible, 'Modal de permissões não abriu/visível', { modalVisible, permsGrid, bulkAll, url: page.url() });
      return { modalVisible, permsGrid, bulkAll };
    },
  },
  {
    id: 'membros-bulletins',
    name: 'Aba Boletins carrega com controles',
    expected: 'Página de boletins mostra stats, busca/filtros e grid',
    fixHint: 'Verificar membros.html seção pageBoletins, renderBulletinsDynamic, CSS blt-* e erros JS.',
    async run(page) {
      await page.goto(`${BASE_URL}/membros.html?page=boletins`, { waitUntil: 'domcontentloaded', timeout: TIMEOUT });
      await page.waitForTimeout(2500);
      const stats = await page.locator('#bltStatsStrip').first().isVisible().catch(() => false);
      const search = await page.locator('#bltSearchInput').first().isVisible().catch(() => false);
      const grid = await page.locator('#bltGrid').first().isVisible().catch(() => false);
      const cards = await page.locator('#bltGrid .blt-card').count().catch(() => 0);
      assertCond(grid, 'Grid de boletins não encontrado', { stats, search, grid, cards });
      return { stats, search, grid, cards };
    },
  },
];

function writeReports() {
  const summary = {
    total: results.length,
    pass: results.filter(r => r.status === 'pass').length,
    fail: results.filter(r => r.status === 'fail').length,
  };
  const report = {
    generatedAt: now(),
    baseUrl: BASE_URL,
    headless: HEADLESS,
    summary,
    environment: { node: process.version, platform: process.platform },
    results,
    consoleEvents,
  };
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  const md = [
    `# System Test Agent Report`,
    ``,
    `- Generated: ${report.generatedAt}`,
    `- Base URL: ${BASE_URL}`,
    `- Total: ${summary.total} | Pass: ${summary.pass} | Fail: ${summary.fail}`,
    ``,
    `## Results`,
    ``,
    `| ID | Step | Status | Expected | Observed | Fix hint | Screenshot |`,
    `|---|---|---:|---|---|---|---|`,
    ...results.map(r => `| ${r.id} | ${r.name} | ${r.status.toUpperCase()} | ${String(r.expected).replace(/\|/g,'/')} | ${String(r.observed ?? r.error ?? '').replace(/\|/g,'/').replace(/\n/g,' ')} | ${String(r.fixHint||'').replace(/\|/g,'/')} | ${r.screenshot ? path.basename(r.screenshot) : ''} |`),
    ``,
    `## Console/Page Errors`,
    ``,
    ...consoleEvents.slice(0,200).map(e => `- [${e.type}] ${e.text}`),
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'report.md'), md);
  logLine(`\nReport written to ${outDir}`);
  logLine(`Summary: ${JSON.stringify(summary)}`);
}

async function main() {
  logLine(`System Test Agent starting: ${BASE_URL}`);
  const browser = await chromium.launch({ headless: HEADLESS });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT);

  page.on('console', msg => consoleEvents.push({ type: `console:${msg.type()}`, text: msg.text(), at: now() }));
  page.on('pageerror', err => consoleEvents.push({ type: 'pageerror', text: err.stack || err.message, at: now() }));
  page.on('requestfailed', req => consoleEvents.push({ type: 'requestfailed', text: `${req.url()} :: ${req.failure()?.errorText || ''}`, at: now() }));

  try {
    for (const step of steps) await runStep(page, step);
  } finally {
    await browser.close().catch(() => {});
    writeReports();
  }

  const failed = results.filter(r => r.status === 'fail').length;
  process.exit(failed ? 1 : 0);
}

main().catch(e => {
  fs.appendFileSync(path.join(outDir, 'console.log'), `FATAL: ${e.stack || e}\n`);
  console.error(e);
  process.exit(2);
});
