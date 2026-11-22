#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { config } from './config.mjs';
import { now, ensureDir, createLogger, safeScreenshot, collectDiagnostics } from './utils.mjs';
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

async function runScenario(browser, scenario, storageState) {
  const ctxOpts = { viewport: { width: 1366, height: 900 }, ignoreHTTPSErrors: false };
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
      report.results.push({ id, scenario: scenario.name, status: 'skip', expected: test.expected, observed: 'filtrado por TEST_ONLY', fixHint: '', screenshot: null });
      report.summary.skip++; report.summary.total++; continue;
    }
    if (config.skip.length && config.skip.some(x => id.includes(x) || scenario.id.includes(x) || test.id.includes(x))) {
      report.results.push({ id, scenario: scenario.name, status: 'skip', expected: test.expected, observed: 'filtrado por TEST_SKIP', fixHint: '', screenshot: null });
      report.summary.skip++; report.summary.total++; continue;
    }

    const started = Date.now();
    const entry = { id, scenario: scenario.name, status: 'running', expected: test.expected, observed: null, error: null, fixHint: test.fixHint || '', screenshot: null, durationMs: 0, diagnostics: null };
    logger.log(`START ${id}`);
    try {
      const observed = await test.run({ page, context: ctx, browser, config, logger, pushEvent });
      entry.status = 'pass';
      entry.observed = observed ?? 'ok';
      report.summary.pass++;
    } catch (e) {
      entry.status = 'fail';
      entry.error = e?.stack || String(e);
      entry.observed = e?.observed ?? entry.observed;
      entry.fixHint = e?.fixHint || entry.fixHint;
      entry.diagnostics = await collectDiagnostics(page).catch(() => null);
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
  try {
    // Pre-login once to avoid rate limiting across scenarios
    const hasCreds = config.users?.superadmin?.email && config.users?.superadmin?.password;
    if (hasCreds) {
      const preCtx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
      const prePage = await preCtx.newPage();
      try {
        logger.log('PRELOGIN start');
        const r = await loginAs(prePage, config, 'superadmin');
        if (r?.session || !String(r?.url||'').includes('/login')) {
          storageState = await preCtx.storageState();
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

    for (const scenario of allScenarios) {
      logger.log(`SCENARIO ${scenario.id}`);
      await runScenario(browser, scenario, storageState);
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
