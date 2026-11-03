'use strict';

/*
 * B6 (bug.md #114 / #115): o login NÃO pode reportar "E-mail ou senha
 * incorretos." quando a falha é de REDE. O projeto Supabase pode estar
 * pausado/fora do ar (DNS NXDOMAIN) e isso não é erro de credencial — a
 * mensagem errada fazia o usuário tentar de novo achando que a senha estava
 * trocada e escondia o outage.
 *
 * Exercita o js/auth.js REAL dentro de um jsdom, com o client Supabase
 * mockado, cobrindo: rede caída (status 0), fetch que lança (TypeError) e
 * credencial realmente inválida (400) — o contrato desta última não muda.
 *
 * Rodar: npm test
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { webcrypto } = require('node:crypto');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const AUTH_SRC = fs.readFileSync(path.join(ROOT, 'js', 'auth.js'), 'utf8');

const CREDENTIAL_MSG = 'E-mail ou senha incorretos.';
const UNAVAILABLE_RE = /temporariamente indisponível|não foi possível conectar/i;

/**
 * Sobe o auth.js real com um supabase mockado.
 * `signInResult` é o que `auth.signInWithPassword` devolve (ou lança, se
 * `signInThrows` for um Error).
 */
function boot({ signInResult, signInThrows } = {}) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', {
    url: 'https://localhost/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
  });
  const w = dom.window;

  // jsdom não expõe crypto.subtle; o seed de users usa PBKDF2.
  w.crypto.subtle = webcrypto.subtle;

  const mockClient = {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      signInWithPassword: async () => {
        if (signInThrows) throw signInThrows;
        return signInResult;
      },
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => ({}),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: null }) },
    },
  };

  w.supabase = { createClient: () => mockClient };
  w.SUPABASE_CONFIG = {
    url: 'https://zqydyyticvtmirjzskly.supabase.co',
    anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test',
  };

  w.eval(AUTH_SRC + '\n;window.__AUTH__ = AUTH;');
  w.AUTH = w.__AUTH__;
  return w;
}

/* ─── Falha de REDE: é o caso do outage (projeto Supabase pausado) ─── */

test('rede caída (status 0) → NÃO diz "senha incorreta"; avisa indisponibilidade', async () => {
  const w = boot({
    signInResult: {
      data: {},
      error: { status: 0, message: 'TypeError: Failed to fetch' },
    },
  });
  await w.AUTH.init();

  const r = await w.AUTH.login('fulano@exemplo.com', 'senha-errada');
  assert.equal(r.ok, false);
  assert.notEqual(r.msg, CREDENTIAL_MSG, 'falha de rede jamais pode parecer credencial inválida');
  assert.match(r.msg, UNAVAILABLE_RE);
});

test('DNS do projeto fora do ar (ERR_NAME_NOT_RESOLVED) → indisponível, não credencial', async () => {
  const w = boot({
    signInResult: {
      data: {},
      error: { status: 0, message: 'TypeError: Failed to fetch' },
    },
  });
  await w.AUTH.init();

  const r = await w.AUTH.login('outra@exemplo.com', 'qualquer');
  assert.equal(r.ok, false);
  assert.notEqual(r.msg, CREDENTIAL_MSG);
  assert.match(r.msg, UNAVAILABLE_RE);
});

test('fetch que LANÇA TypeError → mensagem de conexão, não genérica de credencial', async () => {
  const w = boot({ signInThrows: new TypeError('Failed to fetch') });
  await w.AUTH.init();

  const r = await w.AUTH.login('lanca@exemplo.com', 'senha');
  assert.equal(r.ok, false);
  assert.notEqual(r.msg, CREDENTIAL_MSG);
  assert.match(r.msg, /conectar|conexão/i);
});

test('usuário staff do seed + rede caída → indisponibilidade (seed aguardado)', async () => {
  const w = boot({
    signInResult: {
      data: {},
      error: { status: 0, message: 'TypeError: Failed to fetch' },
    },
  });
  await w.AUTH.init();

  // superadmin@adaspro.com.br só existe se _seedDefaultUsersLocal() for
  // AGUARDADO (await) — sem await o seed era fire-and-forget e o branch de
  // staff nunca era atingido no primeiro acesso de um navegador limpo.
  const r = await w.AUTH.login('superadmin@adaspro.com.br', 'senha-errada');
  assert.equal(r.ok, false);
  assert.notEqual(r.msg, CREDENTIAL_MSG);
  assert.match(r.msg, UNAVAILABLE_RE);
});

/* ─── Credencial inválida de verdade: o contrato NÃO muda ─── */

test('400 Invalid login credentials → mantém "E-mail ou senha incorretos."', async () => {
  const w = boot({
    signInResult: {
      data: {},
      error: { status: 400, message: 'Invalid login credentials' },
    },
  });
  await w.AUTH.init();

  const r = await w.AUTH.login('fulano@exemplo.com', 'senha-errada');
  assert.equal(r.ok, false);
  assert.equal(r.msg, CREDENTIAL_MSG);
});

test('401 de credencial → mantém "E-mail ou senha incorretos."', async () => {
  const w = boot({
    signInResult: {
      data: {},
      error: { status: 401, message: 'Invalid login credentials' },
    },
  });
  await w.AUTH.init();

  const r = await w.AUTH.login('outra@exemplo.com', 'senha-errada');
  assert.equal(r.ok, false);
  assert.equal(r.msg, CREDENTIAL_MSG);
});
