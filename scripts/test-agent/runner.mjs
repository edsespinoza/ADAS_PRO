#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { config } from './config.mjs';
import { now, ensureDir, createLogger, safeScreenshot, collectDiagnostics, classifyFailure } from './utils.mjs';
import { writeReports } from './reporter.mjs';
import { allScenarios } from './scenarios/index.mjs';
import { loginAs } from './scenarios/_helpers.mjs';

async function loadChromium() {
  try {
    const mod = await import('@playwright/test');
    return mod.chromium;
  } catch (e) {
    console.error('Playwright não encontrado. Instale com:\n  npm i -D @playwright/test\n  npx playwright install chromium');
    console.error(String(e?.message || e));
    process.exit(2);
  }
}

const ts = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = path.resolve(config.outputDir, ts);
const shotsDir = path.join(outDir, 'screenshots');
ensureDir(shotsDir);
const logger = createLogger(outDir);

const report = {
  generatedAt: now(),
  baseUrl: config.baseUrl,
  durationMs: 0,
  summary: { total: 0, pass: 0, fail: 0, skip: 0 },
  config: { ...config, users: Object.fromEntries(Object.entries(config.users).map(([k,v]) => [k, { email: v.email, hasPassword: !!v.password }])) },
  results: [],
  events: [],
};

function pushEvent(type, text) {
  const evt = { at: now(), type, text: String(text).slice(0, 2000) };
  report.events.push(evt);
  fs.appendFileSync(path.join(outDir, 'events.log'), JSON.stringify(evt) + '\n');
}

async function runScenario(browser, scenario, storageState, authAvailable) {
  const ctxOpts = { viewport: { width: 1366, height: 900 }, ignoreHTTPSErrors: false, serviceWorkers: 'block' };
  if (storageState) ctxOpts.storageState = storageState;
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  page.setDefaultTimeout(config.timeout);
  page.on('console', msg => pushEvent(`console:${msg.type()}`, msg.text()));
  page.on('pageerror', err => pushEvent('pageerror', err.stack || err.message));
  page.on('requestfailed', req => pushEvent('requestfailed', `${req.method()} ${req.url()} :: ${req.failure()?.errorText || ''}`));
  page.on('response', resp => { if (resp.status() >= 400) pushEvent('http>=400', `${resp.status()} ${resp.url()}`); });

  for (const test of scenario.tests) {
    const id = `${scenario.id}:${test.id}`;
    if (config.only.length && !config.only.some(x => id.includes(x) || scenario.id.includes(x) || test.id.includes(x))) {
      report.results.push({ id, scenario: scenario.name, status: 'skip', category: 'filtered', expected: test.expected, observed: 'filtrado por TEST_ONLY', fixHint: '', screenshot: null });
      report.summary.skip++; report.summary.total++; continue;
    }
    if (config.skip.length && config.skip.some(x => id.includes(x) || scenario.id.includes(x) || test.id.includes(x))) {
      report.results.push({ id, scenario: scenario.name, status: 'skip', category: 'filtered', expected: test.expected, observed: 'filtrado por TEST_SKIP', fixHint: '', screenshot: null });
      report.summary.skip++; report.summary.total++; continue;
    }
    const needsAuth = test.requiresAuth ?? scenario.requiresAuth ?? false;
    if (needsAuth && !authAvailable) {
      report.results.push({ id, scenario: scenario.name, status: 'skip', category: 'infra-auth', expected: test.expected, observed: 'pré-login indisponível/rate limit; cenário autenticado pulado para evitar cascata', fixHint: 'Aguardar rate limit, validar credenciais e rerodar; usar storageState cache.', screenshot: null });
      report.summary.skip++; report.summary.total++; continue;
    }

    const started = Date.now();
    const entry = { id, scenario: scenario.name, status: 'running', category: null, expected: test.expected, observed: null, error: null, fixHint: test.fixHint || '', screenshot: null, durationMs: 0, diagnostics: null };
    logger.log(`START ${id}`);
    try {
      const observed = await test.run({ page, context: ctx, browser, config, logger, pushEvent });
      entry.status = 'pass';
      entry.category = 'pass';
      entry.observed = observed ?? 'ok';
      report.summary.pass++;
    } catch (e) {
      entry.status = 'fail';
      entry.error = e?.stack || String(e);
      entry.observed = e?.observed ?? entry.observed;
      entry.fixHint = e?.fixHint || entry.fixHint;
      entry.diagnostics = await collectDiagnostics(page).catch(() => null);
      entry.category = classifyFailure(entry);
      report.summary.fail++;
      logger.log(`FAIL ${id}`, { error: e?.message, observed: e?.observed });
    } finally {
      entry.durationMs = Date.now() - started;
      entry.screenshot = await safeScreenshot(page, shotsDir, `${entry.status}-${id}`);
      report.summary.total++;
      report.results.push(entry);
      logger.log(`END ${id} ${entry.status} ${entry.durationMs}ms`);
    }
  }

  await ctx.close().catch(() => {});
}

async function main() {
  const start = Date.now();
  logger.log('System Test Agent start', { baseUrl: config.baseUrl, headless: config.headless, scenarios: allScenarios.map(s => s.id) });
  const chromium = await loadChromium();
  const browser = await chromium.launch({ headless: config.headless, slowMo: config.slowMo });
  let storageState = undefined;
  let authAvailable = false;
  const authCachePath = path.resolve(config.outputDir, '.auth-state.json');
  try {
    const hasCreds = config.users?.superadmin?.email && config.users?.superadmin?.password;
    if (hasCreds) {
      // Reuse cached storageState if fresh (default 30 min)
      try {
        if (fs.existsSync(authCachePath)) {
          const cached = JSON.parse(fs.readFileSync(authCachePath, 'utf8'));
          const ageMs = Date.now() - Date.parse(cached.savedAt || 0);
          const maxAge = Number(process.env.TEST_AUTH_CACHE_TTL_MS || 30 * 60 * 1000);
          if (cached.storageState && ageMs >= 0 && ageMs < maxAge && cached.baseUrl === config.baseUrl) {
            storageState = cached.storageState;
            authAvailable = true;
            logger.log('AUTH cache reused', { ageMs, authCachePath });
          }
        }
      } catch (e) { logger.log('AUTH cache read failed', { message: e?.message }); }

      if (!authAvailable) {
        const preCtx = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: 'block' });
        const prePage = await preCtx.newPage();
        try {
          logger.log('PRELOGIN start');
          let r = await loginAs(prePage, config, 'superadmin');
          if (!(r?.session || !String(r?.url||'').includes('/login'))) {
            logger.log('PRELOGIN retry', r);
            await prePage.waitForTimeout(8000);
            r = await loginAs(prePage, config, 'superadmin');
          }
          if (r?.session || !String(r?.url||'').includes('/login')) {
            storageState = await preCtx.storageState();
            authAvailable = true;
            try {
              ensureDir(path.dirname(authCachePath));
              fs.writeFileSync(authCachePath, JSON.stringify({ savedAt: new Date().toISOString(), baseUrl: config.baseUrl, storageState }, null, 2));
              logger.log('AUTH cache saved', { authCachePath });
            } catch (e) { logger.log('AUTH cache save failed', { message: e?.message }); }
            logger.log('PRELOGIN ok', { url: r.url });
          } else {
            logger.log('PRELOGIN failed', r);
          }
        } catch (e) {
          logger.log('PRELOGIN error', { message: e?.message });
        } finally {
          await preCtx.close().catch(() => {});
        }
      }
    } else {
      logger.log('PRELOGIN skipped: credentials missing');
    }
    report.auth = { available: authAvailable, cachePath: authCachePath };

    for (const scenario of allScenarios) {
      logger.log(`SCENARIO ${scenario.id}`);
      await runScenario(browser, scenario, storageState, authAvailable);
    }
  } finally {
    report.durationMs = Date.now() - start;
    await browser.close().catch(() => {});
    writeReports(outDir, report);
    logger.log('DONE', report.summary);
    console.log(`\nReport: ${path.join(outDir, 'report.md')}`);
  }
  process.exit(report.summary.fail > 0 ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(2); });
