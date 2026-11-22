import fs from 'node:fs';
import path from 'node:path';

export const now = () => new Date().toISOString();
export const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

export function ensureDir(dir) { fs.mkdirSync(dir, { recursive: true }); }

export function createLogger(outDir) {
  const file = path.join(outDir, 'run.log');
  return {
    file,
    log(msg, data) {
      const line = `[${now()}] ${msg}${data !== undefined ? ` ${JSON.stringify(data)}` : ''}`;
      console.log(line);
      fs.appendFileSync(file, line + '\n');
    }
  };
}

export async function safeScreenshot(page, outDir, name) {
  try {
    ensureDir(outDir);
    const file = path.join(outDir, `${slug(name)}.png`);
    await page.screenshot({ path: file, fullPage: true });
    return file;
  } catch (e) {
    return null;
  }
}

export async function collectDiagnostics(page) {
  const diag = { url: page.url(), title: '', viewport: null };
  try { diag.title = await page.title(); } catch {}
  try { diag.viewport = page.viewportSize(); } catch {}
  try {
    diag.visibleErrors = await page.evaluate(() => {
      const els = [...document.querySelectorAll('[role="alert"], .error, .toast-error, .alert-danger, .modal-error')];
      return els.map(e => (e.innerText || '').trim()).filter(Boolean).slice(0, 20);
    });
  } catch {}
  return diag;
}

export function assertCond(cond, message, observed, fixHint) {
  if (!cond) {
    const err = new Error(message);
    err.observed = observed;
    err.fixHint = fixHint;
    throw err;
  }
}

export function classifyFailure(entry = {}) {
  const text = `${entry.error || ''} ${JSON.stringify(entry.observed || '')}`.toLowerCase();
  if (/login falhou|rate limit|too many requests|muitas tentativas|429/.test(text)) return 'infra-auth';
  if (/timeout|net::|navigation|target closed|browser has been closed|econn|enotfound/.test(text)) return 'infra-network';
  if (/seletor|selector|não encontrado|not visible|not found|strict mode violation/.test(text)) return 'selector-or-ui';
  if (/overflow|layout|responsiv/.test(text)) return 'layout';
  return 'product-or-assertion';
}

export async function waitForAny(page, selectors, timeout = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    for (const sel of selectors) {
      try {
        const loc = page.locator(sel).first();
        if (await loc.isVisible().catch(() => false)) return sel;
      } catch {}
    }
    await page.waitForTimeout(250);
  }
  return null;
}
