/* reset-password.html — page controller */

function setState(id) {
  ['stateLoading','stateInvalid','stateForm','stateSuccess'].forEach(s => {
    const el = document.getElementById(s);
    if (el) el.style.display = s === id ? 'block' : 'none';
  });
}

function showAlert(type, msg) {
  document.getElementById('alertError').classList.remove('show');
  document.getElementById('alertSuccess').classList.remove('show');
  const el = document.getElementById(type === 'error' ? 'alertError' : 'alertSuccess');
  el.textContent = msg; el.classList.add('show');
}

function toggleEye(inputId, btnId) {
  const input = document.getElementById(inputId);
  const btn   = document.getElementById(btnId);
  const show  = input.type === 'password';
  input.type  = show ? 'text' : 'password';
  btn.textContent = show ? '🙈' : '👁';
}

const STRENGTH_LABELS = ['Muito fraca','Fraca','Razoável','Boa','Forte','Excelente'];
const STRENGTH_COLORS = ['#ef4444','#f97316','#f59e0b','#84cc16','#22c55e','#10b981'];

function checkStrength(val) {
  let score = 0;
  if (val.length >= 8)              score++;
  if (val.length >= 12)             score++;
  if (/[A-Z]/.test(val))            score++;
  if (/[0-9]/.test(val))            score++;
  if (/[^A-Za-z0-9]/.test(val))     score++;
  const pct   = Math.round((score / 5) * 100);
  const color = STRENGTH_COLORS[score] || STRENGTH_COLORS[0];
  document.getElementById('strengthFill').style.width      = pct + '%';
  document.getElementById('strengthFill').style.background = color;
  document.getElementById('strengthLabel').textContent     = val ? STRENGTH_LABELS[score] || 'Excelente' : 'Digite a nova senha';
  document.getElementById('strengthLabel').style.color     = val ? color : 'rgba(255,255,255,.3)';
}

async function doUpdatePassword(e) {
  e.preventDefault();
  const newPass = document.getElementById('newPassword').value;
  const confirm = document.getElementById('confirmPassword').value;
  if (newPass !== confirm) { showAlert('error', 'As senhas não coincidem.'); return; }
  if (newPass.length < 8)  { showAlert('error', 'A senha deve ter no mínimo 8 caracteres.'); return; }
  if (!/[A-Za-z]/.test(newPass)) { showAlert('error', 'A senha deve conter ao menos uma letra.'); return; }
  if (!/[0-9]/.test(newPass)) { showAlert('error', 'A senha deve conter ao menos um número.'); return; }

  const btn = document.getElementById('btnUpdate');
  btn.textContent = 'Salvando...'; btn.disabled = true;

  try {
    const result = await AUTH.updatePassword(newPass);
    if (!result.ok) { showAlert('error', result.msg || 'Não foi possível atualizar a senha.'); return; }
    setState('stateSuccess');
  } catch(err) {
    console.error('[reset-password] update failed:', err);
    showAlert('error', 'Erro inesperado. Tente novamente.');
  } finally {
    btn.disabled = false; btn.textContent = 'Salvar nova senha →';
  }
}

// ── Event listeners ──────────────────────────────────────────────────
document.getElementById('formResetPassword').addEventListener('submit', doUpdatePassword);
document.getElementById('eye1').addEventListener('click', () => toggleEye('newPassword', 'eye1'));
document.getElementById('eye2').addEventListener('click', () => toggleEye('confirmPassword', 'eye2'));
document.getElementById('newPassword').addEventListener('input', function() { checkStrength(this.value); });

// ── Recovery token detection ──────────────────────────────────────────
let _recoveryReady = false;
let _recoveryCheckDone = false;

function showRecoveryForm(reason) {
  if (_recoveryReady) return;
  _recoveryReady = true;
  _recoveryCheckDone = true;
  try { console.info('[reset-password] recovery session ready:', reason || 'ok'); } catch(_) {}
  // Remove tokens/codes da URL após sessão válida (evita reuso/leak no histórico)
  try { history.replaceState({}, document.title, window.location.pathname); } catch(_) {}
  setState('stateForm');
  requestAnimationFrame(() => { const el = document.getElementById('newPassword'); if (el) el.focus(); });
}

function showInvalid(msg) {
  if (_recoveryReady) return;
  _recoveryCheckDone = true;
  if (msg) console.warn('[reset-password]', msg);
  setState('stateInvalid');
}

function parseRecoveryParams() {
  const url = new URL(window.location.href);
  const hashParams = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
  const query = url.searchParams;
  const get = (k) => hashParams.get(k) || query.get(k);
  return {
    code: query.get('code'),
    token_hash: get('token_hash'),
    type: get('type'),
    access_token: hashParams.get('access_token') || query.get('access_token'),
    refresh_token: hashParams.get('refresh_token') || query.get('refresh_token'),
    error: get('error'),
    error_code: get('error_code'),
    error_description: get('error_description'),
  };
}

async function waitForSupabaseReady(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (typeof AUTH !== 'undefined' && AUTH.isSupabaseReady && AUTH.isSupabaseReady()) return true;
    if (typeof AUTH !== 'undefined' && AUTH.getMode && AUTH.getMode() === 'supabase' && AUTH.getSupabaseClient && AUTH.getSupabaseClient()) return true;
    await new Promise(r => setTimeout(r, 50));
  }
  return typeof AUTH !== 'undefined' && AUTH.getSupabaseClient && !!AUTH.getSupabaseClient();
}

async function establishRecoverySession() {
  const p = parseRecoveryParams();
  if (p.error || p.error_code) {
    throw new Error(p.error_description || p.error || 'Link de recuperação inválido.');
  }

  const hasIndicators = !!(p.code || (p.token_hash && p.type === 'recovery') || (p.type === 'recovery' && p.access_token));
  const client = AUTH.getSupabaseClient ? AUTH.getSupabaseClient() : null;

  // Se o SDK já processou a URL/sessão
  try {
    const session = AUTH.getSupabaseSession ? await AUTH.getSupabaseSession() : (client ? (await client.auth.getSession()).data?.session : null);
    if (session) return { ok: true, reason: 'existing_session' };
  } catch(_) {}

  if (!client) {
    return { ok: false, reason: 'supabase_unavailable' };
  }

  // PKCE: ?code=...
  if (p.code) {
    try {
      const { data, error } = await client.auth.exchangeCodeForSession(p.code);
      if (error) throw error;
      if (data?.session) return { ok: true, reason: 'pkce_code' };
    } catch (err) {
      console.warn('[reset-password] code exchange failed:', err?.message || err);
      // continua para outras tentativas/verificação de sessão
    }
  }

  // token_hash + type=recovery (email OTP recovery)
  if (p.token_hash && p.type === 'recovery') {
    try {
      const { data, error } = await client.auth.verifyOtp({ token_hash: p.token_hash, type: 'recovery' });
      if (error) throw error;
      if (data?.session) return { ok: true, reason: 'token_hash' };
    } catch (err) {
      console.warn('[reset-password] verifyOtp recovery failed:', err?.message || err);
    }
  }

  // Hash implícito com access_token/refresh_token
  if (p.access_token && p.refresh_token) {
    try {
      const { data, error } = await client.auth.setSession({ access_token: p.access_token, refresh_token: p.refresh_token });
      if (error) throw error;
      if (data?.session) return { ok: true, reason: 'hash_tokens' };
    } catch (err) {
      console.warn('[reset-password] setSession from hash failed:', err?.message || err);
    }
  }

  // Última tentativa: sessão pode ter sido estabelecida assincronamente
  try {
    const session = AUTH.getSupabaseSession ? await AUTH.getSupabaseSession() : (await client.auth.getSession()).data?.session;
    if (session) return { ok: true, reason: 'late_session' };
  } catch(_) {}

  return { ok: false, reason: hasIndicators ? 'invalid_or_expired' : 'no_recovery_context' };
}

(async function initRecoveryFlow() {
  try {
    await AUTH.init();
  } catch (err) {
    console.warn('[reset-password] AUTH.init warning:', err?.message || err);
  }

  // Listener para eventos de recuperação/sessão
  try {
    AUTH.onAuthStateChange((event, session) => {
      if (_recoveryReady) return;
      if (event === 'PASSWORD_RECOVERY') {
        showRecoveryForm('event:PASSWORD_RECOVERY');
        return;
      }
      if (event === 'SIGNED_IN' && session) {
        const p = parseRecoveryParams();
        if (p.type === 'recovery' || p.code || p.token_hash) {
          showRecoveryForm('event:SIGNED_IN');
        }
      }
    });
  } catch(_) {}

  const ready = await waitForSupabaseReady(15000);
  if (!ready || !AUTH.isSupabaseReady || !AUTH.isSupabaseReady()) {
    showInvalid('supabase_not_ready');
    return;
  }

  const result = await establishRecoverySession();
  if (result.ok) {
    showRecoveryForm(result.reason);
    return;
  }

  // Se havia indicadores na URL, aguarda um pouco mais (SDK pode processar async)
  const p = parseRecoveryParams();
  const hasIndicators = !!(p.code || (p.token_hash && p.type === 'recovery') || (p.type === 'recovery' && p.access_token));
  if (hasIndicators) {
    const deadline = Date.now() + 8000;
    while (Date.now() < deadline && !_recoveryReady) {
      await new Promise(r => setTimeout(r, 150));
      try {
        const session = await AUTH.getSupabaseSession();
        if (session) { showRecoveryForm('delayed_session'); return; }
      } catch(_) {}
    }
    showInvalid(result.reason || 'invalid_or_expired');
    return;
  }

  // Sem indicadores: pode ser acesso direto; dá mais tempo por segurança e invalida
  setTimeout(() => { if (!_recoveryReady) showInvalid('no_recovery_context'); }, 600);
})();
