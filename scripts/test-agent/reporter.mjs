import fs from 'node:fs';
import path from 'node:path';

const HISTORY_FILE = 'learnings-history.json';
const MAX_RECENT_PER_TEST = 20;
const MAX_RUNS = 50;

function loadHistory(rootDir) {
  const file = path.join(rootDir, HISTORY_FILE);
  try {
    if (fs.existsSync(file)) {
      const h = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (h && h.version === 1 && h.tests) return { file, history: h };
    }
  } catch {}
  return { file, history: { version: 1, updatedAt: null, runs: [], tests: {} } };
}

function saveHistory(file, history) {
  history.updatedAt = new Date().toISOString();
  fs.writeFileSync(file, JSON.stringify(history, null, 2));
}

function updateHistory(history, report) {
  const ts = report.generatedAt || new Date().toISOString();
  const runSummary = {
    ts,
    baseUrl: report.baseUrl,
    summary: report.summary,
    authAvailable: report.auth?.available ?? null,
    categories: report.results.reduce((acc, r) => { const k=r.category||'uncategorized'; acc[k]=(acc[k]||0)+1; return acc; }, {}),
  };
  history.runs.push(runSummary);
  if (history.runs.length > MAX_RUNS) history.runs = history.runs.slice(-MAX_RUNS);

  for (const r of report.results) {
    const t = history.tests[r.id] || { id: r.id, scenario: r.scenario, runs: 0, pass: 0, fail: 0, skip: 0, recent: [], categories: {} };
    t.scenario = r.scenario;
    t.runs += 1;
    if (r.status === 'pass') t.pass += 1;
    else if (r.status === 'fail') t.fail += 1;
    else t.skip += 1;
    t.lastStatus = r.status;
    t.lastCategory = r.category || null;
    t.lastSeen = ts;
    t.categories[r.category || 'uncategorized'] = (t.categories[r.category || 'uncategorized'] || 0) + 1;
    t.recent.push({ ts, status: r.status, category: r.category || null });
    if (t.recent.length > MAX_RECENT_PER_TEST) t.recent = t.recent.slice(-MAX_RECENT_PER_TEST);
    history.tests[r.id] = t;
  }
  return history;
}

function computeStability(t) {
  const recent = (t?.recent || []).filter(r => r.status === 'pass' || r.status === 'fail');
  const statuses = recent.map(r => r.status);
  const hasPass = statuses.includes('pass');
  const hasFail = statuses.includes('fail');
  const last = t?.lastStatus;
  const lastCat = t?.lastCategory || '';
  const infra = /^infra-/.test(lastCat) || lastCat === 'infra-auth' || lastCat === 'infra-network';
  if (last === 'skip') return { label: 'skipped', flaky: false, infra };
  if (hasPass && hasFail) return { label: 'flaky', flaky: true, infra };
  if (last === 'fail' && infra) return { label: 'infra-fail', flaky: false, infra: true };
  if (last === 'fail') return { label: 'stable-fail', flaky: false, infra: false };
  if (last === 'pass') return { label: 'stable-pass', flaky: false, infra: false };
  return { label: 'unknown', flaky: false, infra };
}

function suggestFix(r, stability, history) {
  const cat = r.category || 'uncategorized';
  const prev = history.tests[r.id];
  const prevNote = prev ? ` (histórico: ${prev.pass} pass / ${prev.fail} fail / ${prev.skip} skip)` : '';
  if (r.status === 'skip' && cat === 'infra-auth') {
    return { priority: 'P2', action: 'Reexecutar após cooldown de auth/rate-limit; confirmar storageState cache e credenciais.', kind: 'infra' };
  }
  if (cat === 'infra-network') {
    return { priority: 'P2', action: `Falha de rede/timeout. Verificar disponibilidade, seletores de espera e aumentar timeout se necessário.${prevNote}`, kind: 'infra' };
  }
  if (cat === 'infra-auth') {
    return { priority: 'P1', action: `Falha de autenticação/rate-limit. Validar credenciais, cooldown, e fluxo de login.${prevNote}`, kind: 'infra' };
  }
  if (cat === 'selector-or-ui') {
    return { priority: 'P1', action: `Atualizar seletor/fluxo UI no teste ou corrigir markup. ${r.fixHint || ''}${prevNote}`.trim(), kind: 'test-or-ui' };
  }
  if (cat === 'layout') {
    return { priority: 'P1', action: `Corrigir layout responsivo/CSS. ${r.fixHint || ''}${prevNote}`.trim(), kind: 'product' };
  }
  if (cat === 'product-or-assertion') {
    const flakyNote = stability.flaky ? ' [FLAKY: alterna pass/fail - investigar race/estado]' : '';
    return { priority: stability.flaky ? 'P2' : 'P0', action: `${r.fixHint || 'Investigar comportamento do produto.'}${flakyNote}${prevNote}`, kind: 'product' };
  }
  return { priority: 'P2', action: `${r.fixHint || 'Investigar falha.'}${prevNote}`, kind: 'unknown' };
}

export function writeReports(outDir, report) {
  const rootDir = path.dirname(outDir);
  const { file: historyFile, history } = loadHistory(rootDir);
  updateHistory(history, report);

  // annotate results with stability/suggestions
  for (const r of report.results) {
    const st = computeStability(history.tests[r.id]);
    r.stability = st.label;
    r.flaky = st.flaky;
    if (r.status === 'fail' || (r.status === 'skip' && r.category === 'infra-auth')) {
      r.suggestion = suggestFix(r, st, history);
    } else {
      r.suggestion = null;
    }
  }
  saveHistory(historyFile, history);

  // persist per-run learnings
  const byCategory = report.results.reduce((acc, r) => { const k=r.category||'uncategorized'; acc[k]=(acc[k]||0)+1; return acc; }, {});
  const failures = report.results.filter(r => r.status === 'fail');
  const suggestions = report.results.filter(r => r.suggestion).map(r => ({ id: r.id, status: r.status, stability: r.stability, ...r.suggestion }));
  suggestions.sort((a,b) => a.priority.localeCompare(b.priority));

  const learning = {
    generatedAt: report.generatedAt,
    baseUrl: report.baseUrl,
    summary: report.summary,
    auth: report.auth || null,
    categories: byCategory,
    failures: failures.map(r => ({ id: r.id, category: r.category, stability: r.stability, flaky: r.flaky, expected: r.expected, observed: r.observed, fixHint: r.fixHint, suggestion: r.suggestion })),
    suggestions,
  };
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(outDir, 'learnings.json'), JSON.stringify(learning, null, 2));

  // human-readable report
  const rows = report.results.map(r => {
    const obs = r.observed ?? r.error ?? '';
    return `| ${r.id} | ${r.scenario} | ${r.status.toUpperCase()} | ${esc(r.category||'')} | ${esc(r.stability||'')} | ${esc(r.expected)} | ${esc(String(obs)).slice(0,160)} | ${esc(r.fixHint||'').slice(0,120)} | ${r.screenshot ? path.basename(r.screenshot) : ''} |`;
  }).join('\n');

  const md = `# System Test Agent Report

- Generated: ${report.generatedAt}
- Base URL: ${report.baseUrl}
- Duration: ${report.durationMs}ms
- Total: ${report.summary.total} | Pass: ${report.summary.pass} | Fail: ${report.summary.fail} | Skip: ${report.summary.skip}
- Auth available: ${report.auth?.available ?? 'n/a'}
- Categories: ${Object.entries(byCategory).map(([k,v])=>`${k}=${v}`).join(', ')}
- History file: ${path.basename(historyFile)} (${history.runs.length} runs tracked)

## Próximas correções sugeridas
${suggestions.length ? suggestions.map((s, i) => `${i+1}. **[${s.priority}] ${s.id}** (${s.status}, ${s.stability}) — ${s.action}`).join('\n') : '- Nenhuma correção sugerida. Todos os testes passaram ou foram filtrados.'}

## Failures (prioridade)
${failures.length ? failures.map(f => `- **${f.id}** (${f.scenario}, ${f.stability}${f.flaky ? ', flaky' : ''}): ${f.error ? String(f.error).split('\n')[0] : JSON.stringify(f.observed)}
  - Esperado: ${f.expected}
  - Onde corrigir: ${f.fixHint || 'analisar screenshot/console'}
  - Sugestão: ${f.suggestion?.action || 'n/a'}
  - Screenshot: ${f.screenshot ? path.basename(f.screenshot) : 'n/a'}`).join('\n') : '- Nenhuma falha.'}

## Results
| ID | Scenario | Status | Category | Stability | Expected | Observed | Fix hint | Screenshot |
|---|---|---:|---|---|---|---|---|---|
${rows}

## Console / Page / Network events (até 300)
${report.events.slice(0,300).map(e => `- [${e.at}] [${e.type}] ${e.text}`).join('\n')}
`;
  fs.writeFileSync(path.join(outDir, 'report.md'), md);

  const html = `<!doctype html><meta charset="utf-8"><title>System Test Agent Report</title>
<style>body{font-family:system-ui,Arial;margin:24px;background:#111;color:#eee} table{width:100%;border-collapse:collapse} td,th{border:1px solid #333;padding:6px;font-size:13px;vertical-align:top} .pass{color:#4ade80}.fail{color:#f87171}.skip{color:#fbbf24} a{color:#7dd3fc} .prio-P0{color:#f87171;font-weight:700}.prio-P1{color:#fb923c;font-weight:700}.prio-P2{color:#fbbf24}</style>
<h1>System Test Agent Report</h1>
<p>Generated: ${report.generatedAt}<br>Base URL: ${esc(report.baseUrl)}<br>Total: ${report.summary.total} Pass: ${report.summary.pass} Fail: ${report.summary.fail} Skip: ${report.summary.skip}<br>Auth: ${report.auth?.available ?? 'n/a'} | History: ${history.runs.length} runs</p>
<h2>Próximas correções sugeridas</h2>
<ol>${suggestions.map(s => `<li><span class="prio-${s.priority}">[${s.priority}]</span> <b>${esc(s.id)}</b> (${esc(s.status)}, ${esc(s.stability)}) — ${esc(s.action)}</li>`).join('') || '<li>Nenhuma.</li>'}</ol>
<table><thead><tr><th>ID</th><th>Scenario</th><th>Status</th><th>Category</th><th>Stability</th><th>Expected</th><th>Observed</th><th>Fix hint</th><th>Screenshot</th></tr></thead><tbody>
${report.results.map(r => `<tr><td>${esc(r.id)}</td><td>${esc(r.scenario)}</td><td class="${r.status}">${r.status}</td><td>${esc(r.category||'')}</td><td>${esc(r.stability||'')}</td><td>${esc(r.expected)}</td><td><pre style="white-space:pre-wrap;margin:0">${esc(String(r.observed ?? r.error ?? '')).slice(0,500)}</pre></td><td>${esc(r.fixHint||'')}</td><td>${r.screenshot ? `<a href="screenshots/${path.basename(r.screenshot)}">${path.basename(r.screenshot)}</a>`:''}</td></tr>`).join('')}
</tbody></table>`;
  fs.writeFileSync(path.join(outDir, 'report.html'), html);
}

function esc(s='') { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
