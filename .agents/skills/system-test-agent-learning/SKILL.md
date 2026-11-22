---
name: system-test-agent-learning
description: >
  Run, diagnose, and evolve the ADAS PRO Playwright system test agent with
  evidence-driven self-learning. Use when executing system-test-agent runs,
  triaging failures from report.md/learnings.json, improving scenarios, or
  adding exploratory persona-based coverage across all ADAS PRO screens. Also
  use when auth/rate-limit causes cascading skips, when reports need flaky/infra
  classification, or when turning test findings into fixes and reusable
  knowledge.
origin: ECC
metadata:
  author: ADAS PRO + ECC
  version: "1.0"
---

# System Test Agent Learning Loop

This skill captures the proven workflow for running the ADAS PRO system test
agent, learning from its reports, fixing real failures, and evolving coverage.

## When to Activate

- Running `npm run test:agent` or targeted `TEST_ONLY=...` runs
- Triaging `reports/system-test-agent/<ts>/report.md` or `learnings.json`
- Auth prelogin fails / Supabase rate limit causes skips
- Adding new scenarios or exploratory persona passes
- Promoting a repeated failure pattern into a fix or reusable rule

## Golden Path

1. **Preflight auth/cache**
   - Confirm env vars: `TEST_BASE_URL`, `TEST_USER_EMAIL`, `TEST_USER_PASSWORD`.
   - Reuse `reports/system-test-agent/.auth-state.json` when fresh
     (`TEST_AUTH_CACHE_TTL_MS`, default 30 min).
   - If prelogin fails, do **not** rerun all auth scenarios in a tight loop;
     save a fresh storageState once, then rerun.

2. **Run targeted first, then full**
   - Target: `TEST_ONLY=admin` or `TEST_ONLY=exploratory`.
   - Full: `npm run test:agent`.
   - Exploratory 10x: `TEST_ONLY=exploratory TEST_EXPLORATORY_ROUNDS=10 npm run test:agent`.

3. **Read evidence, not just summary**
   - Check `report.md`, `report.json`, `learnings.json`, and screenshots.
   - Use `learnings-history.json` (root reports dir) for flaky/stable trends.
   - Classify: `product-or-assertion`, `selector-or-ui`, `layout`, `infra-auth`,
     `infra-network`.

4. **Fix by class**
   - `infra-auth`: cooldown, cache storageState, avoid login cascade, mark
     auth-dependent tests.
   - `selector-or-ui`: use visible locator, `scrollIntoViewIfNeeded`, `force`
     only when justified, wait for stable state.
   - `product-or-assertion`: reproduce, fix product code, rebuild, deploy,
     rerun targeted test.
   - `flaky`: add stability wait, block service workers if stale cache, reduce
     timing assumptions.

5. **Verify and capture**
   - Rerun targeted scenario, then full confirmation.
   - Record delta (pass/fail/skip, categories, fixed IDs).
   - Harvest reusable lesson as skill/memory only when promotion rule is met.

## Exploratory Persona Model (10x)

Vary behavior, not just selectors:
- **Curioso**: explore all public screens, nav, links.
- **Apressado**: double-click/rapid submit.
- **Mobile**: 390x844 viewport, overflow checks.
- **Teclado**: Tab/focus/escape.
- **Dados inválidos**: long/special/empty inputs.
- **Navegação confusa**: back/forward/refresh/deep-link guard.
- **Admin power user**: tabs, filters, permission modal.
- **Membro engajado**: boletins deep link, search/sort/filter.
- **Superadmin gestor**: drawers/modals/navigation.
- **Edge recuperação**: reset/mfa/verificar/api-docs/email-config states.

## What Didn't Work (Dead Ends)

- **Polling shell output repeatedly** while waiting for long tests — wastes
  turns; launch background and wait for completion notification.
- **Re-logging in every scenario/test** — triggers Supabase Auth rate limit and
  creates cascading false failures. Use one prelogin + cached `storageState`.
- **Ignoring `createUserDirect` return value** in UI — showed false success.
  Always check `res.ok` and surface `res.msg/error`.
- **Assuming supabase-js `functions.invoke` works in browser when edge function
  CORS omits `apikey`** — preflight fails with `FunctionsFetchError`. Workaround:
  direct `fetch` with `Authorization` + `Content-Type` only; fix CORS on deploy.
- **Trusting SW-cached pages for verification** — can test stale assets. Use
  `serviceWorkers: 'block'` in Playwright contexts for diagnosis.

## Promotion Rule (Verified)

- **Passing check**: Agent runs produced reports; fixes verified in production.
  Confirmation run `2026-11-22T01-27-05-651Z` reached 26/28 pass, 0 product
  failures, 2 infra-auth login-test failures only.
- **Named failure patterns**: auth rate-limit cascade; CORS preflight `apikey`
  rejection; SW stale cache; UI ignoring async result; brittle modal locator.
- **Ruled-out dead-ends**: see "What Didn't Work".

## Gotchas

- Do **not** hardcode credentials or secrets in scripts/reports. Use env vars.
- `reports/system-test-agent/` is gitignored; commit only agent code/skills.
- `TEST_ALLOW_DESTRUCTIVE=false` by default; keep writes guarded.
- Edge Function deploy needs Supabase CLI auth; frontend can carry temporary
  workaround but deploy the real CORS fix.
- When a fix changes inline scripts, regenerate CSP/SRI/build before deploy.
