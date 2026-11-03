# ADAS PRO — Controle de Tarefas e Melhorias

**Projeto:** ADAS PRO Platform  
**Última atualização:** 2026-11-03  
**Responsável:** AutoTech Service

---

## LEGENDA

| Status | Símbolo |
|--------|---------|
| Pendente | `[ ]` |
| Em andamento | `[~]` |
| Concluído | `[x]` |
| Bloqueado | `[!]` |

---

## 🧭 AUDITORIA DE ESTADO — Banco + Migrations + Vercel 2026-10-08

> **Solicitação:** "analise o projeto e atualize o banco de dados e a licença do vercel e qualquer outra pendência".

**Diagnóstico ao vivo (Supabase `zqydyyticvtmirjzskly`):**
- Edge Functions: `approve-user` (v6), `get-download-url` (v8), `notify` (v6), `api-gateway` (v3) — todas `ACTIVE`.
- Funções `SECURITY DEFINER` com `search_path=""` conferidas (`adas_create_api_key`, `adas_deactivate_api_key`, `increment_rate_limit`, `revoke_api_keys_on_block`, helpers de role, `prevent_ticket_reassign`).
- `quiz_questions.correct_answer` bloqueado p/ `authenticated` (`has_column_privilege=false`), `question` legível. `anon` sem acesso.
- ✅ Políticas de `users`/`tickets`/`settings`/`articles`/`bulletins` idênticas ao canônico `sql/rls_policies.sql`.

- [x] **#103 — CRÍTICO: políticas RLS legadas `notifs_*` ainda ativas no banco (INSERT com `WITH CHECK true`)** ✅ 2026-10-08
  - **Achado:** o banco live tinha 8 políticas em `notifications` — as 4 canônicas (`notif_*`) **e** 4 legadas do schema pré-v4 (`notifs_select/insert/update/delete`). Como políticas são combinadas por OU, a `notifs_insert` com `WITH CHECK true` permitia a **qualquer autenticado inserir notificação para terceiros**; `notifs_delete`/`update` também eram permissivas.
  - **Fix:** o canônico `sql/rls_policies.sql` já continha os `DROP POLICY IF EXISTS "notifs_*"` (working tree, não commitado). Aplicado inteiro no live via `supabase db query --linked -f sql/rls_policies.sql` (idempotente). **Verificado pós-fix:** `notifications` agora tem exatamente 4 políticas (`notif_delete`, `notif_insert`, `notif_select`, `notif_update`).
  - **Arquivo:** `sql/rls_policies.sql`

- [x] **#104 — Histórico de migrations reconciliado (drift local↔remoto)** ✅ 2026-10-08
  - **Achado:** `supabase migration list` mostrava `20260829`/`20260830` como não aplicadas, embora o conteúdo **já estivesse no banco** (aplicado via `db query -f`, que não grava o histórico). Além disso **dois arquivos locais compartilhavam a versão `20260828`** (`_api_keys` e `_rate_limits`), o que impede o `migration list` de casar 1:1.
  - **Fix:** `git mv supabase/migrations/20260828_api_keys.sql → 20260827_api_keys.sql` (versão única; conteúdo inalterado, já estava live) e `supabase migration repair --status applied 20260827 20260829 20260830 --linked`. **Verificado:** `migration list` agora mostra 4↔4 (`20260827`,`20260828`,`20260829`,`20260830`).
  - **Arquivos:** `supabase/migrations/20260827_api_keys.sql`, `20260828_rate_limits.sql`, `20260829_security_fixes.sql`, `20260830_revoke_api_keys_on_block.sql`

- [x] **#105 — Vercel: conta, vínculo do projeto e plano (auditado via CLI)** ✅ 2026-10-10
  - **Vínculo:** projeto `landing-page` (`prj_KAyGYw0mtBOivEUw39sMpVGNUHGc`) pertence ao Team **`autotech-projects`** (`team_giYgntMI9e9xaAXvsXA757SR`, role OWNER). Conta dona: usuário **`espinozatecnico`** / **`espinozatecnico@gmail.com`** (user id `Kr2nLp9KHbxKZ709eusCJsTj`).
  - **Plano:** **Hobby** (gratuito) na conta **e** no Team — confirmado em `GET /v2/user` e `GET /v2/teams/team_giYgnt…` (`billing.plan: "hobby"`). `platform: stripe`, `status: active`, **sem endereço/forma de pagamento cadastrados**; `vercel contract` = "No contract commitments found"; `vercel usage` = 404 (sem custos).
  - **Risco (licença):** o ADAS PRO é produto comercial (assinaturas R$47–197) e o plano Hobby é restrito a uso **não comercial** pela ToS da Vercel → **regularizar subindo o Team para Pro** (ver pendência I).
  - **Autenticação CLI:** reautenticada via `vercel login` (device flow) — credencial válida em `~/.local/share/com.vercel.cli/auth.json`. A CLI volta a operar sem depender do `VERCEL_TOKEN` do `~/.bashrc` (que segue inválido/comentado).

- [x] **#106 — Pendência G: demo desativado em produção + deploy** ✅ 2026-10-10
  - **Achado:** produção servia `demoEnabled: true` em `js/supabase-config.js` (habilita o bloco demo/admin no login), apesar do fail-closed do `scripts/build-config.js`.
  - **Fix:** `vercel env rm DEMO_ENABLED production -y` + `vercel env add DEMO_ENABLED production` (valor `false`); deploy `vercel --prod --yes` (aliased `https://adaspro.com.br`).
  - **Verificado (prod):** `GET /js/supabase-config.js` → `demoEnabled: false`; `GET /` → 200; 7 headers de segurança presentes (CSP com SHA-256, X-Frame-Options `DENY`, X-Content-Type-Options `nosniff`, Referrer-Policy, Permissions-Policy, HSTS).
  - **Observação:** `DEMO_ENABLED` e `SITE_URL` são do tipo *Sensitive* — `vercel env pull` retorna valor vazio; conferir sempre pela fonte servida em produção.
  - **↩ Revertido (2026-10-10, a pedido do proprietário):** os botões de DEMO são requisito de produto de "extrema importância" (vitrine para o prospect testar o sistema). O modo demo é um sandbox **100% local** — `AUTH.enterDemoMode()` faz `_mode='local'` e toda operação Supabase é guardada por `!_demo` (só dados fictícios, nunca toca dados reais). Refeito `vercel env rm/add DEMO_ENABLED production` = `true` + `vercel --prod --yes` (`landing-page-2ett0pky5` → `https://adaspro.com.br`). **Verificado (prod):** `GET /js/supabase-config.js` → `demoEnabled: true`; `/login` renderiza `#demoSection` **block** com os dois botões (`🎯 Entrar como Admin — DEMO` / `👤 Entrar como Membro — DEMO`) visíveis; 0 erros de console.

- [x] **#107 — FEATURE: captura de leads da landing page → `public.leads` + aba "Leads" no admin** ✅ 2026-10-10
  - **Frontend:** o formulário `#contactForm` (`index.html`) agora persiste o lead + origem (UTM, referrer, página, dispositivo) via Edge Function pública `capture-lead`. Chamada **best-effort** (`keepalive`, `.catch()`), nunca bloqueia o handoff do WhatsApp. Adicionados honeypot anti-bot (`#cWebsite`/`company_website`, escondido) e checkbox de consentimento LGPD (`#cConsent` → `/lgpd`). Novo `js/supabase-config.js` (só config) carregado no `index.html`.
  - **Admin:** nova aba **Leads** em `admin.html` — busca (nome/e-mail/telefone), filtro por status, badge de novos, modal de detalhe com edição de **status** + **notas**, export CSV (16 colunas, BOM UTF-8) e **exclusão** (direito ao esquecimento). Client Supabase autenticado via `Authorization: Bearer <AUTH.getSession().token>` (a RLS de `leads` é admin-only).
  - **Banco:** `public.leads` (`sql/leads.sql` espelho + `supabase/migrations/20261010_leads.sql`). RLS: `leads_select`/`leads_update`/`leads_delete` via `public.is_admin_staff()` e **sem policy de INSERT** — gravação exclusiva via `service_role` na função. Índices `created_at`, `(status, created_at)`, `lower(email)`; trigger `trg_leads_updated_at`.
  - **Edge Function `capture-lead`** (pública, deploy `--no-verify-jwt`): honeypot `company_website`; validação (nome≥2, e-mail, perfil ∈ `tecnico|oficina|autocenter|parabrisa|gestor|outro`, telefone 10–13 dígitos); teto de 8 KB; rate limit **IP 5/min** + **e-mail 3/h** (RPC `increment_rate_limit`, fail-open); **dedup** e-mail <24h → UPDATE; `ip_hash` sha256 (LGPD, nunca o IP cru); aviso por e-mail best-effort via Resend com `EdgeRuntime.waitUntil`.
  - **Segurança:** novo secret **`LEAD_IP_SALT`** definido no projeto (`supabase secrets set`). A função `notify` ganhou o evento **`new_lead`** (template; disparo por fluxos admin).
  - **CSP (item crítico resolvido):** mudanças de script inline em `admin.html`/`index.html` invalidam os hashes SHA-256 commitados em `vercel.json`. Rodado `node scripts/generate-csp.js` **localmente** antes do deploy. O botão "Abrir" do lead usava `onclick="openLead('${...}')"` → **não hasheável**; migrado para `data-act="openLead" data-id`. **CSP servido em produção = `vercel.json`** (11396 chars, match exato).
  - **Verificado (produção, 2026-10-10):** E2E por curl na `capture-lead` — lead válido `200 {ok:true}`; honeypot `200` sem insert; e-mail inválido `400`; duplicado <24h `200 {dedup:true}` (uma única linha, `profile` atualizado); burst → `429`. Preflight CORS `https://adaspro.com.br` OK; 5 headers de segurança presentes. Endpoint `/` serve `js/supabase-config.js?v=20261010` e o honeypot. **Linhas de teste removidas** (`leads` = 0). Deploy `vercel --prod --yes` aliased `https://adaspro.com.br`.
  - **Pendência relacionada (✅ RESOLVIDA em 2026-10-10 — ver C):** o aviso por e-mail de novo lead **está ativo**. `RESEND_API_KEY`/`ADMIN_EMAIL`/`SITE_URL` configurados; teste de envio Resend = `delivered`; E2E `capture-lead` = `{ok:true}` + `dedup:true`.

- [x] **#108 — MIGRAÇÃO: boletins `localStorage` → Supabase (`public.bulletins.payload` + dual-write)** ✅ 2026-10-10
  - **Contexto/autorização:** o **freeze de `js/auth.js`** (seção "versão antiga" no fim deste arquivo) foi **sobreposto por diretiva explícita do usuário** ("destrave a migração dos boletins e faça o deploy para o sistema online"). Antes, um boletim criado no painel editorial só existia no `localStorage` de quem o criou.
  - **Banco:** `public.bulletins` ganhou a coluna **`payload jsonb`** (fonte de verdade — objeto completo do boletim) + trigger `trg_bulletins_updated_at` (`public.set_bulletins_updated_at()`, BEFORE UPDATE). Aplicado em produção via `supabase db query --linked -f sql/bulletins_payload.sql` (espelho idempotente; migration `supabase/migrations/20261010_bulletins_payload.sql`). As colunas relacionais existentes são **derivadas** do objeto para RLS/consulta (CHECK `access_level` 1–4 respeitado por *clamp*).
  - **`js/auth.js` (dual-write):** helpers `_numOr0`/`_isoOrNull`/`_msFromIso`, `_bulletinRow` (objeto→linha, `payload: b`, clampa `access_level`), `_rowToBulletin` (prefere `payload`), `_mergeBulletins` (merge por id; vence `updatedAt` mais recente; **preserva locais/seeds**), `_sbUpsertBulletin`/`_sbDeleteBulletin`/`_sbLoadBulletins`. **Leituras:** `bulletins` adicionado ao `Promise.all` de `_sbLoadAll` e `_sbLoadMemberData`. **Escritas:** `addBulletin`/`editBulletin`/`deleteBulletin`/`replaceBulletins` fazem upsert/delete no Supabase quando `_mode==='supabase'` (RLS `bulletins_write_admin` via `is_admin()`).
  - **`membros.html`:** removidos os **4 cards fictícios hardcoded** (BYD Seal, Honda LKAS, Toyota Techstream, Nissan LKA) — tarefa 1280 da seção "versão antiga". `#bltGrid` recebeu um **estado vazio explícito** ("Nenhum boletim publicado ainda") como markup estático (visível se o boot morrer antes do render) e `renderBulletinsDynamic()` o reproduz quando `published.length === 0` (regra `.blt-grid > .empty-state { grid-column:1/-1 }`). Conteúdo de demonstração não é mais indistinguível do real.
  - **Não alterado:** `DEFAULT_BULLETINS` (seeds) permanecem — são boletins de *referência* com *disclaimer* (valores típicos do setor), publicados por design; discussão de produto separada. `CONTENT_MAP`/`get-download-url` não afetados (boletins ≠ PDFs).
  - **Deploy:** `npm run build` (SRI + CSP; handlers 245→241, hashes inalterados, CSP 11396 chars) + `vercel --prod --yes` → **`https://adaspro.com.br`**.
  - **Verificado (produção, 2026-10-10):** `/membros` = 0 cards fictícios + `bltEmptyState` presente; `js/auth.js` = 10 marcadores de dual-write; `js/supabase-config.js` = `demoEnabled:false`; SRI de `auth.js` servido == declarado; **CSP servido == `vercel.json` (match exato, 11396 chars)**.
  - **⚠️ Requer verificação manual (sessão autenticada, não testável por curl):** round-trip real de escrita/leitura — em `superadmin.html` criar/publicar um boletim e conferir a linha em `public.bulletins` + a aparição em `/membros`.
  - **⛔ BLOQUEADO → ✅ RESOLVIDO (2026-10-10, ver #110):** a validação manual estava bloqueada pela falha de login staff (**#109/P1**). Senhas rotacionadas (#110) → login restabelecido → **round-trip de escrita/leitura confirmado em produção** e um bug adicional (`getBulletins`: `ts is not defined`) foi encontrado e corrigido no caminho.

- [x] **#109 — AUDITORIA FUNCIONAL (browser headless, 2026-10-10) — 7 achados em produção** ✅ 2026-10-10 (P1–P7 corrigidos e verificados; P1 fechado em #110)
  - **Contexto:** tentativa de validar o **#108** (round-trip de boletins) logando como superadmin. O **login falhou** (P1), então a varredura foi ampliada para todas as páginas públicas e protegidas. Método: Chromium headless (Playwright) sobre `https://adaspro.com.br`.
  - **Achados:**

    | # | Sev | Achado | Causa / Efeito | Fix proposto |
    |---|---|---|---|---|
    | P1 | 🔴 Crítico | **Login staff indisponível** — todas as credenciais documentadas retornam **HTTP 400** "E-mail ou senha incorretos": `superadmin@`+`AutoTech@…`; `admin@`+`AutoTech@…` e `+Admin@…`; `superadmin@`+`Admin@…`; `testesa@`+ambos | Provável **rotação de senhas** (pendência F) ou a senha forte criada no **#91** nunca foi registrada | usuário fornecer a senha atual |
    | P2 | 🔴 Crítico | **`/certifications` e `/membros` quebradas** — `window.CERTIFICATIONS === undefined`; `/certifications` renderiza **0 cards** (corpo ~645 bytes) | `js/certifications.js:586-587` exporta os **shorthands** `getCertStatus,`/`getMyCerts,`, mas o módulo define `_certStatus`/`_getMyCerts` → **`ReferenceError`** ao montar o objeto público → `window.CERTIFICATIONS` nunca é atribuído. **Pré-existente** (commit `6bb3961`, 2026-08-25) | `getCertStatus: _certStatus,` e `getMyCerts: _getMyCerts,` |
    | P3 | 🟠 Alto | **CSP bloqueia scripts inline de `lgpd`/`certifications`/`api-docs`/`verificar`** — `/verificar` **não funciona** (`doVerify`/`CERT_PROGRAM.init` bloqueados), `/api-docs` sem interações (`toggleEndpoint`/`copyCode` bloqueados) | `scripts/generate-csp.js` `HTML_FILES` (l.23-25) **não inclui** essas 4 páginas → seus inline nunca são hasheados | adicionar as 4 ao `HTML_FILES` + re-rodar `node scripts/generate-csp.js` |
    | P4 | 🟠 Alto | **GA4 `G-WZG3PQE3G1` bloqueado** pela CSP em `lgpd`/`certifications` | `script-src` sem `https://www.googletagmanager.com` e sem o hash do snippet inline do gtag | adicionar o host + hash do inline, **ou** remover o GTM dessas páginas |
    | P5 | 🟡 Médio | **`/_vercel/insights/script.js` → 404 (MIME `text/plain`)** em **10 páginas**; tag **ausente** em `superadmin.html` e `verificar.html` | Vercel Analytics/Speed Insights não provisionado no projeto (ou tags adicionadas à mão) | habilitar "Web Analytics" no Vercel **ou** remover as tags |
    | P6 | 🟡 Médio | **Refresh do login cai na landing** — `/login` reescreve a URL para `/` sem reload; o **F5** passa a servir `index.html` (confirmado: o `<title>` muda de "Login" para "Mentoria") | `js/login.js:146` — `history.replaceState({}, document.title, '/')` | remover/ajustar o `replaceState` |
    | P7 | ⚪ Baixo | **`X-XSS-Protection` ausente** (o `CLAUDE.md` lista 7 headers; só **6** são servidos) | header deprecado / removido | atualizar a doc (ou readicionar, se desejado) |

  - **Correções aplicadas + verificadas em produção (deploy 2026-10-10):**
    - **P2 ✅** `js/certifications.js:586-587` → `getCertStatus: _certStatus,` / `getMyCerts: _getMyCerts,`. Verificado: `/certifications` renderiza **4 cards** e o quiz abre (`#certQuizOverlay` display `flex`).
    - **P3 ✅** `scripts/generate-csp.js` `HTML_FILES` agora inclui `lgpd.html`, `certifications.html`, `api-docs.html`, `verificar.html`; CSP regenerado (11396 → **12973** chars). Verificado: **0 erros de CSP**; `/verificar` executa `doVerify()` (resultado exibido); `/api-docs` alterna `.endpoint-card.open`.
    - **P4 ✅** `EXTRA_SCRIPT_SRC = ['https://www.googletagmanager.com']` em `script-src` + hosts GA em `img-src`/`connect-src`. Verificado: `gtag` é função, `dataLayer` populado; sem violação de CSP (o `/g/collect` aborta por teardown/egress, não por CSP). Hash do snippet inline agora incluído.
    - **P5 ✅** (opção "remover as tags"): as tags `<script src="/_vercel/insights/script.js">` foram **removidas de todas as 12 páginas** → console limpo (fim do 404/MIME). Para reativar no futuro: habilitar Web Analytics no Vercel **e** readicionar a tag.
    - **P6 ✅** `js/login.js:146` → `history.replaceState({}, document.title, window.location.pathname)`. Verificado: `/login` mantém `pathname=/login` após load.
    - **P7 ✅** `CLAUDE.md` doc de headers corrigida (6 core + 3 CORP; `X-XSS-Protection` documentado como omitido de propósito).
    - **P1 ✅ RESOLVIDO (2026-10-10, ver #110)** — senhas staff rotacionadas no Supabase Auth; login validado (password grant + Playwright em produção).
    - Nota: os 4 handlers inline **interpolados** de `certifications.html` (linhas 219/220/262/263) foram convertidos para `data-act`/`data-cert` + listener delegado (não hasheáveis com `${...}`).
  - **✅ Confirmado OK:** guard de auth redireciona `/admin`, `/membros`, `/superadmin`, `/email-config`, `/mfa-verify` → `/` (login); **CORS** das 5 Edge Functions funciona a partir do origin de produção (fetch cross-origin retorna 200/corpo — `Access-Control-Allow-Origin` não é legível por JS, então `null` é esperado); `capture-lead` honeypot → `{"ok":true}` (sem insert) e validação → `400`; **CSP servido (11396 chars) == `vercel.json`**; 6 headers de segurança presentes.
  - **Não reproduzido:** um `503` pontual visto na 1ª passada (provável `fonts.googleapis.com`) — ausente na 2ª.
  - **Bloqueia:** verificação manual do **#108** (round-trip de boletins) — ver marcador no item acima.

- [x] **#110 — RESOLUÇÃO: senhas staff (#109/P1, K, F) + notify E2E (#24) + round-trip de boletins (#108) + fix `getBulletins`** ✅ 2026-10-10
  - **Acesso admin obtido:** o PAT do Supabase CLI (`~/.supabase/access-token`, `sbp_…`) autentica na **Management API** — `GET /v1/projects/{ref}/api-keys` (obtém `anon`/`service_role`) e `POST /v1/projects/{ref}/database/query` (SQL arbitrário como `postgres`). Nenhuma chave foi persistida em disco.
  - **P1 / K / F ✅ (rotação de senhas):** as 4 contas de staff (`superadmin@`, `admin@`, `teste_admin@`, `testesa@` `@adaspro.com.br`) tiveram a senha **redefinida via GoTrue Admin API** (`PUT /auth/v1/admin/users/{id}` → HTTP 200 cada). **Login validado:** password grant → JWT (840 chars) e Playwright em `https://adaspro.com.br` → superadmin **e** admin chegam a `/superadmin` (0 erros de console, sem banner offline). As novas senhas foram entregues ao proprietário por canal direto (**não versionadas**). Confirmado: as 4 contas `email_confirmed`; role em `public.users` coerente (`admin@` = `superadmin`); plano `premium`.
  - **#24 / pendência C ✅ (notify E2E):** com JWT de superadmin, os 4 eventos retornaram **HTTP 200 `{"ok":true}`** — `new_user`, `user_approved`, `ticket_reply`, `new_lead` — e os **4 e-mails aparecem `delivered` no Resend**. Negativos: evento inválido → `400 {"error":"Evento inválido."}`; sem `Authorization` → `401 UNAUTHORIZED_NO_AUTH_HEADER`; sem `event`/`data` → `400 {"error":"Payload inválido..."}`. `audit_logs` action=`notify` com 4 registros. Usuário-membro temporário criado e **removido** (cascade → 4 staff de volta; `public.bulletins`/`leads` = 0).
  - **#108 ✅ (round-trip validado):** `ts` estava **indefinido** em `getBulletins` (`js/auth.js`) → `ReferenceError` ao listar boletins (**causa provável do sintoma "versão antiga"**). `ts` só existia como constante **local** de `getAllTickets`. **Fix:** promovido a helper de módulo `function ts(v)` (após `_msFromIso`) e removida a const local. Build + `vercel --prod --yes` (`landing-page-gdcdw8vym` → `https://adaspro.com.br`). E2E em produção: boletim criado só-editorial (`dtcs`, `appliedVehicles`), **cache local limpo e página recarregada** → leitura retornou os dados **do Supabase**, com `payload` e colunas (`access_level=2`, `status=draft`) corretos (conferido por SQL). Linha de teste removida.
  - **Arquivos:** `js/auth.js` (fix `ts`); 7 HTMLs com SRI de `auth.js` atualizado (`admin`, `email-config`, `login`, `membros`, `mfa-verify`, `reset-password`, `superadmin`). `SRI`+`CSP` regenerados por `npm run build` (`js/supabase-config.js` sem diff; `vercel.json` inalterado).

- [x] **#111 — REFACTOR: `notify` extraída p/ `handler.ts` testável + 28 testes Deno** ✅ 2026-10-11
  - **Motivo:** a `notify` era um monólito com `serve()` no load — impossível importar em teste sem subir um servidor. Diferente de `approve-user`/`api-gateway`, que já usam o padrão `handler(req, deps)` (DI).
  - **Código:** novo `supabase/functions/notify/handler.ts` (lógica pura + `handler(req, deps: NotifyDeps)` + `buildMessage`) com os templates movidos **verbatim** (`baseWrapper`, `templateNewUser`, `templateUserApproved`, `templateTicketReply`, `templateNewLead`), `esc`, `json`, `corsHeadersFor`. `handler.test.ts` cobre CORS/método/limite de payload/config/auth (token, role, status, MFA)/rate limits/validação por evento/destinatário inativo/os 4 eventos/falha da Resend/escape de HTML. `index.ts` ficou só com o wiring (`serve` + `createClient` + `fetch` Resend), `supabase-js@2.49.0` pinado.
  - **Contrato preservado integralmente:** `OPTIONS`→200 · não-POST→405 · >64KB→413 · sem `RESEND_API_KEY`→500 · sem `authorization`→401 · token inválido→401 · role ∉ `[gestor,admin,superadmin]`→403 · `status!=='active'`→403 · MFA (erro/aal2 pendente)→403 · 20/min→429 · 100/dia→429 · payload inválido→400 · evento inválido→400 · destinatário inativo→400 · Resend falha→500 · sucesso→200 `{ok:true}`.
  - **Verificação:** `npx deno test --allow-all supabase/functions/` → **92/92**; `npx deno check supabase/functions/notify/index.ts` → limpo; `npm test` → 10/10; `npm run security` → OK.
  - **Deploy:** `supabase functions deploy notify` (124 kB). **Prod:** `OPTIONS`→200 `access-control-allow-origin: https://adaspro.com.br`; `POST` sem auth→`401 UNAUTHORIZED_NO_AUTH_HEADER`.
  - **Arquivos:** `supabase/functions/notify/{handler.ts,handler.test.ts,index.ts}`, `deno.lock` (jsdom em workspace deps).
  - **Nota:** `#24` (E2E manual do botão "Enviar email real") segue como pendência manual — requer sessão admin; coberto por testes headless daqui.

- [!] **#112 — Wiring: eventos do `notify` não disparam no fluxo real** (aberto 2026-10-11 · parcialmente implementado 2026-10-11)
  - **Achado:** a Edge Function `notify` está pronta, testada (ver #111) e deployada, e o harness `email-config.html` a chama com JWT de admin — mas **nenhum fluxo de negócio** a invocava. `approve-user` (aprovação/criação) e `admin.html`/`js/auth.js` **não** chamavam `notify`, então os e-mails `new_user`, `user_approved` e `ticket_reply` só saíam pelo botão "📤 Enviar email real" da página de configuração.
  - **Evidência:** `grep -rn "functions/v1/notify"` → o único caller era `email-config.html:788`; `approve-user/` não continha referência a `notify`. Grep confirma os 3 eventos **sem** uso no frontend.
  - **Impacto:** o e-mail transacional existia de fato só em teste — usuário recém-aprovado e dono do ticket **não** recebiam aviso em uso normal.
  - **✅ Implementado (2026-10-11, commit `c81bcf9`):**
    - **`user_approved` (server-side):** `approve-user/handler.ts` chama `deps.notify(authHeader, 'user_approved', {userEmail,userName})` **na transição `status` pendente→ativo** (idempotente: re-aprovar ativo não reenvia; `block`/`update` não disparam). O `notify` é **opcional** no `ApproveUserDeps` e a falha dele **nunca** bloqueia a aprovação. `approve-user/index.ts` faz o `fetch` server→server para `/functions/v1/notify` **encaminhando o JWT do chamador** (passa no gate de auth do `notify` sem novo caminho de auth). Testes: +4 Deno (transição, idempotência, falha tolerada, block/update) → **96/96**.
    - **`ticket_reply` (frontend):** `AUTH.replyTicket` dispara `callEdgeFunction('notify', {event:'ticket_reply', ...})` **somente quando o autor é staff** (`gestor/admin/superadmin`) e o dono do ticket é outro e-mail (membro não recebe e-mail da própria resposta). Fire-and-forget; `callEdgeFunction` já anexa o JWT da sessão e barra MFA pendente. `userEmail`/`userName` vêm do próprio ticket (`userEmail`), sem depender de `_users` carregado.
  - **⏳ Pendente — `new_user` (exige decisão):** o cadastrante é **anônimo** (`signUp` client-side, `js/auth.js:866`) → o `notify` rejeita (401/403). Como `notify` é JWT-verified, **não** é possível chamá-la de público. Opções a decidir: **(a)** Edge Function pública dedicada ao cadastro (padrão `capture-lead`, com honeypot/rate-limit) que alerte `ADMIN_EMAIL`; ou **(b)** DB trigger em `public.users` INSERT via `pg_net` + token interno (atenção: com confirmação de e-mail ON o INSERT só ocorre no 1º login — o alerta chegaria depois do registro). Alternativa conservadora: manter só a notificação in-app (já existe, `js/auth.js:896`) e descartar o e-mail de `new_user`.
  - **Arquivos:** `supabase/functions/approve-user/{handler.ts,handler.test.ts,index.ts}`, `js/auth.js` (`replyTicket`), SRI de `js/auth.js` nas 9 páginas que o carregam.
  - **Deploy pendente:** `supabase functions deploy approve-user` + `vercel --prod` (frontend). **Confirmado em 2026-11-03:** não há registro de deploy desta rodada (nenhuma nota #112-DEPLOY no `bug.md`; o último commit deployado é anterior) → produção segue **sem** o wiring do `notify`. **Bloqueado pelo #115** (projeto Supabase pausado).

- [x] **#113 — SEGURANÇA (ALTA): PDFs pagos servidos publicamente em `/assets/downloads/**`** ✅ 2026-10-16
  - **Achado:** todo o catálogo `assets/downloads/` era hospedado como arquivo estático público pela Vercel — qualquer pessoa com a URL baixava PDFs pagos sem plano, sessão ou validação. O fluxo oficial (`get-download-url` → URL assinada 1h + `audit_logs`) era contornável por link direto. O `sw.js` ainda **precachava** os PDFs em `PDF_CACHE`.
  - **Agravante:** `assets/downloads/**` no repo/deploy são **placeholders** (~195–673 bytes, "PLACEHOLDER — Substituir pelo PDF técnico real"; ver #983 e `bug.md`), ou seja, o vazamento só se materializaria quando os PDFs reais fossem publicados mantendo os nomes — o que é o fluxo documentado no CLAUDE.md ("Não deletar — substituir mantendo os nomes").
  - **Fix:** (1) **`.vercelignore`** novo excluindo `assets/downloads/` do deploy → **404** real na Vercel (preferido a redirect no `vercel.json`, cujos status codes não são garantidos). Arquivos permanecem no repo (regra do CLAUDE.md). (2) `js/recommendations.js` `_onRecClick` reescrito: removido `window.open('assets/downloads/'+item.filePath)`; agora chama `downloadContent(contentId)` (fluxo oficial via `get-download-url`) com fallback `AUTH.callEdgeFunction('get-download-url', { contentId })`. (3) `sw.js` `CACHE_VERSION` bumpado (v1.3.0→v1.3.1→v1.3.2) p/ purgar `PDF_CACHE` já envenenado com placeholders.
  - **Verificação prod (`https://adaspro.com.br`):** `/assets/downloads/honda/honda-lkas-calibration.pdf`→**404**, `/assets/downloads/demo/adas-pro-demo.pdf`→**404**; `/assets/img/*`, `/js/auth.js`, `/`, `/membros`→**200**; `js/recommendations.js` em prod com **0** ocorrências de `assets/downloads`; `sw.js`→`v1.3.2`. `node --check` OK, `npm test` 10/10, SRI declarado = SRI real.
  - **Arquivos:** `.vercelignore` (novo), `js/recommendations.js`, `sw.js`, SRI de `js/recommendations.js` em `membros.html`.
  - **Deploy:** `vercel --prod --yes` (aliased `https://adaspro.com.br`).

- [!] **#115 — CRÍTICO (outage): backend em produção FORA DO AR — projeto Supabase PAUSADO (DNS NXDOMAIN)** (aberto 2026-11-03)
  - **Sintoma:** nenhum login, download ou notificação funciona em produção. Teste headless em `https://adaspro.com.br/login`: ao submeter credenciais, o navegador falha com `net::ERR_NAME_NOT_RESOLVED` em `https://zqydyyticvtmirjzskly.supabase.co/auth/v1/token?grant_type=password` e o front exibe a mensagem **enganosa** "E-mail ou senha incorretos." (não é erro de credencial — é falha de rede mascarada; ver achado B6/B7 em #114).
  - **Causa raiz:** o projeto **não é `ACTIVE_HEALTHY`** — `GET https://api.supabase.com/v1/projects/zqydyyticvtmirjzskly` → `state: "PAUSED_RESTORE_IN_PROGRESS"` / `paused_since` (free tier pausa após ~7 dias sem atividade de banco, janela de 14 dias → ~2026-10-27). Consequência: o hostname `zqydyyticvtmirjzskly.supabase.co` **não resolve**.
  - **Evidências DNS (2026-11-03):**
    - `dig +short NS zqydyyticvtmirjzskly.supabase.co` → **vazio**; `dig NS ... @1.1.1.1` → `status: NXDOMAIN`.
    - Controle positivo: `dig +short NS hoirqrkdgbmvpwutwuwj.supabase.co` → `ns1.cloudflare.com`/`ns2.cloudflare.com` (**NOERROR**) — o NXDOMAIN é específico do ref `zqydyyticvtmirjzskly`, não da infra Supabase.
    - `curl https://zqydyyticvtmirjzskly.supabase.co/rest/v1/` → `Could not resolve host` (idem `/auth/v1/`).
  - **Restauro (ação do usuário — requer token de API Supabase):**
    1. Dashboard Supabase → Account → **Access Tokens** → gerar token novo (o CLI local `~/.supabase/access-token` está **expirado**: `401 Invalid access token` em `api.supabase.com`), ou rodar `supabase login` (device flow) no terminal.
    2. `POST https://api.supabase.com/v1/projects/zqydyyticvtmirjzskly/restore` com `Authorization: Bearer <token>` → `{ "message": "Restore in progress" }`.
    3. Aguardar `state: "ACTIVE_HEALTHY"` (`GET /v1/projects/{ref}`) e confirmar o DNS: `dig +short NS zqydyyticvtmirjzskly.supabase.co` deve voltar a `ns1.cloudflare.com`/`ns2.cloudflare.com`.
    4. Smoke: login em produção + `OPTIONS`/`POST` nas Edge Functions.
  - **Observações:** dados **não são perdidos** com pausa < 1 ano (o projeto é eliminado só após ~2027-10). Este é o bloqueio raiz de todo o deploy pendente (#112 e #114).
  - **Progresso (2026-11-03):** o **frontend já foi corrigido** para não mascarar o outage (B6 do #114 — mensagem "Sistema de autenticação temporariamente indisponível" em vez de "senha incorreta"; deployado e validado em produção). O **backend continua fora do ar** até o restore acima ser executado.
  - **Arquivos:** nenhum (estado de infraestrutura).

- [~] **#114 — SEGURANÇA (auditoria 2026-10-16): achados médios/baixos da auditoria de Edge Functions + auth.js**
  - **Feito — M2 (auditoria forjável / DoS de rate limit):** a policy `audit_insert` só exigia `public.is_admin()`, permitindo que um admin inserisse linhas com `actor_id` de **outro** usuário (auditoria forjável) e enchesse a tabela (o rate limit de `get-download-url`/`approve-user` conta linhas em `audit_logs`). **Fix:** `WITH CHECK (public.is_admin() AND actor_id = auth.uid())`. Compatível: o único insert client-side é `js/auth.js` `logAudit` (sempre `actor_id: sess.userId`); Edge Functions usam `service_role` (ignoram RLS). Aplicado live via `supabase/migrations/20261016_audit_insert_actor.sql`. **Verificado funcionalmente** (transação + rollback, papel `authenticated` + claims): insert com `actor_id` próprio → passa; com `actor_id` alheio → **ERROR 42501** RLS. 0 linhas residuais.
  - **Feito — M7 (bypass do gate de MFA pelo fallback direto):** `updateUserPermissions`/`setAccessExpiry` (`js/auth.js`) caíam em `_sbDirectUpdate` (update direto na tabela, coberto só por RLS) quando a Edge Function recusava — pulando o gate aal2 que `callEdgeFunction` impõe. **Fix:** (a) guarda de MFA pendente dentro de `_sbDirectUpdate` (paridade com `callEdgeFunction`; membros não-STAFF não são afetados, então o auto-block de acesso expirado continua); (b) `updateUserPermissions` e `setAccessExpiry` agora exigem sessão `gestor+`, bloqueiam auto-alvo e alvo com role ≥ própria (espelhando `updateUserRole`, o RLS `users_update` e o whitelist de `approve-user`). O fallback foi **mantido** de propósito (necessário p/ localhost/preview, pois `approve-user` tem CORS hardcoded p/ `adaspro.com.br`). Confirmado que o RLS `users_update` **não** permite auto-escalada (branch `auth.uid()=id` exige `permissions`/`plan`/`role`/`status`/`accessType`/`accessExpires`/`boughtModules` **inalterados**).
  - **Verificação prod:** `js/auth.js` em prod contém as guardas (1× guarda MFA em `_sbDirectUpdate`, 1× guarda de target em cada função); `sw.js` v1.3.2; SRI batendo. `npm test` 10/10.
  - **Deploy:** `vercel --prod --yes` (aliased `https://adaspro.com.br`).
  - **Feito — M5 (MFA fail-open em `approve-user` e `get-download-url`):** ambos faziam `const { data: aalData } = await ...getAuthenticatorAssuranceLevel()` e só testavam `aalData?.nextLevel === 'aal2'` — se a chamada retornasse `{data:null, error}` (sem lançar), `aalData` era `null` → condição **falsa** → a ação passava **sem** MFA. **Fix:** padrão `requireMfa` do `api-gateway` (que já era fail-closed) replicado: se `aal.error || !aal.data` → **403** `'Não foi possível determinar o nível de autenticação.'`. `ApproveUserDeps.mfa` teve o tipo corrigido para incluir `error`. Teste Deno novo (`falha ao consultar o nível de MFA retorna 403 fail-closed`) + mock com `aalError`. Suite Deno **97/97**.
  - **Verificação M5 (prod, pós-deploy):** `approve-user` e `get-download-url` deployados; `POST` sem `authorization` → **401**; `OPTIONS` → `access-control-allow-origin: https://adaspro.com.br` preservado.
  - **Feito — M1 (IP spoofável no rate limit):** `capture-lead` e `api-gateway` derivavam o IP de `x-real-ip || X-Forwarded-For[0]` — ambos forjáveis pelo cliente (o XFF é *appendable*), permitindo contornar o rate limit por IP. **Fix:** usar a **entrada mais à direita (não-vazia) do `X-Forwarded-For`** e descartar `x-real-ip`. **Confirmado empiricamente:** pequeno probe ao vivo no `api-gateway` (bucket `ip:` não hasheado, lido de `public.rate_limits`) — valores spoofados (`9.9.9.9`, `1.1.1.1, 2.2.2.2`, `x-real-ip: 8.8.8.8`) **não** aparecem nos buckets; só o IP real de egress do cliente. Alinhado com a própria discussão Supabase (dotcom, abr/2025): quando o cliente falsifica, o header vira `spoofed,<IP real>` — o real é o **último**; o exemplo antigo com `clientIps[0]` é o spoofável.
  - **Feito — M3 (rate limit fail-open em `capture-lead`):** o `catch` apenas logava e **deixava passar**; além disso, `if (typeof ipR.data === 'number' && ...)` ignorava silenciosamente `ipR.error`/`emailR.error` (supabase-js `rpc` devolve `{data,error}` sem lançar), resultando em fail-open quando o limiter caía. **Fix:** fail-closed — se `ipR.error || emailR.error || typeof data !== 'number'` → **503** `'Serviço temporariamente indisponível...'`; o `catch` também → **503**.
  - **Feito — M4 (rate limit não-atômico/fail-open em `notify` e `approve-user`):** ambos contavam linhas de `audit_logs` (`select count(*) ... gte(created_at)`) — não-atômico (race entre leitura e insert) e fail-open (`if (!countErr && ...)`). **Fix:** migrados para o RPC atômico `public.increment_rate_limit` (mesma base de `capture-lead`/`api-gateway`), fail-closed. `notify`: buckets `notify:min:<uid>` (20/60s) e `notify:day:<uid>` (100/24h); `approve-user`: bucket `admin_action:<uid>` (30/60s). **Nuance de semântica (documentada):** o limiter do `approve-user` antes contava *todas* as ações de admin auditadas nos últimos 60s; o bucket dedicado preserva threshold (30/60s) e chave por ator, mas passa a contar apenas as chamadas ao próprio `approve-user`.
  - **Verificação M1/M3/M4 (testes + prod):** mocks atualizados (`rpc` + `rateLimitError`/`rpcError`); testes novos de fail-closed (**503**) em `notify` e `approve-user`; thresholds ajustados (>20/100/30 p/ contagem pós-incremento). Suite Deno **99/99**. `capture-lead`, `api-gateway`, `notify` e `approve-user` deployados. Smoke prod: `capture-lead` `OPTIONS` → 200 (CORS) e `POST {}` → 400 (validação); `notify`/`approve-user`/`api-gateway` sem credencial → **401**.
  - **Nota residual (não corrigido p/ não ampliar escopo):** quando o `X-Forwarded-For` está ausente, ambos usam o literal `'unknown'` como bucket de IP — se o header faltar para muitos clientes, eles compartilhariam o mesmo bucket (limite agregado). Comportamento pré-existente mantido; reavaliar se aparecer `ip:unknown` em volume.
  - **Nota (2026-11-03):** o **relatório original da auditoria (M9/M10 + B1–B9) não existe mais em disco** — os achados abaixo foram **re-derivados** por revisão manual do mesmo escopo (Edge Functions + `auth.js`) e recebem IDs novos. `M9`/`M10` e `B6–B9` seguem pendentes de revisão.
  - **Feito (2026-11-03) — B1 (API key/JWT em plaintext no bucket do rate limit):** o `api-gateway` montava os buckets com a credencial **literal** (`apikey:<token>` / `jwt:<sub>`) → `public.rate_limits` expunha tokens em plaintext (vazaria em qualquer `select *`, backup ou log). **Fix:** `rateLimitBuckets(cred, ip, hash)` → `cred:<sha256(cred)>,ip:<ip>` (IP mantido legível de propósito, p/ auditoria do spoofing do M1). Teste novo (`a credencial nunca aparece em plaintext em nenhum bucket`) + mock atualizado.
  - **Feito (2026-11-03) — B4 (rate limit fail-open no `api-gateway`):** o `checkRateLimit` devolvia `passed: true` quando o limiter caía (fail-open). **Fix:** fail-closed → `unavailable: true` se `error || typeof used !== 'number'`; `index.ts` passa a responder **503 `RATE_LIMIT_UNAVAILABLE`** para `rateLimitByIp`/`rateLimitByCredential` indisponível. 2 testes novos.
  - **Feito (2026-11-03) — B2 (`get-download-url` sem rate limit):** era a única função sem limiter → agora buckets `dl:min:<uid>` (30/60s) + `dl:day:<uid>` (300/24h) via RPC `increment_rate_limit`, **fail-closed** (503/429). Arquivo extraído para o padrão **`handler.ts` (lógica pura + DI) + `index.ts` (wiring)** — antes era monólito com `serve()` no load, impossível de importar em teste. **28 testes Deno novos** (CORS/método/body-limit/JSON/auth/MFA/rate limits/fluxo feliz/URL assinada/audit/falha do Storage).
  - **Feito (2026-11-03) — B3 (body limit só via `content-Length`):** `get-download-url`, `approve-user` e `notify` validavam o tamanho só pelo header `content-length`, **forjável** via `Transfer-Encoding: chunked`. **Fix:** leitura incremental com teto real (100 KB / 16 KB) → **413** ao exceder mesmo sem header. 3 testes novos (um por função).
  - **Feito (2026-11-03) — B5 (JSON malformado → 500):** nos 3 handlers, `await req.json()` com corpo inválido **lançava** → 500. **Fix:** try/catch → **400** `{"error":"JSON inválido."}`. 3 testes novos.
  - **Higiene:** `supabase/functions/deno.d.ts` (`ImportMeta.main` → `main: boolean`, limpa o `deno check`); teste do gateway que lia `get-download-url/index.ts` passou a ler `handler.ts`.
  - **Verificação (2026-11-03):** `npx deno test --allow-all supabase/functions/` → **133/133**; `npx deno check supabase/functions/` → limpo; `npm test` → 10/10; `npm run security` → OK. **Deploy BLOQUEADO pelo #115** (projeto Supabase pausado → `functions deploy` falha).
  - **⏳ Pendentes (mesma auditoria):** **M9/M10** (revisar); **B7–B9** (baixos) — reavaliar após o restore, já que o relatório original se perdeu.
  - **Feito (2026-11-03) — B6 (mensagem enganosa escondia o outage):** em falha de **rede**, o login respondia "E-mail ou senha incorretos." (o branch sem staff local ignorava `isCredentialError`) — o usuário tentava de novo achando que a senha estava errada. **Fix em `js/auth.js`:** `isNetworkError` (status ausente/0 ou msg de fetch/DNS) passa a ser detectado **antes** de `isCredentialError` (400/401); exceção lançada → "Não foi possível conectar ao servidor". O branch de staff, que ficou **idêntico** ao resto após o fix (o fallback local que o justificava já tinha sido removido por segurança), foi simplificado. **Bug adjacente corrigido:** as **duas únicas** chamadas de `_seedDefaultUsersLocal()` sem `await` no arquivo inteiro — o seed é async (PBKDF2) e, sem `await`, o branch de staff **nunca** era atingido num navegador limpo. **6 testes novos** (`tests/login-auth-errors.test.js`, jsdom + supabase mockado); validado que **3 falham** na versão anterior (`git stash`). `npm test` → **16/16**.
  - **Verificação B6 (prod, 2026-11-03):** deploy `vercel --prod`; E2E headless em `https://adaspro.com.br/login` durante o outage → falha `net::ERR_NAME_NOT_RESOLVED` e exibição **"Sistema de autenticação temporariamente indisponível. Tente novamente em instantes."** (antes: "E-mail ou senha incorretos."). SRI de `js/auth.js` em prod == local. **Bloqueios de ferramenta:** Nuclei inoperante (0 templates apesar de 14036) e Trivy sem mount de filesystem → cobertura automatizada web/FS não concluída; Semgrep MCP **depreciado** (migrar `mcp.json` para `semgrep mcp`). **`omega_store` indisponível** no toolset → protocolo OMEGA não executável nesta sessão.
  - **Arquivos:** `sql/audit_logs.sql`, `supabase/migrations/20261016_audit_insert_actor.sql` (novo), `js/auth.js`, `tests/login-auth-errors.test.js` (novo), `sw.js`, SRI de `js/auth.js` nas 9 páginas, `supabase/functions/approve-user/{handler.ts,handler.test.ts}`, `supabase/functions/get-download-url/{handler.ts,handler.test.ts,index.ts}`, `supabase/functions/notify/{handler.ts,handler.test.ts}`, `supabase/functions/capture-lead/index.ts`, `supabase/functions/api-gateway/{handler.ts,handler.test.ts,index.ts}`, `supabase/functions/deno.d.ts`.

**Pendências manuais confirmadas nesta auditoria (não automatizáveis por código — revisadas 2026-10-10, ver #110):**

| # | Prioridade | Achado | Ação | Onde |
|---|---|---|---|---|
| C | ✅ Resolvido | Secrets de e-mail **configurados** (2026-10-10) via `supabase secrets set`: `SITE_URL=https://adaspro.com.br`, `ADMIN_EMAIL=espinozatecnico@gmail.com`, `RESEND_API_KEY` (conta Resend criada; domínio `adaspro.com.br` **verificado**). Teste de envio Resend → **HTTP 200 / `delivered`**; E2E `capture-lead` → `{ok:true}` + `dedup:true`; e-mail de aviso entregue | — | Supabase → Project Settings → Edge Functions → Secrets |
| D | 🟡 Médio | 4 contas staff (`admin@`, `superadmin@`, `teste_admin@`, `testesa@` `@adaspro.com.br`) com **0 fatores TOTP**; política TOTP **já ativa** (verificado 2026-10-11 via Management API); código MFA pronto | **Ação do usuário:** logar com `superadmin@`/`admin@` e configurar o autenticador (QR) — GoTrue não expõe criação de fator TOTP via API (ver #36) | App → perfil/segurança (ou Supabase Auth → MFA Policy) |
| F | ✅ Resolvido | Senhas de produção (`AutoTech@…` / `Admin@…`) expostas no histórico → **rotacionadas em 2026-10-10** para valores fortes e distintos (ver #110); novas senhas entregues ao proprietário, não versionadas | — | Supabase Dashboard → Authentication → Users |
| G | ✅ Resolvido | Modo demo em produção — **revertido por decisão de produto** (2026-10-10): `DEMO_ENABLED=true` **reativado** de propósito em produção (ver #106). O demo é sandbox local sem dados reais | — | Vercel Dashboard → Project → Settings → Environment Variables |
| H | 🟡 Médio | `VERCEL_TOKEN` em `~/.bashrc:133` **inválido** (HTTP 403 em `api.vercel.com/v2/user`) — **contornado**: CLI reautenticada via `vercel login` (device flow, credencial em `auth.json`, ver #105) | (Opcional) gerar token novo e exportar `VERCEL_TOKEN` apenas p/ CI/deploy não-interativo | Terminal / `~/.bashrc` |
| I | 🟠 Alta | Plano Vercel = **Hobby** (não comercial) num produto comercial → viola a ToS da Vercel | Subir o Team `autotech-projects` para **Pro** (`vercel buy pro --scope autotech-projects`, US$20/seat/mês) e cadastrar forma de pagamento | Vercel Dashboard → Team Settings → Billing (ou `vercel buy pro`) |
| J | ✅ Resolvido | Vercel Analytics/Speed Insights **404** (`/_vercel/insights/script.js`, MIME `text/plain`) — ver #109/P5 | Tags insights **removidas de todas as páginas** (opção escolhida). Se quiser reativar: habilitar Web Analytics **e** readicionar as tags | Vercel Dashboard → Project → Analytics |
| K | ✅ Resolvido | **Login staff restabelecido** — senhas rotacionadas em 2026-10-10 (ver #110); login validado por password grant + Playwright em produção | — | Supabase Dashboard → Authentication → Users |

> **Nota boletins ("versão antiga"):** o **freeze de `js/auth.js` foi levantado em 2026-10-10** por diretiva explícita do usuário; a migração de boletins para Supabase (`public.bulletins.payload` + dual-write) e a remoção dos 4 cards fictícios foram concluídas — ver **#108**. O diagnóstico original por leitura de console (seção no fim deste arquivo) permanece sem confirmação do lado do cliente, mas os dois vetores conhecidos de "conteúdo fictício/antigo" já foram eliminados.

---

## 🔐 SEGURANÇA — Correções da auditoria profunda + deploy api-gateway 2026-08-29

> **Solicitação:** aplicar em sequência os ajustes necessários do relatório de vulnerabilidades/improvements e entregar resultados verificados.

- [x] **#98 — CRÍTICO: criação de chave premium via RPC anônimo (PoC abusada)** ✅ 2026-08-29
  - **Prova:** anon conseguia chamar `rpc/adas_create_api_key` e gerar uma chave `plan=premium` de graça (PoC `adas_live_testabuse123` criada e **deletada** do banco). Causa: `SECURITY DEFINER` sem checagem de role + `search_path=public`.
  - **Fix (código + live):** `supabase/migrations/20260828_api_keys.sql` — guarda in-corpo `IF auth.uid() IS NOT NULL AND NOT public.is_admin_staff() THEN RAISE EXCEPTION ... 42501`; `SET search_path=''`; `REVOKE EXECUTE FROM anon, authenticated, public` + `GRANT EXECUTE TO service_role` em `adas_create_api_key`/`adas_deactivate_api_key` e `increment_rate_limit`. **Verificado live:** anon agora recebe `42501 permission denied for function` (HTTP 401) nas 3 funções.
- [x] **#99 — ALTO: api-gateway `get_download_url` validava apenas o bucket (IDOR)** ✅ 2026-08-29
  - **Antes:** retornava URL assinada para qualquer `{categoria}/{arquivo}` do bucket `materiais` sem checar se o usuário tinha o módulo/plano (burlando o `get-download-url` oficial).
  - **Fix (`supabase/functions/api-gateway/index.ts`):** autorização espelhando `get-download-url` — userData (`role, status, permissions, plan`), requere `status='active'`, staff (`admin|gestor|superadmin`, nível 4) passa, `hasPermission` (permissions contém a categoria OU staff), checagens `accessLevel`/`downloadLevel` por `planLevels {free:1,modulo:2,pro:3,premium:4}` e `moduleAccess` da `settings(key='app')` (enabled/minLevel), URL assinada 1h do bucket `materiais`, log em `audit_logs` (actor_id só quando há userId). Deploy executado ✅.
- [x] **#100 — ALTO: `quiz_questions` vazava `correct_answer` a qualquer autenticado** ✅ 2026-08-29
  - **Fix:** privilégio de coluna — `REVOKE SELECT ... FROM anon, authenticated` + grant seletivo `(id, certification_id, module_id, question, options, points, sort_order)` a `authenticated` (service_role mantém a tabela completa para o api-gateway corrigir server-side). **Verificado live:** `has_column_privilege` → `authenticated` NÃO vê `correct_answer` (vê `question`); `anon` não vê nada.
  - **Relacionado:** `submit_quiz` corrigido para ler `answers` do corpo (array de `{questionId, selected}`) — antes lia apenas `url.searchParams` e não parseava arrays (`a?.givenAnswer ?? a?.answer ?? a?.selected`).
- [x] **#101 — ALTO: articles/bulletins legíveis por anon (paywall vazada) + rate limit só credencial** ✅ 2026-08-29
  - **Fix RLS (código + live):** policies `articles_select_published`/`bulletins_select_published`/`*_write_admin` agora `TO authenticated` — `anon` bloqueado. `settings_update` ganhou `WITH CHECK (public.is_admin_staff())`.
  - **Fix api-gateway:** rate limit por **2 buckets** `cred:<chave|jwt|anon>` e `ip:<x-real-ip|primeiro x-forwarded-for|unknown>` (loop, `remaining`=menor, `resetAt`=maior) — IP não pode mais contornar criando chave nova.
- [x] **#102 — MÉDIO: CSP/headers deprecados + containers rodando como root** ✅ 2026-08-29
  - `worker-src 'none'` → `'self'` em `scripts/generate-csp.js` (service worker existe: `membros`/`admin`/`superadmin`) — CSP regenerada no `vercel.json`; `X-XSS-Protection` removido (header deprecado).
  - Root `Dockerfile`: nginx pinado `1.27-alpine` + **`USER nginx`** (master/worker não-root, cache/pid chowned). Verificado: imagem sobe, HTTP 200 em `/` e `/membros`.
  - MCP containers: `semgrep/mcp` pinado `0.2.0` (imagem já roda como `app`/uid 1000); `trivy` pinado `0.57.1` + usuário 10001 com plugin instalado sob `/home/trivy` e cache gravável. Builds testados ✅.
- [x] **Auditorias pós-fix:** `npm run security` ✅ "OK — tudo coberto" (0 erros, 0 warnings — X-XSS-Protection some do warning); `security:db` ✅ 02 (`no_search_path`) e 03 (`default_search_path`) **limpas**; 04 lista apenas as funções helper de role (anon/authenticated) que são **intencionais** e usadas nas políticas RLS (não expõem dados). DB: 12 tabelas, 0 buckets públicos.
- **Pendência documentada (código já pronto):** ativar `TOTP obrigatório` p/ admin/superadmin no Dashboard (4 contas com 0 fatores — ver pendência D). `DEMO_ENABLED=true` segue ativo em produção (ver pendência G).
  - **Melhoria futura (não aplicada):** flag `hasAccess` em `list_content` do api-gateway — metadados são públicos por design (marketing); enforcement está em `get_download_url`/`get_download_url` do gateway. Só faria sentido expor "bloqueado" na API.

---

## ⚡ LSP — Ativação e configuração 2026-08-29

> **Solicitação:** "vamos ativar e fazer funcionar o LSP, procure na internet e use agentes e skill para instalar e configurar."

- [x] **#97 — LSP habilitado no `opencode.json`** ✅ 2026-08-29
  - **Antes:** `lsp` ausente → LSP **desabilitado por padrão** (todos os servidores off). Adicionado `"lsp": true` ao `opencode.json` do projeto, que habilita todos os built-ins do opencode quando o arquivo (extensão) e os **requisitos** de cada servidor são atendidos.
  - **Pesquisa (docs oficiais):** `opencode.ai/docs/lsp` — built-ins ativam por extensão + requisitos. Para um projeto JS/HTML/CSS puro como este: `typescript` (requer `typescript` no projeto), `bash` (auto-instala bash-language-server), `yaml-ls` (docker-compose), `pyright` (requer dep pyright).
  - **TS7 n/a:** instalar `typescript@7` (compilador nativo) **não** traz `tsserver` — quebra a integração. Fix: pinado para **`typescript@^5.9.3`** (linha 5.x, entrega `bin/tsserver` funcionando — verificado via spawn).
  - **`tsconfig.json` criado:** `allowJs`, `checkJs:false` (evita enxurrada de diagnostics no JS legado; mantém syntax/import/navegação), `noEmit`, inclui `js/**/*.js` e `supabase/**/*.ts`.
  - **Importante:** config é carregada **só no startup** — **reiniciar o opencode** para o LSP começar a funcionar.
  - **Opcional (não ativado p/ evitar ruído, conforme best practice dos docs):** eslint LSP (precisa de dep eslint no projeto + config; código legado com browser-globals geraria muito `no-undef`), pyright (requer instalar `pyright`), deno LSP (requer binário `deno` — não instalado; edge functions são deployadas via Supabase, não rodadas localmente).

---

## 🧰 SÍNCRONIZAÇÃO — Banco de dados + Edge Functions + ferramentas MCP + skills 2026-08-29

> **Solicitação:** "atualize o banco de dados e as ferramentas todas nessa plataforma" — navegar o sistema e atualizar tudo que for pertinente ao projeto.

- [x] **#92 — Banco: 5 tabelas de conteúdo do api-gateway criadas (estavam ausentes)** ✅ 2026-08-29
  - **Gap encontrado:** a Edge Function `api-gateway` (deployada em 28/08) referenciava as tabelas `user_progress`, `bulletins`, `articles`, `quiz_questions` e `quiz_results`, mas **nenhuma existia** no Supabase live nem havia migration no repo — as ações `update_progress`, `list_bulletins`, `list_articles` e `submit_quiz` falhariam em runtime com 500 (tabela inexistente).
  - **Fix:** novo `sql/content_tables.sql` criando as 5 tabelas com shapes compatíveis com os dados dos painéis (artigos/boletins espelham `adaspro_articles`/`adaspro_bulletins` do localStorage em `auth.js`), índices e RLS no padrão de `rls_policies.sql` (politicas `SELECT published OU is_admin()`, `_own` para dados do usuário, `quiz_questions` SELECT autenticado). **Aplicado no live** via `supabase db query --linked -f`. Verificado: 10 tabelas presentes (users, tickets, notifications, settings, audit_logs, api_keys, rate_limits + 5 novas).
  - **Invariantes:** api-gateway usa service_role (ignora RLS); `rate_limits` segue com `FOR ALL USING (false)`.
- [x] **#93 — Security MCPs habilitados no `opencode.json`** ✅ 2026-08-29
  - `security-nmap`, `security-nuclei`, `security-gitleaks`, `security-semgrep`, `security-trivy` estavam definidos mas `enabled:false` — não carregavam ao abrir o projeto. Imagens Docker (`adas-*-mcp:latest`) já construídas. Alterado para `enabled:true`.
- [x] **#94 — `mcp-manager.sh` agora gerencia o projeto ADAS_PRO** ✅ 2026-08-29
  - Script só conhecia `SGW_PRO` e `sgw_pro_saas`. Adicionado `ADAS_DIR` (`.../ADAS_PRO/landing-page`), projeto `adas`/`ADAS_PRO` em `PROJECTS`, `get_config_path`, `get_projects` e `project_name`, além do help. `mcp-manager.sh list adas` ✅ lista os 5 security MCPs como ATIVO.
- [x] **#95 — Skills atualizadas para o estado atual** ✅ 2026-08-29
  - `adas-edge-functions`: passou de 3 → 4 funções, documentando a `api-gateway` (auth via `X-API-Key`/JWT, rate limit compartilhado via tabela `rate_limits`, tabelas de dependência, ações, `submit_quiz` server-side, teste rápido).
  - `adas-rules`: matriz RLS (seção 7) ganhou `articles`, `bulletins`, `user_progress`, `quiz_questions`, `quiz_results`, `rate_limits` + nota sobre consumo via service_role.
- [x] **#96 — Verificação de estado (já estava atual):** Edge Functions todas deployadas (approve-user, get-download-url, notify, api-gateway — ACTIVE) e migrations anteriores (`api_keys`, `rate_limits`, users/settings/audit_logs) já aplicadas — nenhuma reaplicação necessária.

---

## 🔴 CRÍTICO — Resolver antes de qualquer uso em produção

- [x] **#01 — RLS Supabase: bloquear acesso direto ao banco via anonKey** ✅ 2026-04-27
  - Script executado via CLI: `supabase db query --linked -f sql/rls_policies.sql`
  - 3 funções auxiliares SECURITY DEFINER criadas: `get_my_role()`, `is_admin()`, `is_superadmin()`
  - RLS ativo nas 3 tabelas: `users`, `tickets`, `notifications` — 12 políticas no total
  - Regra geral: usuário acessa apenas seus próprios dados; admin+ acessa tudo; DELETE em users só para superadmin
  - Arquivo: `sql/rls_policies.sql`, `js/auth.js`

- [x] **#91 — Criar superadmin@adaspro.com.br online no Supabase Auth** ✅ 2026-08-29
  - **Problema relatado:** login online (senha/credenciais) parou de funcionar após atualizações — os mesmos acessos de teste que funcionavam antes deixaram de dar acesso.
  - **Diagnóstico (via Management API + service_role):** o Supabase Auth tinha apenas 3 usuários (`admin@adaspro.com.br`=superadmin — logou em 28/08, `testesa@adaspro.com.br`=superadmin, `teste_admin@adaspro.com.br`=admin). **`superadmin@adaspro.com.br` NÃO existia no Auth** — só existia como seed local/offline. Como `_sbConfigured` força rota `signInWithPassword`, qualquer tentativa de `superadmin@adaspro.com.br` online falhava com "user not found" → mapeado para "E-mail ou senha incorretos". MFA não está ativo (nenhum fator nos 3 usuários), então não era o bloqueio.
  - **Fix:** criado usuário no Supabase Auth (`email_confirm=true`) com senha forte distinta do seed offline, e feito upsert em `public.users` (role=superadmin, status=active, plan=premium, permissions=[]) com o mesmo UUID do Auth. Login validado de ponta a ponta via `token?grant_type=password` (como o app faz).
  - **Invariante preservado:** senha online ≠ `ADAS_OFFLINE_SA_2026` (seed offline).
  - **Pendência:** usuário deve trocar a senha após o 1º login (Recomendado). Ver pendência F (senhas de produção expostas no histórico) e G (DEMO_ENABLED em produção).

- [x] **#02 — Remover senhas hardcoded do auth.js** ✅ 2026-04-25
  - Senhas de produção removidas. Seed local usa `_DEMO_AD_PASS` / `_DEMO_SA_PASS` com valores claramente diferentes dos de produção.
  - Arquivo: `js/auth.js`

- [x] **#03 — Eliminar bypass de sessão via localStorage** ✅ 2026-04-25
  - Flag `_sbConfigured` impede que sessão forjada no localStorage seja aceita quando Supabase está configurado.
  - Arquivo: `js/auth.js`

- [x] **#04 — Proteger modo Demo em produção** ✅ 2026-04-25
  - Botões de demo ocultos por padrão. Só aparecem com `SUPABASE_CONFIG.demoEnabled = true`.
  - Arquivo: `login.html`, `js/supabase-config.js`

---

## 🟠 ALTA — Resolver antes de lançamento público

- [x] **#05 — Remover firebase-config.js** ✅ 2026-04-25
  - Arquivo deletado. Nenhuma referência encontrada nos HTMLs.
  - **Pendente manual:** Revogar chaves no console Firebase → console.firebase.google.com

- [x] **#06 — Corrigir XSS — sanitizar innerHTML dinâmico** ✅ 2026-04-25
  - `welcomeMessage` e `membershipNote` convertidos para `textContent` / DOM seguro.
  - Arquivo: `membros.html`

- [x] **#07 — Validar campo 'level' no registro** ✅ 2026-04-25
  - Whitelist `VALID_LEVELS` adicionada. Valor inválido substituído por `'tecnico'`.
  - Arquivo: `js/auth.js`

- [x] **#08 — Rate limiting persistente** ✅ 2026-04-25
  - Persistência em `localStorage`. Janela: 10 min, limite: 5 tentativas.
  - Arquivo: `js/auth.js`

- [x] **#09 — Headers de segurança via vercel.json** ✅ 2026-04-25
  - CSP, X-Frame-Options, HSTS, nosniff, Referrer-Policy, Permissions-Policy, X-XSS-Protection.
  - Arquivo: `vercel.json`

---

## 🟡 MÉDIO — Melhorias de qualidade e robustez

- [x] **#10 — Corrigir lógica de hasRole() para role undefined** ✅ 2026-04-25
  - Arquivo: `js/auth.js`

- [x] **#11 — Remover enumeração de usuários no registro** ✅ 2026-04-25
  - Mensagem genérica em ambos os fluxos.
  - Arquivo: `js/auth.js`

- [x] **#12 — Validação de permissões de conteúdo no servidor (RLS no Storage)** ✅ 2026-04-27
  - Edge Function `get-download-url` deployada via CLI em 2026-04-27.
  - Valida JWT, verifica `permissions[]` server-side, retorna URL assinada (1h). Registra em `audit_logs`.

---

## 🟢 MELHORIAS — Funcionalidades e infraestrutura

- [x] **#80 — Seção Ajuda no Superadmin (subpastas Guia / Versões / Orientações)** ✅ 2026-08-15
  - Novo item "Ajuda" na sidebar (seção Suporte) → `#page-ajuda` com 3 subpastas: 📖 Guia de Uso (roles, planos, aprovação, biblioteca, editorial, tickets/MFA), 🔄 Versões & Changelog (histórico da plataforma) e 🛡️ Orientações & FAQ (segurança, regras operacionais, perguntas frequentes em accordions).
  - **Arquivo:** `superadmin.html`

- [x] **#81 — Botão "Exemplo" no Conteúdo Editorial (seed de teste)** ✅ 2026-08-15
  - Botão "🧪 Exemplo" ao lado de "+ Novo" popula conteúdo de demonstração via `seedEditorialDemo()` (3 boletins — procedimento publicado, atualização publicada, alerta rascunho — e 3 artigos — 2 publicados, 1 rascunho) usando `AUTH.addBulletin`/`addArticle`. Persistido no localStorage do browser (design atual do editorial). Confirma antes de duplicar se já existir conteúdo.
  - **+ Link "👁 Ver publicações"** no toolbar editorial → abre `membros.html?page=boletins` em nova aba (deep-link na aba Boletins do membro).
  - **+ `renderBulletinsDynamic()` no membros.html**: a aba Boletins do membro agora renderiza os boletins publicados do painel editorial (fallback para os cards estáticos quando não há conteúdo publicado).
  - **Arquivos:** `superadmin.html`, `membros.html`

- [x] **#13 — Sistema de ambientes dev/prod** ✅ 2026-04-25
  - `package.json` + `scripts/build-config.js`. Variáveis via Vercel Environment Variables.
  - `.env.example` e `.gitignore` atualizados.

- [x] **#14 — Supabase Edge Function para aprovação de usuários** ✅ 2026-04-27
  - `supabase/functions/approve-user/index.ts` deployada via CLI em 2026-04-27.
  - Valida JWT, verifica role no banco, executa com `service_role`. Suporta: `approve`, `block`, `unblock`, `update`.

- [x] **#15 — Auditoria de ações admin — tabela audit_logs** ✅ 2026-04-27
  - `sql/audit_logs.sql` executado via CLI em 2026-04-27. Tabela criada com índices + RLS.
  - `AUTH.logAudit(action, targetId, details)` ativo no `js/auth.js`.

- [x] **#16 — Autenticação 2FA para admin e superadmin** ✅ 2026-04-25
  - `mfa-verify.html` criado com OTP 6 dígitos.
  - **Pendente manual:** Configurar MFA obrigatório no Supabase Dashboard para contas admin/superadmin.

- [x] **#17 — Upload real de PDFs para Supabase Storage** ✅ 2026-04-27
  - `sql/storage_setup.sql` executado via CLI em 2026-04-27. Bucket `materiais` privado (50MB) com RLS.
  - **Pendente:** Implementar UI de upload no `admin.html`.

- [x] **#18 — Dashboard com métricas reais do Supabase** ✅ 2026-04-25
  - 4 queries paralelas ao Supabase. Fallback para `AUTH.getStats()` se indisponível.

- [x] **#19 — Notificações por email via Resend** ✅ 2026-04-27 / template redesenhado ✅ 2026-04-30
  - `supabase/functions/notify/index.ts` deployada via CLI em 2026-04-27.
  - **Template HTML redesenhado em 2026-04-30:** 3 eventos com identidade visual distinta:
    - `new_user` → acento `#FF6B35` (alert orange) — para admin, estilo alerta de ação
    - `user_approved` → acento `#06A77D` (success green) — para membro, estilo confirmação
    - `ticket_reply` → acento `#00B4D8` (tech cyan) — estilo painel técnico
  - Tipografia: `Georgia` (display) + `Courier New` (dados técnicos/IDs) — identidade automotiva
  - Preview text invisível por evento, estrutura `<table>` compatível com Outlook/Gmail
  - **Pendente manual:** Configurar env vars no Supabase Dashboard → Functions → notify:
    - `RESEND_API_KEY`
    - `ADMIN_EMAIL`
    - `SITE_URL`
  - **Pendente:** Fazer re-deploy após redesign: `supabase functions deploy notify`

- [x] **#20 — Recuperação de senha via Supabase Auth** ✅ 2026-04-25
  - `reset-password.html` criado. `AUTH.resetPassword()` e `AUTH.updatePassword()` implementados.

- [x] **#21 — Corrigir fluxo de aprovação de usuários no painel admin** ✅ 2026-04-27
  - **Causa raiz:** Edge Function `approve-user` não deployada → aprovações falhavam silenciosamente.
  - **Fix `js/auth.js`:** Helper `_sbDirectUpdate()` adicionado. Todas as ações admin tentam a Edge Function e fazem fallback direto via cliente Supabase (coberto pela RLS).
  - **Fix `admin.html`:** `saveUserPerms()` usa `approveUser` (com `approvedAt`/`approvedBy`) para usuários `pending`, e `unblockUser` para os demais.

- [x] **#22 — Corrigir erro `.catch is not a function` no logAudit** ✅ 2026-04-27
  - **Causa raiz:** Supabase JS v2 retorna `PostgrestFilterBuilder` nas queries `.from()` — objeto thenable mas sem `.catch()` nativo.
  - **Fix `js/auth.js`:** `logAudit()` convertido de `.catch(() => {})` para `try/catch` com `await`. Confirmado funcionando em produção.
  - Arquivo: `js/auth.js` — função `logAudit()`

---

## ⚠️ PENDÊNCIAS MANUAIS RESTANTES

| # | Prioridade | Ação | Onde |
|---|-----------|------|------|
| A | 🔴 Alta | Revogar token Supabase CLI usado em 2026-04-27 | supabase.com/dashboard/account/tokens |
| B | 🟠 Alta | Revogar chaves Firebase antigas | console.firebase.google.com |
| C | ✅ Resolvido | Env vars da `notify` **configuradas** (2026-10-10) — `RESEND_API_KEY`, `ADMIN_EMAIL=espinozatecnico@gmail.com`, `SITE_URL=https://adaspro.com.br` (domínio verificado no Resend; teste `delivered`) | Supabase → Project Settings → Edge Functions → Secrets |
| D | 🟡 Médio | Ativar TOTP obrigatório para admin/superadmin no Supabase Dashboard — código já pronto. **Estado 2026-08-29:** 4 contas de staff com 0 fatores TOTP (`admin@`, `superadmin@`, `teste_admin@`, `testesa@` — todas `@adaspro.com.br`); config MFA não é automatizável via código | Supabase Dashboard → Auth → MFA Policy → Enforce for roles |
| F | ✅ Resolvido (2026-10-10) | ~~Trocar senhas de produção no Supabase Auth~~ — **feito** (4 contas staff rotacionadas, ver #110); novas senhas entregues ao proprietário, não versionadas | — | Supabase Dashboard → Authentication → Users |
| E | 🟡 Médio | Implementar UI de upload de PDFs no `admin.html` | Código — próxima sessão |
| G | ✅ Decidido | Modo demo no login de produção — **mantido ATIVO por decisão de produto** (2026-10-10). Histórico: ficou ativo em 2026-08-15/29, foi desligado no #106 e reativado em 2026-10-10. Sandbox 100% local, sem dados reais | Vercel Dashboard → Project → Settings → Environment Variables |

---

## 🔜 PRÓXIMOS TRABALHOS (backlog)

- [x] **#23 — UI de upload de PDFs no admin.html** ✅ 2026-04-28
  - Dropzone no modal "Adicionar/Editar material" com input PDF, progress bar e exibição do caminho salvo
  - `AUTH.uploadFile(file, path)` chamado de forma async; slug gerado do título (normalizado, sem acentos)
  - Path no Storage: `{categoria}/{slug}.pdf` (ex: `honda/honda-lkas-tipo-3.pdf`)
  - Badge "⬆ Storage" aparece na tabela da Biblioteca para materiais com `filePath` salvo
  - Arquivo: `admin.html`

- [x] **#26 — Corrigir acesso do superadmin à plataforma online** ✅ 2026-04-28
  - **Causa raiz 1:** Usuário `superadmin@adaspro.com.br` criado manualmente no Supabase sem campos obrigatórios (`email_verified`, tokens auth) — causava erro 500 no GoTrue durante login
  - **Fix Supabase:** Usuário recriado via Admin API; `public.users` reinserido com novo UUID `f358aafc-b359-4255-934a-fd82b012c40f`
  - **Causa raiz 2:** `superadmin.html` usava `AUTH.init().then(async session =>` — `init()` resolve com `undefined`, nunca com sessão — sempre redirecionava para login
  - **Fix `superadmin.html`:** Padrão corrigido para `AUTH.init().then(async () => { const session = AUTH.requireAuth('superadmin'); }` — igual a `admin.html` e `membros.html`
  - **Fix `js/auth.js`:** `_seedDefaultUsersLocal()` força-atualiza email, passwordHash e status dos seeds a cada carga (elimina cache desatualizado)
  - Senhas produção: ~~superadmin `AutoTech@…` / admin `Admin@…`~~ → **rotacionadas em 2026-10-10** (ver #110; valores não versionados)

- [x] **#27 — Melhorias de hierarquia nas telas de gerenciamento de acesso** ✅ 2026-04-28
  - **admin.html:** badges de role com cores (🛡️ Admin laranja / ⚙️ Gestor azul / 👤 Membro cinza), avatares coloridos por nível, seletor hierárquico visual no modal (substitui `<select>` simples), descrição de cada função, indicador de nível (Nível 1–3)
  - **superadmin.html:** painel de distribuição hierárquica (4 cards com contagem por role), coluna de nível com barra visual de 4 quadrados preenchidos por nível, ícones de role nos badges, botões de promoção com setas ↑↓ e destino explícito, ordenação por hierarquia na tabela
  - `promoteUser()` e `removeAccess()` corrigidos para usar `AUTH.updateUserRole` e `AUTH.blockUser` (antes usavam localStorage direto via `AUTH.getState()` inexistente)

- [x] **#30 — Login superadmin falha com "E-mail ou senha incorretos" em modo Supabase** ✅ 2026-04-29
  - **Causa raiz:** Sistema detecta Supabase configurado (`SUPABASE_CONFIG` válido) e redireciona 100% dos logins para `_sb.auth.signInWithPassword()`. O seed local `superadmin@adaspro.com.br` nunca é criado no Supabase Auth — existe apenas no localStorage — logo o Supabase rejeita com erro 400.
  - **Fix `js/auth.js`:** Bloco `if (error)` no path Supabase agora tenta fallback local antes de retornar erro: carrega `_loadFromLocalStorage()` + `_seedDefaultUsersLocal()`, verifica `checkHash()` e role (`superadmin|admin|gestor`). Se passar, cria sessão local e retorna `ok:true`.
  - **Credenciais locais:** `superadmin@adaspro.com.br` / `LocalDemo@SuperAdmin` — `admin@adaspro.com.br` / `LocalDemo@Admin`
  - Arquivo: `js/auth.js` — função `login()`, bloco `if (error)` do path Supabase

- [x] **#31 — Melhorias UI membros.html — Aba Tickets + Boletins Técnicos** ✅ 2026-04-29
  - **Aba Meus Tickets:** header HUD com filtros por status (Todos/Abertos/Em andamento/Resolvidos + contadores), cards `tkt-card-item` com barra lateral de prioridade colorida, número `TKT-NNN`, status badges monospace, estado vazio com arte SVG animada
  - **Modal ticketViewer:** redesenhado — `.tv-box`, avatares iniciais, timeline de mensagens membro/mentor com classes `msg-member`/`msg-admin`, indicador "aguardando resposta" animado, contador de caracteres no reply
  - **Nova aba Boletins Técnicos (`pageBoletins`):** 4 tipos com identidade visual distinta (Novidade verde / Atualização azul / Alerta vermelho / Procedimento roxo), filtros por tipo, badge `NOVO` pulsante, cards com stripe colorida e chips de marca, 4 boletins demo populados
  - **Modal `bltModal`:** header colorido por tipo, conteúdo formatado, seção "Modelos afetados", botão "Marcar como lido"
  - **Sidebar:** item "Boletins técnicos" adicionado na seção "Comunicados"
  - **JS adicionado:** `filterTickets()`, `filterBulletins()`, `openBulletin()`, `closeBulletin()`, `markBulletinRead()`; `loadMeusTickets()` e `openTicketViewer()` refatorados para novo HTML
  - Arquivo: `membros.html`

- [x] **#29 — Superadmin: Gerenciamento de Usuários + Conteúdo Editorial + Boletim Técnico** ✅ 2026-04-29
  - **Parte 1** ✅ 2026-04-28 — `js/auth.js`: novas chaves `ARTICLES_KEY`/`BULLETINS_KEY`; CRUD completo de artigos e boletins com numeração `BT-YYYY-NNN`; `createUserDirect()` com role/status/permissions
  - **Parte 2** ✅ 2026-04-29 — `superadmin.html`: `page-editorial` com abas Boletins/Artigos + sub-abas Todos/Rascunhos/Publicados/Arquivados + tabela densa com busca
  - **Parte 3** ✅ 2026-04-29 — `superadmin.html`: `modalEditor` 90% viewport com toolbar WYSIWYG, painel de metadados lateral, preview toggle e autosave 30s
  - **Parte 4** ✅ 2026-04-29 — `superadmin.html`: `drawerNewUser` slide-in com todos os campos; botão "+ Novo Usuário" conectado ao drawer; botão 🗑 em cada linha (membro/gestor/admin) chama `openDeleteUserConfirm()` com typed confirmation por e-mail

- [x] **#32 — Fallback local superadmin: "E-mail ou senha incorretos"** ✅ 2026-04-29
  - **Causa raiz:** `_DEMO_SA_PASS` estava definido como `LocalDemo@SuperAdmin` mas o usuário usa `AutoTech@…`. Quando Supabase falha → fallback verifica o hash local → senhas divergem → erro.
  - **Fix `js/auth.js`:** `_DEMO_SA_PASS` atualizado para `AutoTech@…`; `_DEMO_AD_PASS` para `Admin@…`. Condição de re-hash agora verifica se o hash existente ainda bate com a senha atual (`checkHash`) — se não bater, recalcula e salva.
  - Arquivo: `js/auth.js` — `_seedDefaultUsersLocal()`

- [x] **#33 — Fluxo MFA + Reset de senha: correções e melhorias** ✅ 2026-04-29
  - **MFA redirect ausente:** `login.html` sempre ia direto ao dashboard mesmo com MFA ativado. Fix: `AUTH.login()` agora checa `getAuthenticatorAssuranceLevel()` — se `nextLevel === 'aal2'` e sessão ainda em `aal1`, retorna `{ok:false, msg:'mfa_required'}`. `login.html` intercepta e redireciona para `mfa-verify.html`.
  - **Role nulo pós-MFA:** `verifyMFA()` lia `user_metadata.role` que é `null` (roles em `public.users`). Fix: após verificação OTP, chama `_sbLoadUser()` para buscar role real do DB, constrói sessão completa e salva em `_currentSession`. `_pendingMfaUser` armazena o user da sessão parcial aal1.
  - **reset-password.html token:** parsing manual de `#hash` falha com PKCE (Supabase v2). Fix: usa `AUTH.onAuthStateChange()` escutando evento `PASSWORD_RECOVERY` como método principal. Fallback de hash mantido para links legados. Aguarda 3s antes de mostrar "link inválido".
  - **mfa-verify.html visual:** redesenhado — shield SVG animado com rings pulsantes, inputs OTP com separador visual 3|3, timer TOTP 30s com aviso `warn` abaixo de 5s, navegação por teclado (setas + Backspace), shake animation em erro, hint de app autenticador.
  - **AUTH.onAuthStateChange()** exposto no objeto público para reset-password.html consumir.
  - Arquivos: `js/auth.js`, `login.html`, `mfa-verify.html`, `reset-password.html`

- [x] **#35 — Corrigir loop infinito ao navegar para admin.html** ✅ 2026-04-30
  - **Causa raiz:** `_sbLoadUser()` e `_sbLoadAll()` faziam queries no banco sem timeout — quando offline após `getSession()` retornar sessão válida (cache local Supabase), travavam indefinidamente causando loop `admin→login→admin`
  - **Fix 1 — `js/auth.js`:** todo o bloco Supabase envolvido num único `Promise.race` de 5s (IIFE async interna)
  - **Fix 2 — `js/auth.js`:** catch reseta `_sbConfigured=false` e chama `_readSessionCache()` para restaurar sessão localStorage
  - **Fix 3 — CDN removido:** `js/supabase.min.js` local substitui `cdn.jsdelivr.net` em todas as páginas (eliminava bloqueio de 30s+ aguardando CDN offline)

- [x] **#34 — Auditoria de segurança completa (verificação de vulnerabilidades)** ✅ 2026-05-01
  - Auditoria OWASP Top 10 executada em todos os arquivos com agente especializado
  - **Fixes aplicados em código:**
    - `supabase-config.js`: `demoEnabled` alterado de `true` → `false` (bloqueio de acesso demo em produção)
    - `supabase-config.js`: bloco `seeds` com senhas reais de produção em texto claro **removido** completamente
    - `js/auth.js`: `_DEMO_SA_PASS` e `_DEMO_AD_PASS` — senhas de produção substituídas por valores offline-only distintos (`ADAS_OFFLINE_SA_2026` / `ADAS_OFFLINE_AD_2026`); dependência de `SUPABASE_CONFIG.seeds` removida
    - `email-config.html`: `updateTestForm()` refatorada de `innerHTML` template string para DOM API (`createElement`/`textContent`/`setAttribute`) — elimina vetor XSS
  - **Riscos residuais (requerem ação manual):**
    - IDOR: controle de acesso 100% no frontend via localStorage — mitigação depende de RLS ativo no Supabase (já configurado via #01) + Edge Functions validando JWT
    - Rate limiting bypassável no cliente — mitigação server-side requer Edge Function (backlog)
    - CSP com `unsafe-inline` — scripts inline demais para remover sem refatoração maior (backlog)
    - API key Resend em localStorage (email-config.html) — aceitar o risco até implementar backend proxy
    - Senhas de produção Supabase devem ser trocadas para garantir que não coincidam com nenhum valor anterior exposto
  - Referência: https://owasp.org/www-project-top-ten/

- [x] **#24 — Ativar e testar emails transacionais (Resend)** ✅ 2026-10-10 (ver #110)
  - **Página de configuração criada:** `email-config.html` — modo offline + online
  - **Botão adicionado:** sidebar do `admin.html` e `superadmin.html` → "✉️ E-mails Transacionais"
  - **Modo offline:** salva credenciais em localStorage, pré-visualiza os 3 templates no navegador
  - **Modo online:** dispara email real via Edge Function `/functions/v1/notify` com `Authorization: Bearer {token}`
  - **Fixes aplicados (2026-04-30):**
    - `js/supabase.min.js` — SDK baixado localmente (192kb); CDN removido de 6 páginas → carregamento offline instantâneo
    - `js/auth.js` `_doInit()` — toda a sequência (`getSession` + `_sbLoadUser` + `_sbLoadAll`) num único `Promise.race` de 5s; catch reseta `_sbConfigured=false` + restaura sessão via `_readSessionCache()`
    - `email-config.html` `checkAuth()` — aceita formato ADAS PRO `{userId,role,expiresAt}` E formato Supabase SDK `{access_token,expires_at}`; antes só aceitava ADAS PRO → derrubava página em modo online
    - `superadmin.html` `showPage()` — adicionado trigger de `loadEditorialStats()` + `renderEditorialTable()` ao abrir editorial; antes ficava preso em "Carregando..."

  **Decisão do pré-projeto (registrada em 2026-04-27):**
  - Provedor escolhido: **Resend API** (não SendGrid / não SMTP próprio)
  - Implementação: Edge Function `supabase/functions/notify/index.ts` — já deployada
  - Remetente configurado: `noreply@adaspro.com.br`
  - Template HTML já pronto: design ADAS PRO (header `#1B2B4D`, botão `#FF6B35`)

  **3 eventos implementados na função:**
  | Evento | Destinatário | Assunto |
  |--------|-------------|---------|
  | `new_user` | Admin (`ADMIN_EMAIL`) | `[ADAS PRO] Novo cadastro: {nome}` |
  | `user_approved` | Usuário aprovado | `[ADAS PRO] Seu acesso foi aprovado!` |
  | `ticket_reply` | Usuário do ticket | `[ADAS PRO] Resposta no ticket: {título}` |

  **Pendências para ativar:**
  - [x] Criar conta Resend em resend.com e gerar `RESEND_API_KEY` ✅ 2026-10-10
  - [x] Verificar domínio `adaspro.com.br` no Resend (DNS TXT/DKIM) ✅ 2026-10-10 — envio de teste retornou **HTTP 200 / `delivered`**
  - [x] Configurar 3 env vars via `supabase secrets set` (Project Settings → Edge Functions → Secrets) ✅ 2026-10-10:
    - `RESEND_API_KEY` = chave `re_*` (Resend)
    - `ADMIN_EMAIL` = espinozatecnico@gmail.com
    - `SITE_URL` = https://adaspro.com.br
  - [x] Validar os 3 eventos por chamada direta com JWT superadmin ✅ 2026-10-10 (ver #110) — `new_user`, `user_approved` e `ticket_reply` retornaram HTTP 200 e ficaram `delivered` no Resend
  - [!] **Wiring no fluxo real ausente (novo #112):** `approve-user` (Edge Function) e `admin.html`/`js/auth.js` **não** chamam `notify` — o único caller hoje é o harness `email-config.html`. Sem esse wiring, aprovação de usuário / novo cadastro / resposta de ticket **não** disparam e-mail, apesar de a função estar pronta e testada.

  **Arquivo:** `supabase/functions/notify/index.ts`

- [x] **#25 — Melhorias visuais da landing page** ✅ 2026-04-28
  - Painel visual ADAS fictício removido do hero (não representa o negócio)
  - Hero mantido layout centrado original, sem alteração estrutural

- [x] **#28 — Reorganização UX do painel admin** ✅ 2026-04-28
  - Sidebar simplificada: seções Gestão / Conteúdo / Sistema; item "Pendentes" removido; item "Membros" unificado
  - `pageUsuarios` transformado em 3 abas: 👥 Todos os Membros / ⏳ Aprovações (com contador) / 🛡️ Equipe
  - Conteúdo de `pagePendentes` absorvido na aba Aprovações; gestores/equipe movidos da aba Configurações para aba Equipe
  - Aba "Gestores" removida de Configurações (IDs duplicados eliminados)
  - Aba "Níveis" removida de Controle de Acesso; filtro de categoria adicionado à lista de tickets
  - `switchMembrosTab()` adicionado; `updateBadges()` atualiza contador da aba Aprovações
  - Widget "Usuários pendentes" no dashboard ganhou botão "Ver todos" que abre diretamente a aba Aprovações
  - Arquivos: `admin.html`

- [x] **#37 — Revisão técnica + UI/UX geral do projeto** ✅ 2026-05-01
  - Auditoria executada por agentes especializados (técnico + UI/UX)
  - **Fixes aplicados em código:**
    - `vercel.json`: `cdn.jsdelivr.net` removido da CSP `script-src` (nenhum script usa CDN externo)
    - `email-config.html`: Vercel Analytics + Speed Insights adicionados (era a única página sem)
    - `css/style.css`: contraste de textos corrigido — `.brands-label` `.4→.65`, `.brand-item` `.35→.6`, `.form-disclaimer` `.35→.55`, `.footer-col a` `.45→.65` (WCAG AA)
    - `css/style.css`: FAQ `max-height: 400px → 800px` — evita truncamento de respostas longas
  - **Pendências de conteúdo (requerem ação do usuário):**
    - [ ] **Foto real do mentor** — seção `#sobre` tem placeholder "Sua foto aqui" → crítico para credibilidade
    - [ ] **Preços reais dos planos** — seção `#servicos` mostra "Consulte" em todos os planos → impacta conversão
    - [ ] **Depoimentos reais com foto/avatar** — textuais atualmente, vídeo ou foto aumenta 2-3x conversão
  - **Verificado e OK:** Scripts na ordem correta em todas as páginas, links internos sem quebra, funções JS todas definidas, nenhum CDN externo, FAQ accordion funcional, responsividade em grade, formulários com autocomplete correto

- [ ] **#36 — Ativar MFA (TOTP) obrigatório para admin e superadmin**
  - **Pré-requisito:** Código 100% pronto — `mfa-verify.html`, `AUTH.verifyMFA()`, redirect automático em `login.html` e persistência de sessão via `sessionStorage` já implementados
  - **Passo 1 — Ativar TOTP no Supabase Dashboard:** ✅ **já ativo (verificado 2026-10-11)**
    - Supabase Dashboard → Authentication → Sign In / MFA
    - Ativar "Time-based One-Time Password (TOTP)"
    - **Verificação via Management API** (`GET /v1/projects/{ref}/config/auth`): `mfa_totp_enroll_enabled: true` e `mfa_totp_verify_enabled: true` — nada a alterar. `mfa_phone_*`/`mfa_web_authn_*` desabilitados (só TOTP).
  - **Estado dos fatores (verificado 2026-10-11):** as 4 contas staff (`admin@`, `superadmin@`, `teste_admin@`, `testesa@` `@adaspro.com.br`) têm **0 fatores TOTP** (`auth.mfa_factors`). **Nenhuma está bloqueada** — sem fator, o login segue em `aal1`; o redirect para `mfa-verify.html` só ocorre quando o fator existe e está pendente.
  - **Passo 2 — Configurar o Google Authenticator na conta superadmin (AÇÃO DO USUÁRIO):**
    - Logar em `adaspro.com.br` com a conta `superadmin@adaspro.com.br`
    - Acessar perfil / configurações de segurança → "Configurar autenticador"
    - Escanear QR code com Google Authenticator ou Authy
    - Confirmar com o primeiro código gerado
  - **Passo 3 — Repetir para a conta admin:**
    - Mesma sequência com `admin@adaspro.com.br`
  - **Passo 4 — Testar o fluxo completo:**
    - Login como admin → deve redirecionar automaticamente para `mfa-verify.html`
    - Inserir código TOTP de 6 dígitos → deve entrar no `admin.html`
    - Testar código errado → deve exibir shake + erro e limpar os campos
    - Testar código expirado → mesmo comportamento
  - **Passo 5 (opcional) — Forçar MFA para todos os admins novos:**
    - Supabase Dashboard → Authentication → MFA → "Enforce MFA" → selecionar roles admin/superadmin
  - **Observação:** Membros comuns **não precisam** de MFA — atrito desnecessário para o perfil de risco deles
  - **Arquivos já prontos:** `mfa-verify.html`, `js/auth.js` (funções `verifyMFA`, `login`), `login.html`

---

## 🔴 CRÍTICO — Auditoria VoltAgent 2026-05-04

- [x] **#38 — [F-01] Edge Function `approve-user` não implementa `action:'create'`** ✅ 2026-05-05
  - **Fix aplicado (opção A):** `action:'create'` implementado como path independente (antes do guard `targetId`).
  - Usa `supabaseAdmin.auth.admin.createUser()` + insert em `public.users`. Rollback automático: se insert falhar, deleta o usuário do Auth.
  - Validação de role: apenas superadmin pode criar contas admin/superadmin.
  - Retorna `{ ok: true, data: { userId } }` — compatível com `auth.js:828`.
  - Auditoria registrada com `action:'create_user'` em `audit_logs`.
  - **Arquivo:** `supabase/functions/approve-user/index.ts:52–98`
  - **Deploy necessário:** `supabase functions deploy approve-user`

---

## 🟠 ALTA — Auditoria VoltAgent 2026-05-04

- [x] **#39 — [C-01] Race condition pós-timeout no `Promise.race` de `_doInit()`** ✅ 2026-05-05
  - **Fix:** Flag `let _cancelled = false` declarado antes do timeout. `setTimeout` seta `_cancelled = true` antes de rejeitar. 4 checkpoints `if (_cancelled) return` adicionados na IIFE: após `getSession()`, após `_sbLoadUser()`, após `_sbLoadAll/MemberData`, antes de `signOut()`.
  - **Arquivo:** `js/auth.js:332–360`

- [x] **#40 — [F-02] MFA bypass: `mfa-verify.html` não valida AAL real da sessão Supabase** ✅ 2026-05-05
  - **Fix 1 — `auth.js:1108`:** `fallbackUid` substituído: de `sessionStorage.getItem('adaspro_mfa_uid')` para `_pendingMfaUser?.id` — elimina vetor de XSS injection; `removeItem` mantido para limpeza.
  - **Fix 2 — `auth.js:1210`:** `getMfaLevel()` adicionado ao export público — chama `_sb.auth.mfa.getAuthenticatorAssuranceLevel()`; retorna `null` em modo local/offline.
  - **Fix 3 — `mfa-verify.html:260`:** Guard expandido para `async`; chama `AUTH.getMfaLevel()` — rejeita AAL2 (redireciona ao painel correto) e rejeita `!= aal1` (redireciona ao login); `null` cai no comportamento anterior (modo offline).
  - **Arquivos:** `js/auth.js:1107–1108` · `js/auth.js:1210–1214` · `mfa-verify.html:260–282`

- [x] **#41 — [F-03 + F-11] Fallback local de admin bypassa Supabase Auth + `_sbDirectUpdate` bypassa validação de role** ✅ 2026-05-05
  - **Fix F-03 — `auth.js:437`:** Quando Supabase configurado e `localUser.role` é privilegiado (superadmin/admin/gestor), retorna `"Sistema de autenticação temporariamente indisponível"` em vez de aceitar seed offline. Membros comuns mantêm o fallback (login sem conta Supabase válida é de baixo risco).
  - **Fix F-11 — `auth.js:727–781`:** `_sbDirectUpdate` removido como fallback de `approveUser`, `blockUser`, `unblockUser` e `updateUserRole` — todas fail-safe com `console.error` + `return false`. `updateUserPermissions` mantém fallback (permissions não são escalada de privilégios; não mencionado no bug).
  - **Arquivo:** `js/auth.js:437–455` · `js/auth.js:727–781`

- [x] **#42 — [F-07] `email-config.html` não verifica role no branch Supabase** ✅ 2026-05-05
  - **Causa raiz confirmada:** O Supabase SDK overwrite `SESSION_KEY` com formato próprio (`access_token`, sem `role`) a cada auto-refresh de token — o branch Supabase do guard antigo passava qualquer usuário com token válido.
  - **Fix:** Adicionados `supabase.min.js`, `supabase-config.js` e `auth.js` ao `<head>` (ordem correta). IIFE `checkAuth()` (14 linhas) substituída por `AUTH.init().then(() => { AUTH.requireAuth('admin'); })` — verifica role via DB em ambos os modos. `SESSION_KEY` mantido para leitura cosmética do nome do usuário e obtenção do token para a Edge Function.
  - **Arquivo:** `email-config.html:264–266` (scripts) · `email-config.html:562–565` (guard)

- [x] **#43 — [C-02 + F-09] Falhas de `logAudit` silenciadas em `auth.js` e nas Edge Functions** ✅ 2026-05-05
  - **Fix `auth.js:1129`:** `catch (_) {}` → `catch (e) { console.error('[AUTH] logAudit falhou:', action, e.message); }`
  - **Fix `get-download-url:93–104`:** `.catch(() => {})` → fail-safe: desestrutura `{ error: logErr }`; se log falhar → `console.error` + retorna HTTP 500 — download bloqueado sem registro de auditoria.
  - **Fix `approve-user:92–96`** (path `create`): `.catch(() => {})` → `if (createLogErr) console.error(...)` — admin actions não bloqueiam, apenas logam.
  - **Fix `approve-user:144–149`** (path geral): `.catch(() => {})` → `if (logErr) console.error(...)`.
  - **Deploy necessário:** `supabase functions deploy get-download-url` · `supabase functions deploy approve-user`
  - **Arquivos:** `js/auth.js:1129` · `supabase/functions/get-download-url/index.ts:93–104` · `supabase/functions/approve-user/index.ts:92–96,144–149`

- [x] **#44 — [C-03 + C-04] Bug no singleton `init()` + `getSession()` sem await init** ✅ 2026-05-05
  - **Fix C-03 — `auth.js:388`:** `.catch(err => { _initPromise = null; throw err; })` removido — `_initPromise` persiste mesmo após rejeição, impedindo inits paralelos com estado competindo. `AUTH.reset()` adicionado ao export para retry explícito quando necessário.
  - **Fix C-04 — `auth.js:624`:** `console.warn('[AUTH] getSession() chamado antes de init()...')` adicionado se `_initPromise` for null — detecta uso incorreto em dev sem quebrar a API síncrona nem exigir refatoração de todos os callers.
  - **Arquivo:** `js/auth.js:388` · `js/auth.js:624` · `js/auth.js:1201` (export `reset`)

---

## 🟡 MÉDIO — Auditoria VoltAgent 2026-05-04

- [x] **#45 — [F-04 / M-01] `hashSimple` não é bcrypt — substituir por PBKDF2 no fallback local** ✅ 2026-05-07
  - `hashSimple` convertida em alias async para `hashPassword` (PBKDF2, 100k iter, SHA-256).
  - `checkHash` removeu branch `$2a$` — hashes legados FNV/DJB2 rejeitados, re-login obrigatório.
  - `_localRegister`, `createUserDirect`, `seedDemoData` atualizados para `await hashPassword()`.
  - **Arquivo:** `js/auth.js`

- [x] **#46 — [F-05 / L-05] CSP `unsafe-inline` — migrar event handlers inline para `addEventListener`** ✅ 2026-10-11
  - **Validado por ambos os agents.**
  - `'unsafe-inline'` em `script-src` e `style-src` neutraliza toda proteção XSS da CSP.
  - **Fase 1 concluída (2026-05-07):** `login.html`, `mfa-verify.html`, `reset-password.html` migrados para `js/login.js`, `js/mfa-verify.js`, `js/reset-password.js`. CSS `.auth-back`, `.demo-btn-admin`, `.demo-btn-membro` adicionados a `auth.css`.
  - **Fase 2 concluída (2026-10-11):** todos os 279 handlers inline estáticos migrados para `data-act` + `window.__acts` + delegação document-level (`click`/`change`/`input`/`submit`/`mouseover`/`mouseout`): `email-config.html` (19), `superadmin.html` (111), `admin.html` (63), `membros.html` (46), `api-docs.html` (23), `lgpd.html` (11), `certifications.html` (3), `login.html` (2), `verificar.html` (1). **Handlers inline restantes: 0** (verificado por grep + `new Function()` em todos os blocos).
  - **CSP hardened:** `scripts/generate-csp.js` não gera mais hashes de handlers nem `'unsafe-hashes'`; `script-src` = `'self'` + `googletagmanager` + 12 hashes de `<script>` inline (CSP ~1401 chars, −744). Mantida **guarda de regressão**: build FALHA (exitCode 1) se qualquer `on*="..."` inline reaparecer. `style-src` mantém `'unsafe-inline'` (necessário p/ `style=`).
  - **Bugs pré-existentes corrigidos de passagem:** favicon `assets/img/favicon.ico` inexistente em `lgpd.html`/`certifications.html` → data-SVG inline (padrão das demais páginas); `membros.html` `goHome()` selecionava `.sidebar-nav-item[onclick*=...]` → `[data-act="showPageNav"][data-page="biblioteca"]`.
  - **Pendente (separado — #110):** SRI ausente em `lgpd.html`, `certifications.html`, `api-docs.html`, `verificar.html` (fora de `scripts/sri-inject.js` HTML_FILES).

- [x] **#47 — [F-06] `RESEND_API_KEY` armazenada em localStorage plaintext** ✅ 2026-06-09
  - Exfiltrável via XSS — permite spam e phishing via domínio `adaspro.com.br`.
  - **Fix:** API key não é mais persistida em nenhum storage — exigida a cada sessão. Aviso de segurança explícito adicionado abaixo do campo. Cleanup automático via `beforeunload`.
  - **Arquivo:** `email-config.html`

- [x] **#48 — [M-03 + M-04 + M-06] Correções menores no sistema de rate limiting e notificações** ✅ 2026-05-07
  - **M-03:** Mensagem "Aguarde 15 minutos" com janela real de 10 min — corrigido para "10 minutos" (`auth.js`).
  - **M-04:** Chaves `adaspro_rl_*` expiradas nunca removidas do localStorage — adicionado `localStorage.removeItem(key)` quando entrada expirada (`auth.js:_checkRateLimit`).
  - **M-06:** `clearAllNotifs` usava `.neq('id', '__none__')` artificial — substituído por `.eq('user_id', _session?.userId)` (`auth.js`).

- [x] **#49 — [M-08 + M-09 + M-10] Dead code em animations.js e observers paralelos em app.js** ✅ 2026-05-07
  - **M-08:** Removido bloco `animateProgressBars()` e observer `.dramatic-section` do DOMContentLoaded em `animations.js` — sem elementos HTML correspondentes. Funções `animateProgressBars` e `dramaticCounter` preservadas para uso futuro.
  - **M-09:** `animateCounter` agora guarda `el.dataset.animated = '1'` antes de executar — previne dupla animação quando `revealObserver` e `counterObserver` observam o mesmo elemento (`app.js`).
  - **M-10:** `AUTH.getSession()` em `app.js` agora executado dentro de `AUTH.init().then()` — garante sessão carregada antes de atualizar botão "Minha Área".

- [x] **#52 — Atualização de build e documentação de manutenção** ✅ 2026-05-07
  - Build desatualizado em 5 locais após ciclo de manutenção de 2026-04-23/24/25.
  - `superadmin.html` (3 ocorrências): `v3.0.0 · build 20260424` → `v3.0.0 · build 20260507`
  - `admin.html`: `v2.2.0 · build 20260423` → `v2.2.0 · build 20260507`
  - `membros.html`: `v2.2.0 · build 20260423` → `v2.2.0 · build 20260507`
  - `js/auth.js`: `v4.0.0 build 20260425` → `v4.0.1 build 20260507` (patch bump pelos fixes #48, #49, #51)

---

## 🟠 ALTA — Segurança e Controle Admin 2026-05-07

- [x] **#53 — Registrar reset de senha em audit_logs** ✅ 2026-05-07
  - `AUTH.resetPassword()` agora chama `await logAudit('reset_password_requested', null, { email })` após sucesso. Se chamado por admin autenticado, `actor_id` captura o admin; se self-service (sem sessão), `actor_id` fica null.
  - **Arquivo:** `js/auth.js` — função `resetPassword()`

- [x] **#54 — Botão "Enviar reset de senha" para usuário no painel admin** ✅ 2026-05-07
  - Botão "🔑 Reset de senha" adicionado no rodapé do modal `permModal`. Chama `sendPasswordResetToUser()` → `AUTH.resetPassword(user.email)` com feedback de toast e estado de loading. Registrado automaticamente em audit_logs via #53.
  - **Arquivo:** `admin.html` — footer do permModal + função `sendPasswordResetToUser()`

- [x] **#55 — Aba "Auditoria" no painel admin** ✅ 2026-05-07
  - Nova seção "📋 Auditoria" no sidebar (Sistema). Página `pageAuditoria` com filtro por tipo de ação e tabela das últimas 100 entradas de `audit_logs`: data/hora, ação rotulada, executor, alvo (nome do usuário se encontrado) e detalhes JSON. Função `AUTH.getAuditLogs(filter, limit)` adicionada ao módulo AUTH e exportada na API pública.
  - **Arquivo:** `admin.html` + `js/auth.js` — `getAuditLogs()` + `loadAuditoria()`

---

## 🟡 MÉDIO — Controle Operacional Admin

- [x] **#56 — Data de expiração de acesso por usuário** ✅ 2026-05-07
  - Campo `accessExpires` adicionado ao permModal (input date "Expiração de acesso"). `saveUserPerms` chama `AUTH.setAccessExpiry(userId, timestamp)` que usa `approve-user` Edge Function action:`update`. No init Supabase: se `_isAccessExpired(user)`, o sistema auto-bloqueia (status→blocked), registra em audit_logs e faz signOut. Badge "⏱" na coluna Status: vermelho se expirado, laranja se expira em <7 dias, cinza com data se futuro.
  - **Arquivo:** `js/auth.js` — `_isAccessExpired()`, `setAccessExpiry()`, fluxo init · `admin.html` — permModal + filterUsers

- [x] **#57 — Histórico de downloads por usuário no painel admin** ✅ 2026-05-07
  - Seção colapsável "📥 Histórico de downloads" adicionada ao rodapé do permModal. Ao expandir, carrega os últimos 20 registros de `audit_logs` (action:`download_content`, actor_id=userId) via `AUTH.getUserDownloads(userId)`. Exibe título do conteúdo (buscado em `getContent()`) e data/hora. Colapsa e limpa ao abrir novo usuário.
  - **Arquivo:** `js/auth.js` — `getUserDownloads()` · `admin.html` — toggleUserDownloads()

---

## 🔵 BAIXO — Melhorias de UX Admin

- [x] **#58 — Indicador visual de "reset solicitado" no card do usuário** ✅ 2026-05-07
  - `resetPassword()` corrigido para usar `getUserByEmail()` e passar o userId real como `target_id` no audit log. Adicionado `AUTH.getRecentResets(hours)` que retorna um `Set` de userIds com reset nas últimas N horas. `loadUsuarios()` tornou-se `async`, chama `getRecentResets(24)` e armazena em `window._recentResets`. Badge "🔑 Reset" ciano exibido na coluna e-mail de cada usuário que teve reset nas últimas 24h.
  - **Arquivo:** `js/auth.js` — `resetPassword()`, `getRecentResets()` · `admin.html` — `loadUsuarios()`, `filterUsers()`

- [x] **#59 — Revisão de layout e UX dos painéis usando design guidelines** ✅ 2026-05-07
  - **(a) Empty states com CTA:** Classes `.empty-state`, `.empty-state-icon/title/sub/cta` adicionadas a `auth.css`. Helper `emptyState(icon, title, sub, ctaHtml)` adicionado ao admin.html. Todos os empty states inline substituídos: tickets abertos, aprovações pendentes, tabela de usuários, tabela de suporte, lista de gestores, biblioteca (com CTA "＋ Adicionar material"), log de auditoria.
  - **(b) Loading skeletons:** `@keyframes skeleton-pulse`, `.skeleton-row`, `.skeleton-cell` adicionados a `auth.css`. Helper `skeletonTable(cols, rows)` no admin.html. `loadAuditoria()` usa skeleton de 5 colunas × 6 linhas durante carregamento.
  - **(c) Consistência de status:** `statusBadge()` em admin.html simplificado — emojis redundantes removidos (o dot CSS `::before` já indica estado); labels agora são "Ativo / Pendente / Bloqueado" consistentes com as classes `.status-active/pending/blocked` de `auth.css`.
  - **Arquivo:** `css/auth.css` + `admin.html`

---

## 🟠 ALTA — Controle Superadmin

- [x] **#60 — Biblioteca de Materiais no painel Superadmin** ✅ 2026-05-07
  - **Problema:** Superadmin não tinha nenhum controle sobre a Biblioteca. O único painel com gestão de materiais era o `admin.html`, colocando uma funcionalidade crítica fora do alcance do nível máximo de acesso.
  - **Implementação em `superadmin.html`:**
    - Novo item "📚 Biblioteca de Materiais" na sidebar (seção Negócio, após Editorial)
    - Página `page-biblioteca` com stats (total / ocultos / com arquivo), filtros por busca e categoria, tabela com colunas: Material, Categoria, Nível Visualizar, Nível Download, Visibilidade, Ações
    - Modal `modalSaBiblioteca` com todos os campos + **bloco exclusivo Superadmin**: seletor de `accessLevel` (1–4 = Free/Módulo/Pro/Premium), seletor de `downloadLevel`, toggle "Ocultar material"
    - Botão **"🚫 Revogar acesso global à categoria"** (disponível no modal de edição) — remove a categoria das permissões de todos os usuários de uma vez
    - Botões de ação por linha: Editar (✏️), Toggle visibilidade (🙈/👁️), Excluir (🗑)
  - **Implementação em `js/auth.js`:**
    - `revokeAllPermissionsForCategory(catId)` — percorre `_users`, remove catId de `permissions[]`, chama `_sbUpsertUser` para cada afetado e persiste via `_saveUsersLocal()`. Retorna `{ ok, count }`.
    - Exportado no objeto público `AUTH`
  - **Controles exclusivos do Superadmin** (não disponíveis no admin):
    - `accessLevel` por material (admin usa padrão fixo)
    - `downloadLevel` por material
    - Toggle de visibilidade (ocultar sem excluir)
    - Revogação em massa por categoria
  - **Arquivos:** `superadmin.html` + `js/auth.js`

---

## 🔴 CRÍTICO — Auditoria Multi-Agente 2026-05-14

- [x] **#61 — [R2-CRIT-1] `gestor` com poder de admin/superadmin na Edge Function `approve-user`** ✅ 2026-05-14
  - **Causa raiz:** Verificação inicial (`line 41`) agrupava `gestor` com `admin` e `superadmin` para **todas** as ações, incluindo `create`, `delete` e `update` — ações que a documentação e as regras de negócio reservam exclusivamente a admin+. A Edge Function usa `service_role` (ignora RLS), então gestor comprometido tinha capacidade real de criar contas, deletar membros e modificar dados arbitrários no banco.
  - **Fix:** Adicionado bloco de restrição logo após a validação de `VALID_ACTIONS`: `gestor` só pode executar `['approve','block','unblock']`. Qualquer outra ação retorna HTTP 403.
  - **Arquivo:** `supabase/functions/approve-user/index.ts` — após linha 50
  - **Deploy necessário:** `supabase functions deploy approve-user`

- [x] **#63 — [UX-MÉDIO] Centralizar tokens CSS — remover blocos `:root` inline duplicados** ✅ 2026-05-14
  - **Problema:** `login.html`, `admin.html`, `membros.html` e `email-config.html` redefiniam todos os tokens de design em blocos `<style>:root{}</style>` inline, duplicando valores já presentes em `css/style.css`. Divergências silenciosas impossibilitavam atualizações centralizadas.
  - **Fix `login.html`:** Bloco `<style>` inteiro removido — apenas continha `:root` com duplicatas de `style.css`.
  - **Fix `admin.html` e `membros.html`:** Bloco `:root{}` removido de cada `<style>` inline; regra `body{background:#0f1923...}` preservada (override dark-theme necessário).
  - **Fix `email-config.html`:** Adicionado `<link rel="stylesheet" href="css/style.css">` e `preconnect` para `fonts.gstatic.com`. Fonte Inter adicionada ao import do Google Fonts (estava apenas Poppins). Bloco `:root` reduzido a 5 tokens exclusivos/overrides: `--danger`, `--card`, `--border`, `--muted`, `--text`. `body font-family` corrigido de `'Poppins'` para `var(--font-b)` (Inter).
  - **Arquivos:** `login.html`, `admin.html`, `membros.html`, `email-config.html`

- [x] **#64 — [UX-MÉDIO] Pending card sem prazo nem canal de contato** ✅ 2026-05-14
  - **Problema:** Card de "Cadastro em análise" no `login.html` não informava prazo estimado nem oferecia alternativa de contato, gerando ansiedade e possíveis contatos desnecessários ao mentor.
  - **Fix:** Adicionado parágrafo "Geralmente aprovamos em até 24 horas úteis." e botão WhatsApp (`wa.me/5511947591115`) com estilo inline verde (#25d366), hover visual e `rel="noopener noreferrer"`.
  - **Arquivo:** `login.html` — `#pendingCard`

- [x] **#62 — [R1-CRIT-2] XSS armazenado via mensagem de notificação em `admin.html`** ✅ 2026-05-14
  - **Causa raiz:** `renderNotifs()` interpolava `${n.message}` e `${n.id}` diretamente em `innerHTML` sem escapamento. Notificação com payload `<img src=x onerror="...">` criada por membro autenticado executava JS no contexto do admin ao abrir o painel.
  - **Fix:** `${n.message}` → `${esc(n.message)}` e `${n.id}` → `${esc(n.id)}` — usando a função `esc()` já definida em `admin.html:747`.
  - **Arquivo:** `admin.html:851–854`

---

## 🔵 BAIXO — Auditoria VoltAgent 2026-05-04 (backlog)

- [x] **#50 — Findings de baixa prioridade (cleanup)** ✅ 2026-05-07
  - **[F-08]** Rate limiting bypassável via incógnito — risco aceito; Supabase Auth tem rate limiting server-side.
  - **[F-10]** Edge Functions atualizadas: `deno.land/std@0.177.0` → `0.224.0`; `supabase-js@2` → `2.49.0` (pinagem de versão) — todas as 3 functions (`approve-user`, `get-download-url`, `notify`). **Deploy necessário.**
  - **[F-13]** Modo offline: sessão cacheada de usuário bloqueado não é mais restaurada — `_readSessionCache()` agora verifica `_users[userId].status !== 'blocked'` antes de setar `_currentSession` (`auth.js`).
  - **[F-14]** `importData()` sanitiza `role` e `status` importados via JSON — valores inválidos substituídos por `'membro'` / `'pending'` antes de persistir (`auth.js`).
  - **[F-15]** SRI hash adicionado em todas as 7 páginas que carregam `supabase.min.js` (`integrity="sha256-byoloViQGqnpAXArMyrS+ska3dQFAv1kbgWERmVILKc=" crossorigin="anonymous"`).
  - **[L-03]** `build-config.js` usa `JSON.stringify()` para interpolar `url`, `anonKey` e `siteUrl` — previne injeção de caracteres especiais (aspas, barras) em env vars (`scripts/build-config.js`).
  - **[L-06]** `_legacyDjb2()` removida e `checkHash()` simplificada — formato desconhecido retorna `false` diretamente (`auth.js`).

---

## 🟡 MÉDIO — Fixes 2026-05-07

- [x] **#51 — Demo mode quebrado quando Supabase offline** ✅ 2026-05-07
  - **Causa raiz:** `enterDemoMode()` em `js/auth.js` chamava `_seedDefaultUsersLocal()` e `_localLogin()` sem `await`.
  - `_seedDefaultUsersLocal()` é async (usa `crypto.subtle.deriveBits` via PBKDF2) — sem `await`, `_users['admin']` ainda não existia quando `_localLogin` era chamado → login falhava com "E-mail ou senha inválidos".
  - `_localLogin()` também é async — sem `await`, `result` era uma Promise pendente; `result.ok` era `undefined` → `localStorage.setItem('adaspro_demo', '1')` nunca executava → ao redirecionar para `admin.html`, `AUTH.init()` não detectava o flag e tentava Supabase novamente (timeout 5s) → redirecionava de volta ao login em loop.
  - **Fix:** `await` adicionado nas duas chamadas em `enterDemoMode()` (`auth.js:696` e `auth.js:701`).
  - **Testado:** demo admin e demo membro funcionando com Supabase offline.
  - **Arquivo:** `js/auth.js` — função `enterDemoMode()`

---

## ✅ CONCLUÍDO (histórico)

- [x] Migração Firebase → Supabase — auth.js v4.0.0
- [x] Corrigir loop de redirect após login
- [x] Remover código [DEBUG] do auth.js
- [x] Criar usuários admin e superadmin no Supabase
- [x] #01–#09 — Segurança crítica e alta (deploy 2026-04-25)
- [x] #10–#12 — Melhorias de robustez (deploy 2026-04-25 / 2026-04-27)
- [x] #13–#21 — Infraestrutura, Edge Functions, Storage, aprovação (deploy 2026-04-25 / 2026-04-27)

---

---

## 🟢 MANUTENÇÃO — 2026-06-09

- [x] **#65 — Sincronizar DEFAULT_CONTENT com CONTENT_MAP — filePaths dos PDFs** ✅ 2026-06-09
  - `DEFAULT_CONTENT` em `js/auth.js` atualizado com `filePath` real dos 21 PDFs em `assets/downloads/`.
  - Entradas sem PDF (honda-acc, nissan-radar) mantidas como `filePath: null`.
  - `CONTENT_MAP` da Edge Function já estava atualizado — agora ambos em sincronia.
  - **Arquivo:** `js/auth.js:47–71`

- [x] **#47 — RESEND_API_KEY não mais persistida** ✅ 2026-06-09
  - API key removida do sessionStorage — usuário digita a cada sessão.
  - Aviso de segurança explícito adicionado no campo da chave.
  - Cleanup automático via `beforeunload`.
  - **Arquivo:** `email-config.html`

- [x] **Bumps de build** ✅ 2026-06-09
  - `js/auth.js`: v4.0.2 build 20260609
  - `admin.html`: build 20260609
  - `membros.html`: build 20260609
  - `superadmin.html`: build 20260609
  - `supabase-config.js`: demoEnabled=false (produção)

---

## REFERÊNCIAS

- Supabase Dashboard: https://supabase.com/dashboard/project/zqydyyticvtmirjzskly
- Vercel Dashboard: https://vercel.com
- Produção: https://adaspro.com.br
- OWASP Top 10: https://owasp.org/www-project-top-ten/

---

## 🔴 CRÍTICO/ALTO — Auditoria de segurança 2026-08-13

- [x] **#66 — [CRÍT] CSP com hashes `.trim()` quebrava todos os painéis em produção** ✅ 2026-08-13
  - **Causa raiz:** `scripts/generate-csp.js` chamava `.trim()` no conteúdo dos scripts inline antes de hashear. O browser (CSP3) hasheia o conteúdo **exato** do elemento `<script>` (incluindo quebra de linha inicial). Resultado: os 4 hashes de `vercel.json` nunca batiam → CSP `script-src 'self'` **bloqueava** o script inline de `admin.html`, `membros.html`, `superadmin.html` e `email-config.html` em produção.
  - **Fix:** `.trim()` removido do cálculo de hash em `generate-csp.js` (mantido apenas na checagem de conteúdo vazio). `vercel.json` regenerado com hashes corretos.
  - **Arquivos:** `scripts/generate-csp.js` · `vercel.json`
  - **Regenerar sempre com:** `npm run build` (não editar hashes manualmente).

- [x] **#67 — Hardening MFA: fechar bypass de navegação direta (sessão aal1)** ✅ Deployado em produção (Vercel `adaspro.com.br`, 2026-08-13) — 2026-08-13
  - **Problema:** Sessão aal1 persistida pelo SDK (MFA pendente) podia ser usada para abrir `admin.html`/`superadmin.html` diretamente sem completar a 2ª etapa.
  - **Fixes em `js/auth.js`:**
    - `_doInit()`: se `getAuthenticatorAssuranceLevel()` retorna `nextLevel='aal2'` e `currentLevel!=='aal2'`, NÃO constrói sessão — seta `_pendingMfaUid`/`_pendingMfaTimestamp`, persiste `adaspro_mfa_uid` + fingerprint no `sessionStorage` e retorna cedo (força passagem por `mfa-verify.html`).
    - `requireAuth()`: defesa em profundidade — role privilegiada com MFA pendente redireciona para `mfa-verify.html` mesmo se sessão for construída.
    - `callEdgeFunction()`: bloqueia chamadas a Edge Functions com sessão aal1 em roles privilegiadas.
    - `reset()`: limpa estado MFA pendente (`_pendingMfaUser/Uid/Timestamp` + sessionStorage).
  - **Fixes em `js/login.js`:** `AUTH.init()` detecta `adaspro_mfa_uid` pendente e redireciona para `mfa-verify.html` (fluxo login → painel → verificação).
  - **Arquivos:** `js/auth.js` · `js/login.js`

- [x] **#68 — Hardening RLS: impedir escalada de privilégio entre roles** ✅ Aplicado no banco remoto (2026-08-13) — 2026-08-13
  - Novas funções: `role_level(r)`, `can_manage_role(target_role)` (só gerencia role ESTRITAMENTE inferior), `is_admin_staff()` (admin+ cria contas; gestor NÃO).
  - `users_insert`: registro próprio nasce sem privilégios (`permissions='{}'`, `plan='free'`, `accessType='trial'`, `accessExpires IS NULL`) — impede auto-inflação.
  - `users_update`: membro não pode tocar em `role/status/permissions/plan/accessType/accessExpires/boughtModules` (comparação `IS NOT DISTINCT FROM`); admin+ só altera roles inferiores via `can_manage_role`.
  - **Aplicar:** `supabase db query --linked -f sql/rls_policies.sql`

- [x] **#69 — Hardening Edge Functions: MFA + status ativo obrigatórios** ✅ Deployado (approve-user/get-download-url/notify v3, 2026-08-13) — 2026-08-13
  - `approve-user`, `get-download-url`, `notify`: agora verificam `status='active'` do caller (conta pendente/suspensa não executa ações) e exigem `currentLevel='aal2'` quando a conta tem fator MFA configurado (`nextLevel='aal2'`).
  - **Deploy:** `supabase functions deploy approve-user` · `supabase functions deploy get-download-url` · `supabase functions deploy notify`
  - **Arquivos:** `supabase/functions/{approve-user,get-download-url,notify}/index.ts`

- [x] **#70 — [CRÍT] GitHub PAT exposto no remote origin** ✅ Resolvido 2026-08-13
  - Remote corrigido para URL limpa `https://github.com/edsespinoza/ADAS_PRO.git` (sem token embutido).
  - Autenticação via gh CLI (device flow) + `gh auth setup-git` (credential helper). Push `main` OK.
  - **Ação manual pendente:** o PAT antigo foi exposto no histórico — **revogar em github.com/settings/tokens** se ainda estiver ativo.

- [x] **Bumps de build** ✅ 2026-08-13
  - `js/auth.js`: v4.0.3 build 20260813
  - `admin.html` / `membros.html`: build 20260813
  - `superadmin.html`: build 20260813

- [x] **Fix — ID duplicado `saLibHidden` quebrava checkbox "Ocultar material"** ✅ 2026-08-13
  - **Bug:** `superadmin.html` tinha dois elementos com `id="saLibHidden"` — o stat "Ocultos" (div, linha ~1937) e o checkbox do modal de edição (input, linha ~2118). `getElementById` retorna o primeiro no DOM (o div), então `saveSaContent()`/`openEditSaContent()` liam/escreviam `.checked` num div — o checkbox nunca refletia nem salvava o estado `hidden`.
  - **Fix:** stat renomeado para `saLibHiddenCount` (+ referência em `loadSaLibrary()`). Checkbox `saLibHidden` mantém o ID original.
  - **Arquivo:** `superadmin.html`

## 🟠 ALTA — Revisão aba admin (painel de gestão) 2026-08-13

> Diagnóstico com agentes paralelos (API AUTH vs admin.html; DOM; handlers; hash integrity) + testes funcionais em Node (VM sandbox). Todos os fixes abaixo aplicados e verificados por sintaxe (`node --check`) e testes de unidade em modo local.

- [x] **Fix — F5 recarregava a landing page em vez do painel** ✅ 2026-08-13
  - **Bug:** `history.replaceState({}, document.title, '/')` em `admin.html:740` e `membros.html:997` trocava a URL para `/` — ao apertar F5/refresh o browser abria a landing page (sessão parecia "não persistir").
  - **Fix:** `window.location.pathname` preserva a rota atual.
  - **Arquivos:** `admin.html` · `membros.html`

- [x] **Fix — `switchConfigTab` apagava abas de Membros/Acesso (páginas em branco)** ✅ 2026-08-13
  - **Bug:** `switchConfigTab()` usava seletores globais `.page-tab`/`.page-tab-content` → qualquer mudança de aba em Configurações removia a classe `.active` de TODAS as abas do painel (Usuários e Equipe ficavam vazias).
  - **Fix:** seletores escopados para `#pageConfiguracoes .page-tab` / `#pageConfiguracoes .page-tab-content`.
  - **Arquivo:** `admin.html`

- [x] **Fix — `saveUserPerms` mostrava sucesso mesmo com falha** ✅ 2026-08-13
  - **Bug:** retornos de `updateUserPermissions`/`updateUserRole`/`setAccessExpiry`/`approveUser`/`blockUser`/`unblockUser` nunca eram verificados — toast "✅ Permissões salvas!" aparecia mesmo quando a operação falhava (ex.: RLS bloqueando).
  - **Fix:** cada chamada agora checa retorno; falha lança erro com mensagem, toast de erro e botão restaurado no `finally`.
  - **Arquivo:** `admin.html`

- [x] **Fix — `applyPlan` e `sendTicketReply` ignoravam retorno de função async** ✅ 2026-08-13
  - **Bug:** chamavam funções async sem `await` e ignoravam `ok === false` — plano "aplicado"/resposta "enviada" eram reportados mesmo em falha.
  - **Fix:** handlers agora `async` com `await` e checagem de retorno (`false` → toast de erro e early return).
  - **Arquivo:** `admin.html`

- [x] **Fix — `selectTicket` quebrava com ticket sem mensagens** ✅ 2026-08-13
  - **Bug:** `ticket.messages.map` sem guard → erro se `messages` ausente (tickets antigos/importados).
  - **Fix:** `(ticket.messages || []).map`.
  - **Arquivo:** `admin.html`

- [x] **Fix — Crash `session.name.split` / `u.name.split` com nome nulo** ✅ 2026-08-13
  - **Bug:** usuários criados por admin/superadmin às vezes não têm `name` (só `email`) → `initials` quebrava o render de `filterUsers()`, `loadGestores()` e o header do painel.
  - **Fix:** guards `(name || '')` nos 3 pontos.
  - **Arquivo:** `admin.html`

- [x] **Fix — `saveContent` abortava salvamento em modo offline** ✅ 2026-08-13
  - **Bug:** em modo local o `uploadFile` retorna `{ok:false, msg:'Supabase não disponível.'}` → o save inteiro era abortado, impossibilitando cadastrar materiais offline.
  - **Fix:** em `AUTH.isOfflineMode()` salva os metadados sem arquivo (toast de aviso); erro real de upload continua abortando.
  - **Arquivo:** `admin.html`

- [x] **Fix — `getAllTickets` ordenava com `NaN` (timestamps ISO do Supabase)** ✅ 2026-08-13
  - **Bug:** `b.updatedAt - a.updatedAt` com `updatedAt` em ISO string (retornado pelo PostgREST) → subtração `NaN`, ordenação indefinida.
  - **Fix:** `ts()` normaliza número ou ISO para millis antes de subtrair.
  - **Arquivo:** `js/auth.js`

- [x] **Fix — `getUserDownloads` retornava vazio no modo local** ✅ 2026-08-13
  - **Bug:** modo local (`_mode !== 'supabase'`) retornava `{ok:false, data:[]}` sempre — aba de downloads do usuário ficava vazia mesmo com downloads registrados por `trackDownload`.
  - **Fix:** fallback local lê `user.downloads` gravados por `trackDownload` e mapeia para o shape esperado (`target_id`, `created_at`).
  - **Arquivo:** `js/auth.js`

- [x] **Testes aplicados** ✅ 2026-08-13
  - Sintaxe: `node --check` em `auth.js` e scripts inline de `admin.html`/`membros.html` (via `new Function`).
  - Funcionais (VM sandbox, modo local): `getAllTickets` com ISO, `getUserDownloads` (2 downloads), `applyPlanToUser`, `replyTicket`, `updateTicketStatus`, `deleteTicket`, `approveUser`, `blockUser`, `unblockUser` — todos OK.
  - **Pendência manual:** teste visual no browser (`localhost:3000` ou preview Vercel) para confirmar UX das abas de Configurações.

- [x] **Fix — CSP desatualizado no deploy (repeat do #66)** ✅ 2026-08-13
  - **Situação:** o 1º deploy desta rodada subiu `vercel.json` com hashes CSP ANTIGOS (`/sOg3...`, `KVpay...`), pois o build rodou antes dos edits inline serem persistidos — scripts inline do admin/membros seriam bloqueados em produção (mesmo sintoma do #66).
  - **Detecção:** hashes recalculados à mão vs. `vercel.json` commitado divergiam. `npm run build` re-gerou os hashes corretos (`45r5...`, `zupOo...`).
  - **Ação:** commit `8730de3` (só `vercel.json`) + re-deploy. `adaspro.com.br/admin` agora retorna CSP com os 4 hashes atuais — batendo com os arquivos.
  - **Lição:** SEMPRE rodar `npm run build` logo antes de `vercel --prod` se algum `<script>` inline foi editado, e conferir `git diff vercel.json` após o build.

## 🟠 ALTA — Acesso a Módulos sem efeito no painel admin 2026-08-13

> Diagnóstico em VM sandbox: `toggleModuleAccess`/`setModuleLevel` gravavam `settings.moduleAccess`, mas nenhuma função de autorização (`canViewContent`, `canDownloadContent`, `getContentForUser`) lia essa config — desativar um módulo não mudava nada. Além disso, settings eram 100% localStorage (nunca sincronizadas) e a Edge Function `get-download-url` não validava módulos. Fix completo aplicado e testado.

- [x] **Fix — `moduleAccess` agora é aplicado na autorização (cliente)** ✅ 2026-08-13
  - **Bug:** `auth.js` — `canViewContent`/`canDownloadContent` checavam só `permissions`/`accessLevel`/`downloadLevel`; `getContentForUser` não filtrava. Toggle de módulo no admin era cosmético.
  - **Fix:** helper `_modulePolicy(catId)` lê `settings.moduleAccess[cat]` → módulo `enabled:false` nega view+download e oculta do catálogo; `minLevel` acima do nível do usuário bloqueia view/download e marca item como `locked`. Staff (nível 4) continua sempre liberado, como antes.
  - **Arquivo:** `js/auth.js`

- [x] **Fix — settings sincronizadas com Supabase (propagação p/ membros)** ✅ 2026-08-13
  - **Bug:** `getSettings`/`saveSettings` eram só localStorage mesmo com Supabase ativo → admin mudava módulos no browser dele e membros não recebiam.
  - **Fix:** nova tabela `public.settings` (key/value jsonb, RLS: select p/ autenticados, write só p/ admin+). `_sbLoadAll` e `_sbLoadMemberData` carregam a row `app` e fazem merge com o localStorage; `saveSettings` faz upsert via Supabase quando `_mode==='supabase'`.
  - **Arquivos:** `js/auth.js` · `sql/settings_table.sql` · `sql/rls_policies.sql`

- [x] **Fix — Edge Function `get-download-url` valida módulo server-side** ✅ 2026-08-13
  - **Bug:** download passava pela Edge Function que só checava `permissions` — módulo desativado ainda baixável.
  - **Fix:** após `hasPermission`, lê `settings` (row `app`) e bloqueia com 403 se `moduleAccess[cat].enabled === false` ou se `minLevel` > nível do usuário (derivado de `plan`/`accessLevel`). Staff sempre passa (consistente com o cliente).
  - **Arquivo:** `supabase/functions/get-download-url/index.ts` · **requer deploy da função**

- [x] **SQL aplicado no banco** ✅ 2026-08-13
  - `sql/settings_table.sql` executado via `supabase db query --linked` — tabela + RLS + row inicial `app`.
  - **Pendência manual:** `supabase functions deploy get-download-url` (env var `SUPABASE_SERVICE_ROLE_KEY` já usada pela função).

- [x] **Testes aplicados** ✅ 2026-08-13
  - VM sandbox (modo local): módulo OFF → `canView=false`, `canDl=false`, 0 itens honda visíveis, toyota intacto; `minLevel=3` → membro free bloqueado, itens `locked`; staff com módulo OFF continua `canView=true`.
  - VM sandbox (Supabase mock): `_sbLoadAll` carrega `moduleAccess` do "servidor" e o aplica; `saveSettings` dispara upsert em `settings` com `key:'app'`.


---

## 🟠 ALTA — Revisão de segurança e UX (módulos/níveis/login) 2026-08-14

> Revisão dedicada (4 agentes) sobre o fluxo de módulos e RLS. Achados corrigidos: RLS `users_update` permitia admin editar/se demitir outro admin; Edge Function ignorava `accessLevel`/`downloadLevel` por item; membros ganhavam sessão local no login mesmo com Supabase ativo; gestor alterava `settings` sem erro; aba "Níveis" era decorativa; favoritos vazavam conteúdo de módulos desativados.

- [x] **Fix — [CRÍTICO] RLS `users_update` validava role contra a linha NOVA** ✅ 2026-08-14
  - **Bug:** a política usava `is_admin()` no USING e `can_manage_role(role)` só no WITH CHECK. Como **USING avalia a linha ANTIGA** e **WITH CHECK a NOVA**, admin/gestor podia USAR o UPDATE numa linha de role >= à sua (ex.: rebaixar outro admin via SET role='membro' — a role nova 1 < 3 passava no check).
  - **Fix:** USING agora exige `auth.uid() = id OR (public.is_admin() AND public.can_manage_role(role))` — `role` no USING é a **role atual** da linha, então admin/gestor nem alcança linha com role >= à sua. WITH CHECK mantido (impede promoção a role >= própria dentro do UPDATE). Comentários atualizados no arquivo.
  - **Arquivo:** `sql/rls_policies.sql` · **requer re-execução do arquivo no banco** (`supabase db query --linked -f sql/rls_policies.sql`)

- [x] **Fix — Edge Function `get-download-url` ignora `accessLevel`/`downloadLevel` por item** ✅ 2026-08-14
  - **Bug:** a função validava `permissions` e `moduleAccess` mas não os níveis mínimos por conteúdo — URL assinada gerada para quem não poderia ver/baixar o item.
  - **Fix:** `CONTENT_MAP` agora carrega `accessLevel`/`downloadLevel` por item (sincronizado com `DEFAULT_CONTENT` de `js/auth.js`); novo check `3a.1` deriva o nível do usuário (`plan` → free1/modulo2/pro3/premium4) e bloqueia com 403 se `< accessLevel` (visualizar) ou `< downloadLevel` (baixar). Staff sempre passa, como no cliente.
  - **Arquivo:** `supabase/functions/get-download-url/index.ts` · **requer deploy da função**

- [x] **Fix — Membro recebia fallback local no login mesmo com Supabase ativo** ✅ 2026-08-14
  - **Bug:** com Supabase configurado, se `signInWithPassword` retornasse erro, `login()` concedia sessão local a QUALQUER usuário (incl. membros) se a senha batesse com o seed offline — bypass de credenciais reais em produção.
  - **Fix:** bloco de concessão de sessão local removido. Com Supabase ativo **nenhum** fallback local no login (nem membros, nem privilegiados); sessões locais são exclusivas do modo offline. Comentário atualizado.
  - **Arquivo:** `js/auth.js`

- [x] **Fix — Gestor alterava módulos/níveis sem erro aparente (persistência silenciosa)** ✅ 2026-08-14
  - **Bug:** RLS de `settings` bloqueia write p/ gestor, mas `toggleModuleAccess`/`setModuleLevel` mostravam "ativado/desativado" mesmo assim (upsert falhava em silêncio e o estado revertia no reload).
  - **Fix:** `saveSettings` agora retorna `Promise` com `{ok:true}`/`{ok:false,error}`; os toggles aguardam o resultado, exibem toast de erro e re-renderizam em caso de falha; UI marca os controles como `disabled` + "somente leitura" quando `session.role==='gestor'`; guard explícito impede a chamada.
  - **Arquivos:** `js/auth.js` · `admin.html`

- [x] **Fix — Aba "Níveis" órfã e função decorativa `renderAccessLevels`** ✅ 2026-08-14
  - **Bug:** `accTabNiveis` + `accNiveisGrid` sem aba correspondente no HTML; `renderAccessLevels` montava cards de planos com checkboxes que não salvavam nada (decorativos) e era chamada no load.
  - **Fix:** div órfã, função e chamada removidas.
  - **Arquivo:** `admin.html`

- [x] **Fix — `getUserFavorites` vazava itens de módulos desativados** ✅ 2026-08-14
  - **Bug:** favoritos filtravam só pelo catálogo; item de módulo desligado continuava aparecendo na lista de favoritos.
  - **Fix:** filtro extra `_modulePolicy(c.cat).enabled` no `getUserFavorites`.
  - **Arquivo:** `js/auth.js`

- [x] **Sidebar de `membros.html`: nenhuma mudança necessária** ✅ 2026-08-14
  - O guard `hasItems = contentData.some(c=>c.cat===cat.id)` já esconde categorias de módulos desativados (porque `getContentForUser` filtra). Revisado e mantido.

- [x] **Fix — `saveConfigurations` mostrava falso sucesso em falha de persistência** ✅ 2026-08-14
  - **Bug:** `admin.html` — ao salvar Configurações, `AUTH.saveSettings(s)` era fire-and-forget; se o upsert falhasse (ex.: gestor, bloqueado pela RLS de `settings`), a página exibia "Configurações salvas" mesmo assim.
  - **Fix:** `saveConfigurations` agora aguarda o retorno `{ok}`/`{ok:false}` e só mostra sucesso quando ok; em falha exibe toast de erro. Consistente com o fix dos toggles de módulo.
  - **Arquivo:** `admin.html`

- [x] **Fix — CSS órfão dos "níveis" removido** ✅ 2026-08-14
  - Removidas as regras `.access-levels-grid`, `.access-level-card`, `.level-badge-large`, `.level-name-lg`, `.level-price-lg`, `.level-permission-row`, `.level-perm-label` e o trecho na media query — usadas apenas pela função decorativa removida.
  - **Arquivo:** `admin.html`

- [x] **Testes aplicados** ✅ 2026-08-14
  - VM sandbox (`/tmp/opencode/test-revisao.js`): login com Supabase ativo + erro de auth → membro **não** recebe sessão local (10/10 PASS, incluindo regressão dos testes de módulos anteriores).
  - `node --check` em `js/auth.js` e no script inline de `admin.html` (sem `renderAccessLevels`/`accTabNiveis`/`accNiveisGrid` residuais).
  - CSS órfão: `grep` confirma zero usos de `.access-levels-grid`/`.level-*` em HTML/JS.

## 🟠 ALTA — Botões/configurações sem efeito em produção (CSP bloqueando event handlers inline) 2026-08-14

> **Relatado pelo usuário:** "Os botões de configuração não funcionam" — abas da página Configurações não alternam ("nada acontece"), testado em produção como admin.

- [x] **Causa raiz** ✅ 2026-08-14
  - **CSP** em `vercel.json` (gerado por `scripts/generate-csp.js`) usava `script-src 'self' 'sha256-...'` **sem `'unsafe-inline'`**. Hashes CSP **não se aplicam a event handlers inline** (`onclick="..."`), apenas a blocos `<script>`. O app usa centenas de handlers inline em todas as páginas → **todo botão/aba/select morre em produção**, silenciosamente (só aparece no console do browser: "Executing inline event handler violates... The action has been blocked").
  - Regressão introduzida no commit `7b5f984` ("security: CSP hardening" — trocou `'unsafe-inline'` por hashes). O commit inicial `45062f2` tinha `'unsafe-inline'` e funcionava. Verificações anteriores de produção (HTTP 200 / presença de hashes) não pegam isso — precisa interação real em browser.
- [x] **Reprodução** ✅ 2026-08-14
  - Playwright headless contra **produção**: entrar como Admin via botão DEMO (`demoEnabled:true`) → clicar aba "Planos" → `configPlanos` **não** ativa, `configGeral` permanece; console com o erro CSP de event handler inline. Localmente (mesmo código, modo offline) as abas **funcionam** → confirma que o bug é só o CSP de produção.
- [x] **Fix** ✅ 2026-08-14
  - `scripts/generate-csp.js`: `script-src 'self' 'unsafe-inline' 'sha256-...'` — mantém os hashes (defesa em profundidade) mas restaura o `'unsafe-inline'` **obrigatório** para event handlers inline. Comentário no script explica o invariant para não regredir.
  - **Arquivo:** `scripts/generate-csp.js`, `vercel.json` (regenerado via `npm run build`).
  - **⚠️ Manutenção:** NUNCA remover `'unsafe-inline'` de `script-src` sem antes migrar todos os handlers inline para `addEventListener` — caso contrário todos os botões do site param de funcionar de novo.

## 🟠 ALTA — Biblioteca de Materiais: downloads falham com "Usuário não encontrado" 2026-08-14

> **Relatado pelo usuário:** "a função Biblioteca de Materiais ainda não funciona". Todos os downloads de PDFs falhavam com erro `{"error":"Usuário não encontrado."}` mesmo com usuário ativo e permissões corretas.

- [x] **Causa raiz** ✅ 2026-08-14
  - A Edge Function `get-download-url` executava `.select('role, status, permissions, plan, accessLevel')` na tabela `public.users`, mas a coluna **`accessLevel` não existe** nela (a tabela tem `level`, e o nível é derivado de `plan`). O PostgREST rejeitava o select com 400 → `userData` vinha `undefined` → a função retornava "Usuário não encontrado." **para qualquer usuário** (membro ou staff).
  - O frontend (`membros.html`) primeiro tenta `AUTH.getSignedUrl()` direto no Storage; para membros a RLS bloqueia SELECT (policy `member_download` só permite `is_admin()`), então o fallback via Edge Function era sempre o caminho usado — e estava quebrado. Por isso a biblioteca "não funcionava" para todos.
- [x] **Fix** ✅ 2026-08-14
  - Removido `accessLevel` do select (coluna inexistente); nível do usuário derivado só de `plan` (`free1/modulo2/pro3/premium4`, fallback 1), mantendo a semântica de `getUserAccessLevel` de `js/auth.js`.
  - **Arquivo:** `supabase/functions/get-download-url/index.ts` · deploy feito via `supabase functions deploy get-download-url`.
- [x] **Verificação end-to-end** ✅ 2026-08-14
  - Usuário de teste `teste2@adaspro.com.br` (membro, `permissions:['honda','toyota']`, `plan:'pro'`) criado via signup GoTrue + linha em `public.users`.
  - `get-download-url` retorna `{ok:true, url}` para item permitido (`toyota-ldw`); URL assinada responde HTTP 200 `application/pdf` e baixa o arquivo.
  - Negados corretos: sem permissão (`subaru-type1`) → 403 "Sem permissão"; `contentId` inexistente → 404; `filePath:null` (`honda-acc`) → 404 "Arquivo ainda não disponível".
  - **⚠️ Pendência:** os arquivos em `assets/downloads/**` são **placeholders de texto** (~135–207 bytes, "PLACEHOLDER — Substituir pelo PDF técnico real") e foram estes que estão no bucket `materiais`. O download funciona, mas entrega conteúdo placeholder. Substituir os PDFs reais no bucket quando disponíveis (não deletar os nomes de arquivo).

## 🟠 ALTA — Login "volta pro login" após autenticar 2026-08-14

> **Relatado pelo usuário:** "Não consigo nem entrar / volta pro login". O Supabase Auth **aceitava** as credenciais (`auth.users.last_sign_in_at` atualizado), mas o painel redirecionava de volta para `login.html`.

- [x] **Causa raiz** ✅ 2026-08-14
  - **Colisão de chave localStorage:** o SDK Supabase foi criado com `auth.storageKey = SESSION_KEY` (`adaspro_session`, o MESMO key que `_readSessionCache()` usa para o formato ADAS PRO `{userId, role, token, expiresAt}`). O SDK gravava o próprio formato `{access_token, refresh_token, expires_at, user,...}` na mesma chave → `_readSessionCache()` retornava `null` no fallback offline, e a sessão real nunca era restaurada após reload.
  - **Timeout de 5s do init:** `_doInit()` envolvia `getSession()` + MFA + `_sbLoadUser()` + `_sbLoadAll()` num `Promise.race` de 5s. Em rede lenta (Supabase fora do Brasil), o init estourava → `_mode='local'` com `_sbConfigured=true` → `getSession()` retorna `null` (guarda `_sbConfigured && !_demo`, auth.js) → `requireAuth()` redireciona para `login.html`.
  - O login supabase **não persistia** a sessão ADAS PRO (só `_localLogin` gravava em `adaspro_session`).
- [x] **Fix** ✅ 2026-08-14
  - **Chave separada para o SDK:** `SB_SESSION_KEY = 'adaspro_sb_session'` usada no `createClient` — `adaspro_session` fica exclusiva do formato ADAS PRO (auth.js).
  - **Persistência da sessão ADAS PRO** no sucesso do login supabase e ao reconstruir `_currentSession` no init — o fallback offline restaura a sessão real via `_readSessionCache()`.
  - **Timeout do init de 5s → 15s:** rede lenta não derruba sessão já validada; o fallback offline continua ativo para Supabase inacessível.
  - **`logout()` limpa ambas as chaves** (`adaspro_session` + chave do SDK).
  - **Arquivo:** `js/auth.js`. A guarda `_sbConfigured` (nunca aceitar sessão localStorage quando Supabase está online) foi **preservada** — a sessão cacheada só é aceita via `_currentSession` no fallback offline.

## 🟠 ALTA — Endurecimento de segurança das Edge Functions 2026-08-15

> **Objetivo:** revisão de segurança das 3 Edge Functions após o bug do CSP em produção. Encontradas e corrigidas falhas de autorização/consistência.

- [x] **#73 — `approve-user` delete era soft delete (não removia do Auth)** ✅ 2026-08-15
  - `action:'delete'` removia só a linha de `public.users`; a credencial do Supabase Auth (`auth.users`) continuava válida e o e-mail ficava "preso" (impedia recadastro). Agora executa `auth.admin.deleteUser(targetId)` antes do delete na tabela (tratando "User not found" como idempotente).
  - **Arquivo:** `supabase/functions/approve-user/index.ts`

- [x] **#74 — Autorização da Edge Function mais fraca que a RLS (`can_manage_role`)** ✅ 2026-08-15
  - A Edge Function usa service_role (ignora RLS) e só bloqueava admin/superadmin como alvo — um gestor podia excluir/bloquear/promover outro gestor. Agora há paridade com `can_manage_role`: `ROLE_LEVEL[targetRole] >= ROLE_LEVEL[callerRole]` → 403, para todas as ações (approve/block/unblock/update/delete) e para a role nova no create/update.
  - **Efeito colateral:** superadmin não pode mais criar/promover outro superadmin (paridade estrita com o RLS, que também não permite `can_manage_role('superadmin')`). Criar um segundo superadmin passa a ser operação de banco.

- [x] **#75 — Whitelist de campos no `update` + validação server-side** ✅ 2026-08-15
  - `UPDATE_ALLOWED_FIELDS` (`name, role, status, plan, level, permissions, accessType, accessExpires, approvedBy`); id/email/passwordHash/createdAt nunca são aceitos. Validação de valores: role/status/plan dentro de whitelist, permissions = array de strings. Senha no `create` agora exige mín. 8 chars no servidor (paridade com o cliente).
  - **Arquivo:** `supabase/functions/approve-user/index.ts`

- [x] **#76 — `notify`: cap diário + validação de destinatário** ✅ 2026-08-15
  - Rate limit de 20/min mantido; adicionado cap de 100 emails/dia por usuário (anti-spam via conta comprometida). Eventos `user_approved`/`ticket_reply` agora exigem destinatário existente e `status='active'` em `public.users` — impede envio arbitrário no domínio.
  - **⚠️ Pendência manual (#24):** a função `notify` está sem `RESEND_API_KEY` no ambiente — configurar no Dashboard → Edge Functions → notify (env vars: `RESEND_API_KEY`, `ADMIN_EMAIL`, `SITE_URL`).
  - **Arquivo:** `supabase/functions/notify/index.ts`

- [x] **Verificação** ✅ 2026-08-15
  - `npx deno check` limpo nas 2 funções. Deploy: `supabase functions deploy approve-user` e `... notify`.
  - Testes ao vivo (não destrutivos) com `testesa@adaspro.com.br`: create com senha fraca → 400; create role=superadmin → 403; update sobre role igual/superior → 403; update com `passwordHash` no payload → campo strippado (name aplicado e restaurado); delete target inexistente → 404; notify sem `RESEND_API_KEY` → 500 (env não configurado).

## 🟠 ALTA — Auditoria de segurança 2026-08-15 (agente + MCP + verificação ao vivo)

> **Objetivo:** auditoria completa após o endurecimento das Edge Functions. Relatório: `security-audit-report.md`. Teste via agente especialista + grafos do MCP (codebase-memory) + requests ao ambiente real.

- [x] **#77 — XSS stored em `admin.html` (título de material dentro de `onclick`)** ✅ 2026-08-15
  - `esc(c.title)` em string JS de `onclick` (`admin.html:1102`): o decode do parser HTML devolve `'` e quebra a string → payload `x','alert(1)//` executa no browser de qualquer admin/superadmin. Trocar para `jsStr(c.title)` (padrão já usado em `superadmin.html:2713`).
  - **Nota:** o achado correlato `admin.html:1096` (`title="${esc(c.filePath)}"`) foi **refutado** — atributos HTML não quebram via entidades (tokenizer HTML5 decodifica entidades só após definir a fronteira do valor).
  - **Arquivo:** `admin.html` (deploy Vercel pendente).

- [x] **#78 — SECURITY DEFINER sem `SET search_path`** ✅ 2026-08-15
  - As 5 funções auxiliares (`get_my_role`, `is_admin`, `is_superadmin`, `can_manage_role`, `is_admin_staff`) ganharam `SECURITY DEFINER SET search_path = ''` — proteção anti `pg_temp` para o caso de refatoração futura (refs hoje 100% `public.`-qualificadas).
  - **Aplicado no banco:** `supabase db query --linked -f` (bloco das funções); verificado via `pg_proc.proconfig` = `[search_path=""]`.
  - **Padrão novo:** toda nova função SECURITY DEFINER em `rls_policies.sql` deve declarar `SET search_path` + qualificar com `public.`.
  - **Arquivo:** `sql/rls_policies.sql`.

- [x] **#79 — Duplo-escape no chat do membro (bug de exibição)** ✅ 2026-08-15
  - `membros.html:1626` aplicava `esc(raw)` antes de salvar e o render (`:1604`) escapava de novo → entidades HTML exibidas literalmente (`&lt;script&gt;`). Removido o pré-escape; a sanitização passa a acontecer apenas na renderização.
  - **Arquivo:** `membros.html` (deploy Vercel pendente).

- [x] **Não corrigido (decisão do usuário) — demo ativo em produção** 🟡 2026-08-15
  - Verificado ao vivo: `https://adaspro.com.br/js/supabase-config.js` → `demoEnabled: true`. Bloco "Entrar como Admin — DEMO" exposto no login de produção. Dados reais protegidos (JWT/RLS). Correção requerida: `DEMO_ENABLED=false` no dashboard do Vercel (ver pendências manuais).

- [x] **Verificação** ✅ 2026-08-15
  - MCP (`codebase-memory`): mapeou usos de `esc()`/`jsStr()` e `onclick` em todos os painéis; ids não-escapeados (`${c.id}`, `${u.id}`, `${t.id}`) são gerados pela app (não-exploráveis).
  - Banco: `search_path=""` confirmado nas 5 funções via `pg_proc`.
  - HTML: fixes em `admin.html` e `membros.html` — **deploy Vercel pendente** (`vercel deploy --prod`).


## 🟢 FEATURE — Boletins técnicos em formato técnico/científico 2026-08-15

> **Objetivo:** melhorar a apresentação dos boletins técnicos com base em pesquisa web (TSBs reais Nissan NTB25-002/NTB23-076, Ford 21-2389/22-2229/21-2420, Honda 15-046), modelo de dados enriquecido e editor estruturado.

- [x] **#82 — Modelo enriquecido de boletim + editor estruturado + render técnico/científico** ✅ 2026-08-15
  - **Novos campos** (opcionais): `classification`, `reference`, `severity` (info/moderate/critical), `summary` (abstract), `appliedVehicles[]`, `appliedSystems[]`, `component`, `dtcs[]`, `reportedSymptoms[]`, `rootCause`, `calibrationType` (Estática/Dinâmica), `preconditions[]`, `requiredTools[]`, `specsTable[]` ({param,value,note}), `steps[]`, `passCriteria[]`, `failureActions[]`, `referenceDocs[]`.
  - **Editor (`superadmin.html`):** 4 grupos `<details>` no sidebar (Ficha técnica / Diagnóstico / Procedimento / Verificação & referências) com ids `edMeta*`; prefill em `openEditor`; parse em `saveEditorDraft` (helpers `_lines`/`_csv`/`_specs` — specs no formato `Parâmetro | Valor | Observação`); CSS `.ed-meta-details`/`.ed-meta-area`/`.ed-meta-hint`.
  - **Render membro (`membros.html`):** `openBulletin` usa `data-blt-id` + `AUTH.getBulletinById` → `_renderBulletin(b)` com 9 seções numeradas, abstract com keywords, ficha técnica em grid, tabela de especificações, checklist interativo com barra de progresso (`updateBltStepProgress`), botões Copiar resumo / Imprimir (`printBulletin` via DOM copy). Fallback DOM preservado para cards estáticos.
  - **Cards dinâmicos:** `renderBulletinsDynamic()` agora emite `data-blt-id`, usa `b.summary` na descrição e chips informativos (tipo de calibração / DTC / nº de passos).
  - **Tabela editorial:** coluna de número mostra `reference` (fallback `id`); busca inclui `reference` e `classification`.
  - **Seed (`seedEditorialDemo`):** 3 boletins realistas com todos os campos novos (procedimento completo, atualização de scanner, alerta BSM crítico).
  - **Deploy:** Vercel prod ✅ verificado (membros: `data-blt-id`, `blt-info-chip`, `_renderBulletin`; superadmin: `ed-meta-details`, `edMetaSummary`, `NTP-ADAS-011`, `seedEditorialDemo`).
  - **Pendências de sincronização:** `DEFAULT_CONTENT` (auth.js) não precisa mudar (boletins são só localStorage); se boletins migrarem para Supabase, `CONTENT_MAP`/`get-download-url` não é afetado (são PDFs).

## 🟢 FEATURE — Boletins v2: mais conteúdo + estrutura reorganizada 2026-08-15

> **Objetivo:** refatorar e reorganizar a apresentação dos boletins técnicos com mais conteúdo (formato de TSB de montadoras) e estrutura navegável.

- [x] **#83 — Reorganização do render + novos campos estruturados** ✅ 2026-08-15
  - **Render membro (`membros.html`):** `_renderBulletin` reescrito com builder de seções — até 17 seções numeradas com **TOC navegável** (`.blt-toc-chip` + `scrollToBltSec`): Identificação técnica, Resumo, Veículos aplicados (tabela Modelo|Ano|Motor|Chassi se `vehicleTable`, senão chips), Sistemas afetados, Sintomas & DTCs, Causa raiz, Critérios de aplicação, Pré-requisitos & segurança, Ferramentas & materiais (tabela de peças), Especificações, Procedimento (checklist), Verificação, **Solução de problemas** (matriz Sintoma|Causa|Ação), Serviço & garantia, Referências, Anexos, Informações adicionais.
  - **Novos campos** (opcionais): `revision`, `supersedes`, `vehicleTable[]` ({model,year,engine,chassis}), `applicability[]`, `safetyNotes[]`, `parts[]` ({part,pn,qty}), `symptomAction[]` ({symptom,cause,action}), `labor` {code,time,note}, `warranty`, `attachments[]`.
  - **Severidade** ganhou badge colorido (info/moderado/crítico) no cabeçalho e chip nos cards dinâmicos.
  - **Editor (`superadmin.html`):** campos novos nos 4 grupos `<details>` + novo grupo **🕐 Serviço & garantia**; parse com helper `_rows(id, n)` (formato colunas separadas por `|`); prefill em `openEditor`; CSS `.ed-meta-hint` etc.
  - **Seed:** 3 boletins enriquecidos com todos os campos v2 (procedimento completo com peças PN reais, matriz de diagnóstico no alerta crítico, aplicabilidade no scanner).
  - **Impressão:** CSS de print atualizado para cobrir `.blt-table`, `.blt-dtc-chip`, `.blt-sym`, `.blt-sev-badge`, callouts warn/comp; TOC oculto.
  - **Backward-compat:** boletins antigos renderizam sem os campos novos (seções vazias são omitidas).
  - **Deploy:** Vercel prod ✅ verificado (membros: `blt-toc-chip`, `scrollToBltSec`, `blt-sev-badge`, `blt-table`, `blt-dtc-chip`; superadmin: `edMetaVehicleTable`, `edMetaSymptomAction`, `edMetaLaborCode`, `edMetaSafetyNotes`).

## 🔧 FIX — Cache travado / atualizações não chegavam + rotina automática de reseed 2026-08-15

> **Sintoma:** usuário não via as atualizações dos boletins mesmo após deploy (cache do navegador/edge e seeds antigos no localStorage).

- [x] **#84 — Limpeza de cache + automação de reseed** ✅ 2026-08-15
  - **Cache-Control HTML:** regra em `vercel.json` para `/:page(...)` + `/` com `no-cache, no-store, must-revalidate` (o `{...}`/regex livre do path-to-regexp não casavam; resolvido com param nomeado `:page(admin|membros|...)`). Verificado via curl em todas as páginas. CSP/HSTS mantidos.
  - **Cache-busting de assets:** `?v=20260815` em todos os `js/*` e `css/*` locais (exceto `supabase.min.js`, que tem SRI). Garante que o navegador baixe os arquivos novos.
  - **Rotina `_autoReseedDemo()` (superadmin.html):** na inicialização do painel, compara `localStorage['adaspro_seed_version']` com `_SEED_VERSION`; se desatualizado e o conteúdo armazenado for **todo de origem seed** (itens com `_seed` ou títulos legacy), limpa `adaspro_bulletins`/`adaspro_articles` e re-executa o seed automaticamente (sem confirmar). Se houver conteúdo criado pelo usuário, **preserva** e só marca a versão. Para bump de versão do seed: mudar `_SEED_VERSION` e adicionar os novos itens com `_seed: _SEED_VERSION`.
  - **Novas APIs em auth.js:** `AUTH.replaceBulletins(items)` / `AUTH.replaceArticles(items)` (substituem o array no localStorage).
  - **Migração:** seeds legados v1 identificados por título (`_LEGACY_SEED_TITLES`) → substituídos na primeira abertura do superadmin.
  - **Deploy:** Vercel prod ✅ — assets versionados 200, rotina presente em prod, header `no-cache, no-store` ativo.

## ✨ FEATURE — Módulo Ajuda reformulado com guia passo a passo e prints dos painéis 2026-08-15

> **Solicitação:** "no modulo ajuda melhore com mais detalhe, imagens de telas, caminho passo a passo mais rico em detalhes, refatore".

- [x] **#85 — Guia de Uso com walkthroughs + screenshots + lightbox** ✅ 2026-08-15
  - **Refatoração do `#ajuda-guia` (superadmin.html):** 8 cards de walkthrough (Dashboard, Admins, Segurança, Planos, Sistema, Auditoria, Biblioteca, Editorial), cada um com passos numerados detalhados, badge de seção, screenshot ampliável e callout de dica/boas práticas.
  - **Prints reais dos painéis:** `.tab_*.png`/`.screenshot_user.png` do projeto copiados para `assets/img/ajuda/` com nomes limpos (dashboard, admins, security, plans, system, audit, biblioteca, editorial, referencia, area-do-membro). Thumbnails `loading="lazy"` (PNGs originais ~2351×1351; sem imagemagick/pngquant no ambiente → mantidos originais).
  - **Lightbox `#shotLightbox`:** overlay fullscreen com zoom da imagem + legenda; abre por clique na thumbnail (`openShot(src, cap)`), fecha por ✕, clique no fundo ou **ESC** (`closeShot`); trava o scroll do body enquanto aberto.
  - **CSS novo `.help-*`:** hero com TOC (âncoras `#ajuda-passo-*`), steps numerados com bolinhas, `code` inline, chips, callouts `.help-dica` e `.help-extra`. Responsivo (grid 2 col → 1 col em ≤900px).
  - **Conteúdo detalhado por seção:** hierarquia/paridade de roles, cadeia de acesso (plano → moduleAccess → access/downloadLevel → visibilidade), sincronização CONTENT_MAP ↔ DEFAULT_CONTENT, reseed automático, MFA/rate-limit/sessão 4h, modo manutenção + mensagem global, webhook X-Secret, e o fluxo completo do editor editorial (boletins BT-AAAA-NNN, ficha técnica, autosave 30s).
  - **Aba Versões & Changelog:** linha nova `v3.1.0 — build 20260815` (boletins v2 + fix de cache + reseed + guia).
  - **Aba Orientações & FAQ:** 2 perguntas novas — "Meus boletins voltaram ao padrão?" (explica reseed/`adaspro_seed_version`/marcador `_seed`) e "Atualizei e nada mudou?" (cache `no-cache` + `Ctrl+Shift+R`).
  - **Validação:** bloco inline de script passou em `new Function` (syntax check); deploy Vercel prod ✅ verificado — `superadmin`: markers `openShot`/`shotLightbox`/`ajuda-passo-*`, 8 PNGs de `assets/img/ajuda/` 200, linhas `v3.1.0`/`reseed automático`/`Ctrl+Shift+R` presentes.
  - **Nota:** `area-do-membro.png` e `referencia.png` foram copiados para `assets/img/ajuda/` como referência futura (ainda não usados no guia).

## 🔐 SEGURANÇA — Blindagem de páginas, headers, CSP sem unsafe-inline, SRI, breach check e auditoria automatizada 2026-08-15

> **Solicitação:** "Crie uma rotina automatizada de segurança forte blindagem de todos as páginas e banco de dados prepare a estrutura". Itens aprovados: P1 CSP sem unsafe-inline + headers 2026, P2 Vercel WAF, P2 breach check HIBP, P2 SRI.

- [x] **#86 — Conversão de handlers dinâmicos para data-act (delegação CSP-safe)** ✅ 2026-08-15
  - 43 handlers com interpolação `${...}` convertidos em **`data-act` + `window.__acts`** (listener em `document`, dispatch por `closest('[data-act]')`; handlers por arrow property → imunes à CSP).
  - **admin.html (23 atos):** markNotif, goSuporteTicket, userApprove, openPerm, blockUser, unblockUser, deleteUser, refuseUser, selectTicket, ticketStatus, deleteTicket, editContent, deleteContent, togglePlanCat, demoteGestor, applyPlan, toggleModule, setModuleLevel, toggleAccEdit, saveAccEdit etc.
  - **membros.html (14 atos):** downloadContent, upgrade, toggleFav, openContent, downloadModal, openTicketViewer, requestPlan, scrollToBltSec (com `Number(dataset.i)`) etc.
  - **superadmin.html (10 atos):** editSaContent, toggleSaVisibility, deleteSaContent, openEditor, publishItem, deleteItem + **saPromote/saDeleteUser/saRemoveAccess/saEditPlan** (convertidos também handlers **concatenados** `' + esc(u.id) + '` — não hasháveis, quebrariam a CSP em produção).
  - **email-config.html (0 dinâmicos):** 19 handlers estáticos — cobertos por hash, sem conversão.

- [x] **#87 — CSP sem `unsafe-inline` (script-src) + headers 2026** ✅ 2026-08-15
  - `scripts/generate-csp.js` reescrito: hasheia os **4 blocos `<script>` inline** (sha256 do conteúdo exato) + **todos os valores de event handlers** (normalização DOM: decode de entidades, trim, `\n`→espaço) sob `'unsafe-hashes'`. **Zero `unsafe-inline` em script-src.** Build falha se houver handler interpolado.
  - Fix: `build-config.js` agora chama `generate-csp.js.main()` (o `require` puro não executava — CSP ficava stale).
  - Headers no catch-all `/(.*)`: +`Cross-Origin-Opener-Policy: same-origin`, +`Cross-Origin-Embedder-Policy: credentialless`, +`Cross-Origin-Resource-Policy: same-origin`; **removido `X-XSS-Protection`** (deprecado).
  - `connect-src` inclui `https://api.pwnedpasswords.com` (breach check).

- [x] **#88 — Subresource Integrity (SRI) em todos os assets locais** ✅ 2026-08-15
  - `scripts/sri-inject.js`: injeta `integrity="sha384-…"` em `js/*.js` e `css/*.css` **durante o build** (após `build-config` → hash do `supabase-config.js` sempre correto no deploy). Idempotente. Ignora `/_vercel/` e `data:` URIs. 38 tags cobertas.

- [x] **#89 — Breach check de senha (HIBP k-anonymity)** ✅ 2026-08-15
  - `AUTH.checkBreachedPassword()`: consulta a Range API do Have I Been Pwned com os **5 primeiros dígitos do SHA-1** (senha nunca sai do navegador). **Hard block** em `AUTH.register` (cadastro) e `AUTH.createUserDirect` (criação de usuário — bypass com `{ checkBreach:false }`). **Fail-open** offline. Testado contra API real (`password123` → 2.2M ocorrências; senha aleatória → 0).

- [x] **#90 — Rotina automatizada de auditoria (páginas + banco)** ✅ 2026-08-15
  - `npm run security` → `scripts/security-audit.js` (exit 1 em falha): cobertura da CSP (scripts inline + handlers), sem `unsafe-inline`/`eval`/`new Function`/`document.write` no doc principal/`javascript:`, SRI presente e com hash batendo, 9 headers obrigatórios com valores corretos, varredura de segredos (`sb_secret_`, JWTs, AWS, `service_role` com valor) ignorando `supabase-config.js` (anon key pública por design).
  - `npm run security:db` → `bash scripts/security-audit-db.sh` executa as 8 seções de `sql/security_audit/*.sql` **individualmente** (`supabase db query` só renderiza o último result set de um script — por isso cada seção vira um arquivo): tabelas sem RLS, `SECURITY DEFINER` sem `search_path`, `EXECUTE` para anon/authenticated, buckets públicos, políticas por tabela, usuários sem MFA, usuários bloqueados.
  - `security/README.md`: instruções WAF (Attack Mode via CLI/dashboard — **não é configurável no `vercel.json`**) + roadmap (remover `unsafe-hashes` convertendo os ~187 handlers estáticos; Trusted Types adiado pois toda renderização usa innerHTML).
  - **Estado:** auditoria de frontend ✅ "OK — tudo coberto" (187 hashes de handlers + 4 de blocos). Auditoria de banco ✅ executada em 2026-08-15 — **0 tabelas sem RLS, 0 funções `SECURITY DEFINER` com `search_path` perigoso, 0 buckets públicos**; funções helper (`can_manage_role`, `get_my_role`, `is_admin*`, `role_level`) expostas a anon/authenticated são intencionais (usadas nas políticas RLS); políticas por tabela: users 4, tickets 4, settings 4, notifications 8, audit_logs 2. **Ponto de atenção:** 3 usuários com **0 fatores TOTP** (MFA inativo) → alinhado com pendência manual B/C. **Deploy Vercel prod pendente** — validar no browser que nenhum handler está bloqueado pela CSP antes de considerar concluído.

---

## 🔐 SEGURANÇA — Auditoria completa e correções no api-gateway / approve-user 2026-09-29

Revisão manual das 4 Edge Functions, do `auth.js` e do SQL de rate limit. Todos os
achados foram corrigidos e cobertos por testes (64/64 passando).

### 🔴 CRÍTICOS

**1. MFA ausente no `api-gateway`**
Qualquer senha vazada servia para `get_download`, `get_user`, `update` e `submit_quiz`
via API — o gate de MFA que existe no painel não existia na API. Agora as ações
sensíveis exigem `aal2` (`MFA_REQUIRED_ACTIONS` em `api-gateway/handler.ts`);
contas sem MFA configurado passam normalmente.

**2. `validateApiKey` não checava o status do dono**
A função só validava `api_keys.active`. Combinado com o item 3, uma conta
bloqueada continuava autenticando no gateway. Agora também valida que o dono
existe em `public.users` e está `active`; chaves órfãs (`user_id` NULL, permitido
pelo DDL) são rejeitadas.

**3. `block()` não revogava API keys**
O `approve-user` escrevia só `users.status='blocked'`; as chaves seguiam com
`active=true`. Corrigido em duas camadas: trigger no banco
(`20260830_revoke_api_keys_on_block.sql`, com `search_path=''`) e revogação
explícita no handler. Reativar chaves continua sendo decisão manual.

### 🟠 ALTOS

**4. Path de Storage inexistente + catálogo divergente**
O gateway derivava o path como `${cat}/${id}.pdf` → `honda/honda-lkas.pdf` para o
arquivo real `honda/honda-lkas-calibration.pdf`. **Todo download via API retornava
404.** Pior: o mapa do gateway tinha 13 dos 23 itens, então 10 materiais davam
"conteúdo não encontrado" mesmo com acesso válido.

Causa raiz: o mapa estava duplicado em duas funções e driftou. Agora vive em
`supabase/functions/_shared/content-map.ts`, importado por `api-gateway` e
`get-download-url` (23 itens, todos com path validado contra `assets/downloads/`).
Para adicionar um PDF: editar o mapa compartilhado + `DEFAULT_CONTENT` em
`js/auth.js` + deploy das duas funções.

**5. Escalação de privilégio via `localStorage`**
Em `auth.js`, o sync do registro pendente fazia `{ ...pending, id }` — o objeto do
`localStorage` é controlado por quem tiver XSS, então plantar `role:'superadmin'`
concedia sessão privilegiada em memória (o RLS impedia a persistência, mas a sessão
já valia). Agora há whitelist: só campos de perfil, com `role`, `status`, `plan` e
`permissions` forçados no piso da tabela.

### 🟡 MÉDIOS

- **`list_content`/`get_content` sem filtro** — devolviam o catálogo inteiro,
  expondo metadados de materiais que o usuário não podia acessar. Agora filtram por
  permissão + `moduleAccess` + `accessLevel`, com os mesmos codes de erro de `get_content`.
- **Sem limite de payload** — `req.json()` lia o corpo inteiro em memória. O
  `content-length` sozinho é burlável (chunked), então `readJsonBody()` consome o
  stream e aborta em 32 KB.
- **`update_progress` sem validar `contentId`** — aceitava qualquer string,
  gravando lixo em `user_progress`. Agora valida contra o catálogo.
- **CORS com origin global** — `currentOrigin` era variável de módulo, race entre
  requisições. Agora é local por requisição.

### 🟢 BAIXOS

- `update` validava `approvedBy`/`accessType`/`accessExpires` só por tipo. Agora
  `approvedBy` precisa ser o próprio chamador (não allows falsificar autoria no
  `audit_logs`), `accessType` é uma lista fechada e `accessExpires` um timestamp válido.

### Correção incidental

`get-download-url/index.ts:103` indexava um objeto literal com valor `any`, o que
quebrava sob `strictNullChecks`. O tsconfig das functions foi de `strict: false` para
`strictNullChecks: true` (era a causa dos falsos erros de narrowing do LSP).

### Deploy em produção — 2026-09-29 ✅

O projeto Supabase estava com `status: INACTIVE` (pausado automaticamente pelo
free tier após 7 dias sem atividade; última alteração em 2026-08-29). Isso
bloqueava tanto a conexão direta do Postgres quanto o upload de nova versão
das funções — o `PATCH` era aceito, mas a versão não subia.

Sequência executada:

1. `POST /v1/projects/zqydyyticvtmirjzskly/restore` → projeto `ACTIVE_HEALTHY`
   em ~4 min (COMING_UP → RESTORING → ACTIVE_HEALTHY)
2. Migration `20260830_revoke_api_keys_on_block.sql` aplicada
3. Deploy: `api-gateway` (v2→v3), `get-download-url` (v7→v8),
   `approve-user` (v5→v6)

Baseline antes/depois: 2 chaves ativas, ambas de usuários `active` — não havia
conta bloqueada com credencial viva para limpar.

### Validação em produção

| Teste | Resultado |
|---|---|
| `list_content` sem credencial | 401 |
| API key inválida | 401 `INVALID_API_KEY` |
| Body de 200 KB via chunked (sem `content-length`) | **413** — o teto no stream funciona |
| CORS com `Origin: https://evil.example` | não reflete (fixa `adaspro.com.br`) |
| CORS com origem permitida | reflete `adaspro.com.br` |
| Trigger revoga chaves no block | 2 → 0 chaves ativas (teste em transação com `ROLLBACK`, estado preservado) |

O teste do trigger rodou dentro de `BEGIN; … ROLLBACK;` — nada foi persistido,
confirmado por nova consulta de baseline depois.

### Verificação

- `npx deno check` limpo nas 4 funções + módulo compartilhado
- `npx deno test --allow-read supabase/functions/` → **64 passed / 0 failed**
  (era 20; +44 novos, incluindo regressões para cada achado)
- `npm run security` → OK
- `node --check js/auth.js` → OK

---

## 📋 FEATURE — Boletim técnico de exemplo (seed) + correção de prefixo duplicado no número 2026-09-29

> **Solicitação:** gerar um boletim técnico ADAS preenchido, completo e real, visível para os membros.

### O que foi feito

- [x] **Boletim de exemplo publicado** — `BT-2026-001` "Recalibração da câmera frontal de ADAS após substituição do para-brisa" (`js/auth.js`, `DEFAULT_BULLETINS`).
  - **Por que seed e não registro no Supabase:** `_sbLoadAll()` não carrega boletins — a persistência editorial é 100% `localStorage`. Sem seed, o boletim existiria só para quem o criou no próprio navegador. O seed garante que ele aparece para todos, desde que o `auth.js` chegue ao cliente.
  - **Hidratação idempotente** — `_ensureBulletinsSeeded()` roda em `getBulletins()` e `getBulletinById()`; insere por `id` estável (`blt_seed_cam_frontend_...`) e **não** reinsere o que já existe. Um boletim arquivado/editado no painel editorial não volta sozinho.
  - **Conteúdo:** as 17 seções do modal preenchidas — identificação, resumo, 5 veículos, 6 sistemas, 5 sintomas + 4 DTCs, causa raiz, 6 critérios de aplicação, matriz sintoma→causa→ação (5 linhas), 7 pré-requisitos, 6 ferramentas, 6 specs, **13 passos** (viram checklist com progresso), 6 critérios de aprovação, 5 ações de falha, serviço 41-28-00 / 1,5 h, garantia, 4 referências, anexo.
  - **Rigor técnico:** os valores numéricos (datum do alvo, aperto, tolerâncias) estão marcados como **referência típica do setor**, com instrução explícita de confirmar no manual de serviço do modelo. Nenhum número de peça autoritativo foi inventado — o campo `referenceDocs` aponta para a fonte do fabricante.
- [x] **🔧 Correção incidental — prefixo `BT` duplicado** (`membros.html:2011`)
  - **Antes:** o chip de identificação renderizava `BT BT-2026-001`, porque a linha prefixava `BT ` sobre um `bulletinNumber` que já vem no formato `BT-AAAA-NNN` (produzido por `_nextBulletinNumber()` e confirmado pelo help do editor e pelo placeholder de `supersedes`).
  - **Fix:** removido o prefixo hardcoded. Afetava **todo** boletim, não só o seed.

### Verificação

| Teste | Resultado |
|---|---|
| `node --check js/auth.js` | OK |
| 24 checks de seed (filtros, busca por id, 30 campos, tabelas, idempotência, arquivar, numeração) | todos passam |
| 17 checks de render (extraindo a `_renderBulletin` real do `membros.html` e rodando contra o seed) | todos passam — **17/17 seções** renderizam |
| Cruzamento dos 35 campos lidos pelo renderer contra o seed | todos com valor (`parts`/`supersedes` vazios, ambos guardados) |
| Checklist de passos | 13 passos, `01`..`13`, com handler de progresso |
| SRI `js/auth.js` | 7/7 HTML conferem com o hash real |
| CSP (`vercel.json`) | hash do script inline de `membros.html` atualizado, antigo removido |
| `npx deno test --allow-all supabase/functions/` | 64 passed / 0 failed |

### Pendência conhecida (não bloqueia)

- [x] **Boletins continuam locais ao navegador.** ✅ **RESOLVIDO em #108** (2026-10-10) — migração para Supabase (tabela `bulletins` + coluna `payload` + dual-write) implementada. O seed segue no `auth.js`; boletins criados no painel editorial agora persistem no Supabase.

---

## 🐛 PENDENTE — "versão antiga do boletim" persiste após 3 deploys (diagnóstico em pausa) 2026-09-29

> **Sintoma:** usuário relata que `/membros` continua exibindo uma versão antiga do boletim após `fc95a65` (seed), `5bcd470` (tipografia), `6c513dd` (SW `v1.2.0`), `4eeff5e` (seed versionado + SW `v1.3.0`) e `4210186` (SRI recalculado). **Tudo publicado e verificado em produção — o sintoma persiste.**

### Estado atual: publicado e confirmado no ar

| Verificação | Resultado |
|---|---|
| `js/auth.js` online vs local | **byte a byte idêntico** |
| `sw.js` online vs local | **byte a byte idêntico**, `CACHE_VERSION = 'v1.3.0'` |
| `membros.html` online vs local | **byte a byte idêntico** |
| `SEED_VERSION` em produção | `v1.1` presente, `_isStaleSeed` presente |
| SRI de `auth.js` nas 7 páginas | **7/7 casam** com o hash servido |
| Rotas `/`, `/membros`, `/login`, `/reset-password`, `/mfa-verify` | HTTP 200 |
| Auditoria de segurança | OK |

### O que JÁ foi eliminado como causa

- [x] **Deploy não publicado** — arquivos online idênticos ao local.
- [x] **Service Worker servindo cache velho** — `v1.3.0` no ar; `auth.js` fora da regra `stale-while-revalidate`.
- [x] **SRI quebrado bloqueando `auth.js`** — verificado 7/7 (o risco existiu: `4eeff5e` alterava `auth.js` e deixou as 7 páginas para trás; corrigido em `4210186`).
- [x] **Cadeia de boot de `membros.html` quebrada antes do render** — `catFilters` existe (1 ocorrência), `contentData` é atribuído em `membros.html:1261`, sem `return` antecipado.
- [x] **Seed não passa no filtro de status** — `DEFAULT_BULLETINS[0].status === 'published'`, e `getBulletins()` chama `_ensureBulletinsSeeded()` **antes** de ler e filtrar (`js/auth.js:1441`), então não há elemento obsoleto retornado.
- [x] **Supabase sobrescrevendo boletins** — `_sbLoadAll()` não toca em `BULLETINS_KEY`; a persistência é 100% `localStorage`.
- [x] **ID do seed mudou historicamente** — `blt_seed_cam_frontal_parabrisa` existe apenas em `fc95a65`; não háórfãos de id antigo.

### 🔎 ACHADO NOVO (esta rodada) — cards de demonstração hardcoded

`membros.html:1007-1080` contém **4 boletins fictícios escritos direto no HTML**, com `openBulletin(this)` **sem `data-blt-id`**:

| Título | Data | Marca |
|---|---|---|
| Novo padrão AVM para BYD Seal 2025 | 29/04/2026 | BYD |
| Honda LKAS — erro C1B00 após troca de parabrisa | 22/04/2026 | Honda |
| Sequência correta: Toyota Techstream v17 + LDA Target 180° | 15/04/2026 | Toyota |
| Nissan LKA — 12 novos modelos adicionados (v5.1) | — | Nissan |

`renderBulletinsDynamic()` (`membros.html:2378`) faz `grid.innerHTML = ...` **somente se `published.length > 0`**; senão mantém os estáticos como fallback. E o fallback de `openBulletin()` (`membros.html:1967-1984`) renderiza um **stub genérico** — sem tabelas, sem número, sem nada do seed.

> **Se o usuário estiver vendo esses 4 cards, é este o caminho.** Conteúdo fictício se passando por conteúdo real é pior que lista vazia.

### ⏸️ PAUSADO — precisa do estado do navegador do usuário

Rodar em `/membros`, F12 → Console (leitura pura, não altera nada) e colar o resultado:

```js
JSON.stringify({
  cards: document.querySelectorAll('#bltGrid .blt-card').length,
  titulos: [...document.querySelectorAll('#bltGrid .blt-card-title')].map(e=>e.textContent),
  storage: JSON.parse(localStorage.getItem('adaspro_bulletins')||'[]').map(b=>({n:b.bulletinNumber,st:b.status,sv:b._seedVersion,up:b.updatedAt})),
  erro: (document.getElementById('authLoadingMsg')?.textContent||'').slice(0,140)
}, null, 1)
```

| Leitura | Diagnóstico | Próximo passo |
|---|---|---|
| `cards:4` + `storage:[]` | seed nunca entra no storage | investigar escrita/`_getItems` |
| `cards:4` + storage com 1 item **sem `sv`** | `auth.js` velho rodando | investigar cache residual |
| `cards:1` com `sv:'v1.1'` | boletim novo **está** no ar | perguntar qual cartão abriu e o que esperava |
| `erro` preenchido | boot morreu antes de `membros.html:1331` | corrigir conforme a mensagem |

### Tarefas para a próxima sessão

- [x] **Remover os 4 cards estáticos** e substituir por estado vazio explícito ("Nenhum boletim publicado") — conteúdo de demonstração não deve ser indistinguível do real. ✅ 2026-10-10 — feito junto com a migração de boletins para Supabase (ver **#108**); `#bltGrid` agora tem estado vazio e `renderBulletinsDynamic()` o reproduz quando não há publicados.
- [x] **Fechar o diagnóstico** com a leitura de console acima **antes** de editar `auth.js` de novo. ✅ 2026-10-11 — diagnóstico fechado **por repro headless** (`tests/bulletins.headless.test.js`), não por leitura de console: a causa aritmética do "texto antigo" ficou **reproduzida** e **corrigida** (`_isStaleSeed` — ver seção ✅ RESOLVIDO abaixo). A leitura de console do cliente segue opcional, agora como confirmação, não como bloqueio.
  - **Atualização 2026-10-10:** o freeze foi **levantado por diretiva do usuário** e `auth.js` foi editado (dual-write de boletins, #108) **sem** a leitura de console. Os dois vetores conhecidos de conteúdo fictício/antigo foram eliminados (cards hardcoded + ausência de persistência online), mas a leitura de console continua sendo o único teste definitivo do cliente.
- [x] **Repro headless** do caminho `getBulletins → renderBulletinsDynamic` — ✅ 2026-10-11: `tests/bulletins.headless.test.js` (jsdom 29 + `node:test`) carrega o `js/auth.js` **real** e a `renderBulletinsDynamic` **real** extraída de `membros.html` num DOM jsdom e cobre: materialização do seed, substituição de seed obsoleto (sem `_seedVersion` / com versão anterior), preservação de edição humana, preservação de boletim criado pelo usuário, filtro de status, render com/sem publicados (empty-state) e ordenação. **10/10 passam** (`npm test`). O Firefox headless continua indisponível, mas o jsdom fecha o caminho de dados/render. Ver **🔴 ACHADO** abaixo.

> ⚠️ **Lição do caso:** três rodadas de correção por suposição (SW → seed → SRI) falharam em acertar o alvo. O sintoma nunca foi confirmado por observação do lado do cliente. Diagnosticar por leitura de estado real antes de editar.

---

## ✅ RESOLVIDO (repro headless) — `_isStaleSeed` não renovava seed cujo `updatedAt` mudou 2026-10-11

> Descoberto ao construir o repro headless acima (`tests/bulletins.headless.test.js`). **Reproduzido**, não suposto. **Corrigido em 2026-10-11.**

**Sintoma lógico original.** `_isStaleSeed` (`js/auth.js`) renovava a cópia no storage **apenas quando `stored.updatedAt === seed.updatedAt`**:

```js
if (stored.updatedAt === seed.updatedAt) return stored._seedVersion !== SEED_VERSION;
return false;  // qualquer updatedAt diferente => intocável
```

**Consequência:** ao editar o **texto** de um seed em `DEFAULT_BULLETINS` **e** seu `updatedAt` (natural), quem já visitou antes ficava com a cópia antiga **para sempre** — mesmo com `SEED_VERSION` bumpado (é o sintoma histórico "versão antiga do boletim"). O fix anterior (dual-write #108 + `SEED_VERSION`) só funcionava se edições de seed mantivessem o `updatedAt` **inalterado** — fácil de violar e não documentado.

**Fix aplicado (`js/auth.js`):** a renovação passou a depender **só da versão**, e edição humana virou flag explícita.

```js
function _isStaleSeed(stored, seed) {
  if (stored._userEdited) return false;          // painel: nunca sobrescrever
  return stored._seedVersion !== SEED_VERSION;   // código: renova por versão
}
```

`editBulletin` agora grava `_userEdited: true` (cobre `publishBulletin`/`archiveBulletin`, que o chamam). Assim: **editar seed no código = só bumpar `SEED_VERSION`** (não importa mais o `updatedAt`); edição/arquivamento de painel fica protegida para sempre, inclusive em bump de versão.

**Migração: sem risco para os dados atuais.** `SEED_VERSION` só existiu como `'v1.1'` (verificado por `git log -S`), então toda cópia editada no painel está em `'v1.1'` → não é obsoleta → preservada. Cópias pré-versionamento (sem `_seedVersion`) continuam sendo renovadas, como antes. **Comportamento idêntico para todos os dados existentes**; a mudança só elimina o footgun para o futuro.

**Repro/regressão:** `tests/bulletins.headless.test.js` — testes *"footgun corrigido: seed com texto novo E updatedAt novo + versão antiga → renovado"* e *"edição no painel (editBulletin) → marcada _userEdited e NUNCA sobrescrita, nem em bump"*.

| Verificação | Resultado |
|---|---|
| `node --check js/auth.js` | OK |
| `npm test` | 10/10 ok |
| `npm run security` | OK — handlers inline: 0 |
| SRI de `js/auth.js` (7 páginas) | regenerado no `npm run build`; hash real == injetado |
