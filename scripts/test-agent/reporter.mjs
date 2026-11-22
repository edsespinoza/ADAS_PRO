import fs from 'node:fs';
import path from 'node:path';

export function writeReports(outDir, report) {
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

  const rows = report.results.map(r => {
    const obs = r.observed ?? r.error ?? '';
    return `| ${r.id} | ${r.scenario} | ${r.status.toUpperCase()} | ${esc(r.category||'')} | ${esc(r.expected)} | ${esc(String(obs)).slice(0,180)} | ${esc(r.fixHint||'').slice(0,120)} | ${r.screenshot ? path.basename(r.screenshot) : ''} |`;
  }).join('\n');

  const failures = report.results.filter(r => r.status === 'fail');
  const byCategory = report.results.reduce((acc, r) => { const k=r.category||'uncategorized'; acc[k]=(acc[k]||0)+1; return acc; }, {});
  const md = `# System Test Agent Report

- Generated: ${report.generatedAt}
- Base URL: ${report.baseUrl}
- Duration: ${report.durationMs}ms
- Total: ${report.summary.total} | Pass: ${report.summary.pass} | Fail: ${report.summary.fail} | Skip: ${report.summary.skip}
- Auth available: ${report.auth?.available ?? 'n/a'}
- Categories: ${Object.entries(byCategory).map(([k,v])=>`${k}=${v}`).join(', ')}

## Failures (prioridade)
${failures.length ? failures.map(f => `- **${f.id}** (${f.scenario}): ${f.error || f.observed}\n  - Esperado: ${f.expected}\n  - Onde corrigir: ${f.fixHint || 'analisar screenshot/console'}\n  - Screenshot: ${f.screenshot ? path.basename(f.screenshot) : 'n/a'}`).join('\n') : '- Nenhuma falha.'}

## Results
| ID | Scenario | Status | Category | Expected | Observed | Fix hint | Screenshot |
|---|---|---:|---|---|---|---|---|
${rows}

## Console / Page / Network events (até 300)
${report.events.slice(0,300).map(e => `- [${e.at}] [${e.type}] ${e.text}`).join('\n')}
`;
  fs.writeFileSync(path.join(outDir, 'report.md'), md);

  const html = `<!doctype html><meta charset="utf-8"><title>System Test Agent Report</title>
<style>body{font-family:system-ui,Arial;margin:24px;background:#111;color:#eee} table{width:100%;border-collapse:collapse} td,th{border:1px solid #333;padding:6px;font-size:13px;vertical-align:top} .PASS{color:#4ade80}.FAIL{color:#f87171}.SKIP{color:#fbbf24} a{color:#7dd3fc}</style>
<h1>System Test Agent Report</h1>
<p>Generated: ${report.generatedAt}<br>Base URL: ${esc(report.baseUrl)}<br>Total: ${report.summary.total} Pass: ${report.summary.pass} Fail: ${report.summary.fail} Skip: ${report.summary.skip}</p>
<table><thead><tr><th>ID</th><th>Scenario</th><th>Status</th><th>Category</th><th>Expected</th><th>Observed</th><th>Fix hint</th><th>Screenshot</th></tr></thead><tbody>
${report.results.map(r => `<tr><td>${esc(r.id)}</td><td>${esc(r.scenario)}</td><td class="${r.status}">${r.status}</td><td>${esc(r.category||'')}</td><td>${esc(r.expected)}</td><td><pre style="white-space:pre-wrap;margin:0">${esc(String(r.observed ?? r.error ?? '')).slice(0,500)}</pre></td><td>${esc(r.fixHint||'')}</td><td>${r.screenshot ? `<a href="screenshots/${path.basename(r.screenshot)}">${path.basename(r.screenshot)}</a>`:''}</td></tr>`).join('')}
</tbody></table>`;
  fs.writeFileSync(path.join(outDir, 'report.html'), html);

  // Learning artifact: summarize patterns for future runs
  const learning = {
    generatedAt: report.generatedAt,
    baseUrl: report.baseUrl,
    summary: report.summary,
    auth: report.auth || null,
    categories: byCategory,
    failures: report.results.filter(r => r.status === 'fail').map(r => ({
      id: r.id, category: r.category, expected: r.expected, observed: r.observed, fixHint: r.fixHint
    })),
  };
  fs.writeFileSync(path.join(outDir, 'learnings.json'), JSON.stringify(learning, null, 2));
}

function esc(s='') { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
