# ADAS PRO - System Test Agent

Agente automatizado de testes E2E/smoke para validar o sistema ADAS PRO (landing + admin + superadmin + membros + auth + boletins + auditoria).

## Segurança e limites

- **Sem segredos no código**: credenciais somente via variáveis de ambiente.
- **Destrutivo desativado por padrão**: `TEST_ALLOW_DESTRUCTIVE=true` apenas quando você quiser ações destrutivas.
- **Escritas controladas**: `TEST_ALLOW_WRITES` controla ações que alteram estado (default: `true` no config atual; defina `false` para modo somente leitura).
- **Usuário alvo explícito**: use `TEST_TARGET_USER_EMAIL` para testes de permissão/bloqueio em usuário específico, evitando alterar conta aleatória.
- **Relatórios locais**: salvos em `reports/system-test-agent/<timestamp>/` (ignorado pelo git).

> "Acesso total" aqui significa **cobertura ampla de cenários**, não bypass de segurança. O agente usa fluxos normais da UI/API pública.

## Instalação

```bash
npm i -D @playwright/test
npx playwright install chromium
```

## Execução

```bash
TEST_BASE_URL=https://adaspro.com.br \
TEST_USER_EMAIL="espinozatecnico@gmail.com" \
TEST_USER_PASSWORD="SUA_SENHA" \
TEST_TARGET_USER_EMAIL="usuario.teste@exemplo.com" \
npm run test:agent
```

### Variáveis úteis

| Variável | Descrição | Padrão |
|---|---|---|
| `TEST_BASE_URL` | URL base | `https://adaspro.com.br` |
| `TEST_USER_EMAIL` / `TEST_USER_PASSWORD` | Credencial padrão (superadmin) | vazio |
| `TEST_SUPERADMIN_EMAIL/PASSWORD` | Superadmin explícito | fallback para TEST_USER_* |
| `TEST_ADMIN_EMAIL/PASSWORD` | Admin | vazio |
| `TEST_GESTOR_EMAIL/PASSWORD` | Gestor | vazio |
| `TEST_MEMBER_EMAIL/PASSWORD` | Membro | vazio |
| `TEST_TARGET_USER_EMAIL` | Usuário alvo para ações admin | vazio |
| `TEST_HEADLESS` | `false` para ver browser | `true` |
| `TEST_TIMEOUT` | Timeout por ação (ms) | `30000` |
| `TEST_ALLOW_WRITES` | Permite ações de escrita | `true` |
| `TEST_ALLOW_DESTRUCTIVE` | Permite ações destrutivas | `false` |
| `TEST_ONLY` | Filtra cenários/testes por substring (vírgula) | vazio |
| `TEST_SKIP` | Pula cenários/testes (vírgula) | vazio |
| `TEST_OUTPUT_DIR` | Diretório de relatórios | `reports/system-test-agent` |

## Exemplos

```bash
# Apenas admin
TEST_ONLY=admin npm run test:agent

# Pular responsivo e API
TEST_SKIP=responsive,api npm run test:agent

# Modo visível
npm run test:agent:headed
```

## Saídas

Cada execução cria `reports/system-test-agent/<timestamp>/` com:
- `report.json` - resultado estruturado para análise automatizada
- `report.md` - resumo legível (falhas, esperado x observado, dica de correção)
- `report.html` - visualização rápida
- `run.log` / `events.log` - logs de execução
- `screenshots/` - evidências por etapa/falha

## Cobertura atual

- Smoke/public pages
- Auth/login/logout/reset
- Admin: dashboard, usuários, modal permissões, bulk actions, salvar permissões (guardado), auditoria
- Superadmin: carregamento e gestão básica
- Membros: carregamento e boletins (UI/busca/filtro)
- Auditoria/atividade
- API/assets seguros (config público sem segredos)
- Responsivo/layout sanity

## Expandindo

Adicione um arquivo em `scripts/test-agent/scenarios/*.mjs` exportando `{ id, name, tests: [{ id, expected, fixHint, run }] }` e registre em `scenarios/index.mjs`.
