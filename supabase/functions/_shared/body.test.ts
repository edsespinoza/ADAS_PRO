// Testes do leitor de corpo com teto REAL aplicado sobre o stream (M11).
// Rode: npx deno test --allow-all supabase/functions/_shared/body.test.ts
//
// O ponto é que o limite vale no STREAM: `req.text()`/`req.json()` consomem o
// corpo INTEIRO em memória antes de validar (burlável via chunked e DoS de
// memória). Aqui lemos incrementalmente e cancelamos o reader no teto.

import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { contentTooLarge, readJsonBodyStrict } from './body.ts';

function streamRequest(
  make: () => ReadableStream<Uint8Array>,
  headers: Record<string, string> = {},
) {
  return new Request('http://test.local/', {
    method: 'POST',
    headers,
    body: make(),
    duplex: 'half',
  } as RequestInit);
}

Deno.test('M11: teto aplicado no STREAM — leitura incremental, nunca o corpo inteiro', async () => {
  // Stream pull-based: cada pull entrega 1KB e o producer só fecha aos 10MB.
  // Um `req.text()` leria os 10MB antes de qualquer validação; aqui o reader
  // precisa ser cancelado logo depois de passar do teto (8KB).
  let pulled = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(c) {
      pulled += 1024;
      c.enqueue(new Uint8Array(1024));
      if (pulled >= 10 * 1024 * 1024) c.close();
    },
  });
  const req = streamRequest(() => stream);
  assertEquals(req.headers.get('content-length'), null, 'premissa: sem content-length');

  const r = await readJsonBodyStrict(req, 8 * 1024);
  assertEquals(r, { ok: false, reason: 'too_large' });
  assertEquals(pulled < 128 * 1024, true,
    `reader não foi cancelado: leu ${pulled} bytes (teto 8KB)`);
});

Deno.test('content-length acima do teto → too_large sem abrir o stream (atalho)', async () => {
  const req = new Request('http://test.local/', {
    method: 'POST',
    headers: { 'content-length': '999999' },
    body: '{}',
  });
  assertEquals(contentTooLarge(req, 8 * 1024), true);
  const r = await readJsonBodyStrict(req, 8 * 1024);
  assertEquals(r, { ok: false, reason: 'too_large' });
});

Deno.test('JSON inválido não-vazio → invalid_json (o chamador responde 400)', async () => {
  const req = new Request('http://test.local/', { method: 'POST', body: '{nao é json' });
  const r = await readJsonBodyStrict(req, 8 * 1024);
  assertEquals(r, { ok: false, reason: 'invalid_json' });
});

Deno.test('array e primitivos → invalid_json (só objeto é corpo válido)', async () => {
  for (const raw of ['[1,2]', '"texto"', '42', 'null', 'true']) {
    const req = new Request('http://test.local/', { method: 'POST', body: raw });
    const r = await readJsonBodyStrict(req, 8 * 1024);
    assertEquals(r, { ok: false, reason: 'invalid_json' }, raw);
  }
});

Deno.test('corpo vazio ou só espaços → ok com {} (não é erro do cliente)', async () => {
  for (const raw of ['', '   ', '\n']) {
    const req = new Request('http://test.local/', { method: 'POST', body: raw });
    const r = await readJsonBodyStrict(req, 8 * 1024);
    assertEquals(r, { ok: true, data: {} }, JSON.stringify(raw));
  }
});

Deno.test('bytes, não UTF-16: corpo de emojis acima do teto em BYTES → too_large', async () => {
  // 3000 emojis ≈ 12KB reais, mas `raw.length` (UTF-16) seria 3000 < 8192.
  const raw = '😀'.repeat(3000);
  const req = new Request('http://test.local/', { method: 'POST', body: raw });
  const r = await readJsonBodyStrict(req, 8 * 1024);
  assertEquals(r, { ok: false, reason: 'too_large' });
});

Deno.test('Request sintético sem .body cai no fallback text() (compat com fakes)', async () => {
  const fake = {
    headers: new Headers(),
    text: async () => JSON.stringify({ a: 1 }),
  } as unknown as Request;
  const r = await readJsonBodyStrict(fake, 1024);
  assertEquals(r, { ok: true, data: { a: 1 } });
});
