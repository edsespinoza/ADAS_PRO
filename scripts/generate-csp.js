#!/usr/bin/env node
/* Gera a Content-Security-Policy a partir dos arquivos HTML.

   Estratégia:
   - Cada bloco <script> inline é hasheado (sha256 do conteúdo EXATO — sem trim,
     o browser hasheia os bytes do elemento).
   - NÃO há hashes de atributos de evento: todos os handlers inline foram
     migrados para data-act + window.__acts + delegacao document-level (#46).
   - A extração de handlers permanece como GUARDA: se qualquer on*="..." inline
     reaparecer no HTML, o build FALHA (exitCode 1) para impedir a regressão.
   - Blocos <style> inline são hasheados para `style-src-elem`; atributos
     `style="..."` permanecem permitidos via `style-src-attr 'unsafe-inline'`
     (compatibilidade com páginas que ainda usam estilos inline). Navegadores
     modernos aplicam as diretivas mais específicas (-elem/-attr).

   IMPORTANTE: rodar sempre que qualquer HTML mudar. Executado pelo build
   (scripts/build-config.js → require('./generate-csp.js')). */
'use strict';
const fs   = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');

const HTML_FILES = [
  'index.html', 'login.html', 'reset-password.html', 'mfa-verify.html',
  'admin.html', 'membros.html', 'superadmin.html', 'email-config.html',
  'lgpd.html', 'certifications.html', 'api-docs.html', 'verificar.html',
];

/* Hosts externos permitidos em script-src (além de 'self' + hashes). */
const EXTRA_SCRIPT_SRC = ['https://www.googletagmanager.com'];
const STYLE_SRC_BASE = [`'self'`, 'https://fonts.googleapis.com'];

const BASE_DIRECTIVES = {
  'default-src': `'self'`,
  'font-src':    `'self' https://fonts.gstatic.com`,
  'img-src':     `'self' data: https://www.googletagmanager.com https://www.google-analytics.com`,
  'connect-src': `'self' https://zqydyyticvtmirjzskly.supabase.co wss://zqydyyticvtmirjzskly.supabase.co https://vitals.vercel-insights.com https://va.vercel-scripts.com https://api.pwnedpasswords.com https://www.googletagmanager.com https://www.google-analytics.com https://*.google-analytics.com https://*.analytics.google.com`,
  'object-src':  `'none'`,
  'base-uri':    `'self'`,
  'form-action': `'self'`,
  'frame-ancestors': `'none'`,
  'worker-src':  `'self'`,
  'manifest-src': `'self'`,
  'media-src':   `'self'`,
  'upgrade-insecure-requests': '',
};

const sha256 = (s) => 'sha256-' + crypto.createHash('sha256').update(s, 'utf8').digest('base64');

/* Extrai blocos <script> inline (sem src, sem JSON-LD) com conteúdo bruto. */
function extractInlineScripts(html) {
  const scripts = [];
  const re = /<script\b(?![^>]*\bsrc\s*=)(?![^>]*\btype\s*=\s*["']application\/ld\+json["'])([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    if (m[2].trim()) scripts.push(m[2]);
  }
  return scripts;
}

/* Extrai blocos <style> inline com conteúdo bruto. */
function extractInlineStyles(html) {
  const styles = [];
  const re = /<style\b([^>]*)>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    if (m[2].trim()) styles.push(m[2]);
  }
  return styles;
}

/* Extrai todos os valores de atributos de evento (onclick/onchange/...).
   Retorna valores BRUTOS (pré-normalização). */
const HANDLER_RE = /(?:^|\s)on[a-z]+\s*=\s*(['"])([\s\S]*?)\1/gi;

function extractHandlers(html) {
  const values = [];
  let m;
  while ((m = HANDLER_RE.exec(html)) !== null) {
    if (m[2].trim()) values.push(m[2]);
  }
  return values;
}

function uniqueSorted(arr) {
  return [...new Set(arr)].sort();
}

/* Computa a política completa a partir dos HTMLs (exportado p/ audit). */
function computeCsp() {
  const scriptHashes = [];
  const styleHashes = [];
  let scriptCount = 0;
  let styleCount = 0;
  let handlerCount = 0;

  for (const file of HTML_FILES) {
    const fp = path.join(ROOT, file);
    if (!fs.existsSync(fp)) { console.warn(`[generate-csp] Aviso: ${file} não encontrado.`); continue; }
    const html = fs.readFileSync(fp, 'utf8');

    const blocks = extractInlineScripts(html);
    scriptCount += blocks.length;
    blocks.forEach(b => scriptHashes.push(sha256(b)));

    const styleBlocks = extractInlineStyles(html);
    styleCount += styleBlocks.length;
    styleBlocks.forEach(b => styleHashes.push(sha256(b)));

    const handlers = extractHandlers(html);
    handlerCount += handlers.length;

    // Guarda de regressão: nenhum handler inline é permitido (#46).
    // Handlers interpolados (${...}) ou estáticos devem virar data-act.
    if (handlers.length > 0) {
      const bad = handlers.filter(v => v.includes('${'));
      console.error(`[generate-csp] ERRO: ${file} contém ${handlers.length} handler(s) inline (${bad.length} interpolado(s)) — CSP não cobre. Converta para data-act.`);
      process.exitCode = 1;
    }
  }

  const uScripts = uniqueSorted(scriptHashes);
  const uStyles  = uniqueSorted(styleHashes);

  const scriptSrc = [
    `'self'`,
    ...EXTRA_SCRIPT_SRC,
    ...uScripts.map(h => `'${h}'`),
  ].join(' ');

  // Fallback para navegadores sem style-src-elem/attr (mantém compatibilidade).
  const styleSrc = [...STYLE_SRC_BASE, `'unsafe-inline'`].join(' ');
  // Navegadores modernos: bloqueia <style> injetados (hashes exatos) e permite
  // style="..." existentes enquanto a migração completa não ocorre.
  const styleSrcElem = [...STYLE_SRC_BASE, ...uStyles.map(h => `'${h}'`)].join(' ');
  const styleSrcAttr = `'unsafe-inline'`;

  const dirs = [];
  for (const [k, v] of Object.entries(BASE_DIRECTIVES)) {
    dirs.push(v ? `${k} ${v}` : k);
  }
  const csp = [
    dirs[0],
    `script-src ${scriptSrc}`,
    `style-src ${styleSrc}`,
    `style-src-elem ${styleSrcElem}`,
    `style-src-attr ${styleSrcAttr}`,
    ...dirs.slice(1),
  ].join('; ');

  console.log(`[generate-csp] Inline scripts: ${scriptCount} (${uScripts.length} hashes) | Inline styles: ${styleCount} (${uStyles.length} hashes) | Handlers inline: ${handlerCount} (devem ser 0)`);
  return csp;
}

function main() {
  const csp = computeCsp();
  const vercelPath = path.join(ROOT, 'vercel.json');
  const vercel = JSON.parse(fs.readFileSync(vercelPath, 'utf8'));
  let touched = 0;
  for (const headerSet of (vercel.headers || [])) {
    for (const h of (headerSet.headers || [])) {
      if (h.key === 'Content-Security-Policy') { h.value = csp; touched++; }
    }
  }
  fs.writeFileSync(vercelPath, JSON.stringify(vercel, null, 2) + '\n', 'utf8');
  console.log(`[generate-csp] CSP atualizada em vercel.json (${csp.length} chars, ${touched} bloco(s))`);

  const nginxPath = path.join(ROOT, 'nginx.conf');
  if (fs.existsSync(nginxPath)) {
    let nginx = fs.readFileSync(nginxPath, 'utf8');
    const escaped = csp.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const re = /set \$csp\s+"[^"]*";/;
    if (re.test(nginx)) {
      nginx = nginx.replace(re, `set $csp "${escaped}";`);
      fs.writeFileSync(nginxPath, nginx, 'utf8');
      console.log('[generate-csp] CSP atualizada em nginx.conf');
    } else {
      console.warn('[generate-csp] Aviso: não foi possível localizar diretiva $csp em nginx.conf.');
    }
  }
}

if (require.main === module) main();
module.exports = { computeCsp, main };
