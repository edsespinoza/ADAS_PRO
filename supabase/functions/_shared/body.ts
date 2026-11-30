// ADAS PRO — leitura de corpo JSON com teto REAL aplicado sobre o stream.
//
// Por que não `req.text()`/`req.json()`: o content-length é forjável (chunked)
// e esses métodos consomem o corpo INTEIRO em memória antes de qualquer
// checagem — um POST sem header de tamanho alocaria dezenas de MB antes do
// 413. Aqui o corpo é lido incrementalmente e cortado (reader.cancel()) assim
// que ultrapassa o teto, medindo BYTES (`byteLength`), não unidades UTF-16.
//
// Estados:
//   ok + data            → JSON válido (objeto) ou corpo vazio
//   too_large            → excedeu o teto (o chamador responde 413)
//   invalid_json         → corpo não vazio mas não é JSON-objeto válido
//                          (o chamador responde 400 — erro do cliente)

export type BodyReadResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; reason: 'too_large' }
  | { ok: false; reason: 'invalid_json' };

/** Atalho barato pelo header (o teto real é aplicado sobre o stream). */
export function contentTooLarge(req: Request, maxBytes: number): boolean {
  const raw = req.headers.get('content-length');
  if (!raw) return false;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > maxBytes;
}

export async function readJsonBodyStrict(
  req: Request,
  maxBytes: number,
): Promise<BodyReadResult> {
  if (contentTooLarge(req, maxBytes)) return { ok: false, reason: 'too_large' };
  if (!req.body) {
    // Sem stream: Request sintético (fakes de teste) ou Request real sem
    // corpo — `text()` num Request real só existe quando não há conteúdo.
    // Mesmo teto vale aqui (um fake pode mandar text gigante sem header).
    let raw: string;
    try {
      raw = await req.text();
    } catch {
      return { ok: false, reason: 'invalid_json' };
    }
    if (byteLen(raw) > maxBytes) return { ok: false, reason: 'too_large' };
    return parseBodyText(raw);
  }

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, reason: 'too_large' };
      }
      chunks.push(value);
    }
  } catch {
    // Stream interrompido/corrompido — não dá para tratar como corpo válido.
    return { ok: false, reason: 'invalid_json' };
  }

  const raw = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    raw.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return parseBodyText(new TextDecoder().decode(raw));
}

function byteLen(s: string): number {
  return new TextEncoder().encode(s).byteLength;
}

/** Corpo já lido (e respeitado o teto) → estado final. */
function parseBodyText(text: string): BodyReadResult {
  // Corpo vazio (ou só espaços) não é erro: o chamador decide o que fazer
  // com `{}` (ex.: approve-user responde "Ação inválida." com 400).
  if (!text.trim()) return { ok: true, data: {} };

  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ok: true, data: parsed as Record<string, unknown> };
    }
  } catch { /* cai abaixo */ }

  return { ok: false, reason: 'invalid_json' };
}
