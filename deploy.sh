#!/usr/bin/env bash

# ⛔ DESARMADO 2026-07-22 (Onda 3): este app roda em DOCKER desde 21/07 — este
# script faria `pm2 restart` do processo PARADO e conflitaria a porta com o
# container (split-brain). Deploy correto: ./redeploy-docker.sh
# Forçar o legado conscientemente: FORCE_LEGACY_DEPLOY=1 ./deploy.sh
if [ -z "${FORCE_LEGACY_DEPLOY:-}" ]; then
  echo "⛔ deploy.sh legado DESARMADO — app é Docker. Use: ./redeploy-docker.sh" >&2
  exit 2
fi

# =============================================================================
# deploy.sh — Scanner Clínico (skill /ship: deploy com prova de vida)
# =============================================================================
# Arquitetura (inspecionada em 2026-07-07):
#   - Frontend: Vite + TS na raiz. `npm run build` = `tsc -b && vite build` → dist/
#     (dist/ inclui modelo/ — os .task do MediaPipe vêm de public/).
#   - Servido por: nginx, docroot /var/www/scanner.licitatech.online
#     (conf: /etc/nginx/sites-available/scanner.licitatech.online).
#   - API: server/ (Express + Prisma + tsx, SEM etapa de build — tsx roda TS direto),
#     pm2 "scanner-clinico-api" (cwd server/), nginx /api/ → 127.0.0.1:7611.
#     Health: GET /api/health → {"ok":true,...} (checa o banco de verdade).
#   - Testes: vitest — raiz (tests/*.test.ts, ~31 arquivos) + server/tests (~8 arquivos,
#     usa banco SQLite DE TESTE criado/derrubado pelo globalSetup — não toca produção).
#
# Prova de vida: https://scanner.licitatech.online/build-id.txt == BUILD_ID local
#                + /api/health público {"ok":true} + pm2 online com uptime resetado.
# =============================================================================
set -euo pipefail

PROJECT_NAME="scanner-clinico"
PROJECT_DIR="/root/scanner-clinico"
PM2_APP="scanner-clinico-api"
DOCROOT="/var/www/scanner.licitatech.online"       # confirmado no nginx (root do server block)
PUBLIC_URL="https://scanner.licitatech.online"
STATE_DIR="/root/.deploy-state/${PROJECT_NAME}"    # markers fora do repo (não suja o git)
DEPLOY_START_MS=$(date +%s%3N)

log()  { printf '\n\033[1;36m[deploy %s]\033[0m %s\n' "$PROJECT_NAME" "$*"; }
ok()   { printf '  ✅ %s\n' "$*"; }
warn() { printf '  ⚠️  %s\n' "$*"; }
notify_orion() { command -v orion-send >/dev/null 2>&1 && orion-send --text "$1" >/dev/null 2>&1 || true; }
die() {
  printf '\n❌ DEPLOY FALHOU (%s): %s\n' "$PROJECT_NAME" "$*" >&2
  printf '   A PRODUÇÃO PODE ESTAR NA VERSÃO ANTIGA. Não considere este deploy feito.\n' >&2
  notify_orion "❌ deploy ${PROJECT_NAME} FALHOU: $* — prod possivelmente na versão antiga"
  trap - ERR; exit 1
}
on_err() {
  printf '\n❌ DEPLOY FALHOU (%s) na linha %s.\n' "$PROJECT_NAME" "$1" >&2
  notify_orion "❌ deploy ${PROJECT_NAME}: erro na linha $1 do deploy.sh — prod possivelmente na versão antiga"
}
trap 'on_err $LINENO' ERR

wait_http() { # $1=url $2=trecho esperado (vazio = só 200) $3=tentativas $4=pausa(s)
  local url=$1 expect=${2:-} tries=${3:-10} pause=${4:-3} body
  for _ in $(seq 1 "$tries"); do
    body=$(curl -fsS --max-time 10 "$url" 2>/dev/null) || { sleep "$pause"; continue; }
    if [ -z "$expect" ] || printf '%s' "$body" | grep -qF -- "$expect"; then return 0; fi
    sleep "$pause"
  done
  return 1
}

deps_if_changed() { # $1=dir com package-lock.json  $2=nome do marker
  local dir=$1 name=$2 marker hash
  marker="${STATE_DIR}/${name}.sha"
  hash=$(sha256sum "${dir}/package-lock.json" | cut -d' ' -f1)
  if [ ! -d "${dir}/node_modules" ] || [ ! -f "$marker" ] || [ "$(cat "$marker")" != "$hash" ]; then
    log "(deps ${name}) lockfile mudou (ou 1ª vez) — npm ci"
    (cd "$dir" && npm ci) || die "npm ci falhou em ${dir}"
    printf '%s' "$hash" > "$marker"
    ok "dependências de ${name} atualizadas"
  else
    ok "dependências de ${name} em dia"
  fi
}

cd "$PROJECT_DIR"
mkdir -p "$STATE_DIR"

# ── BUILD_ID: git short + timestamp UTC (identifica ESTE deploy) ─────────────
GIT_SHA=$(git rev-parse --short HEAD) || die "git rev-parse falhou"
BUILD_ID="${GIT_SHA}-$(date -u +%Y%m%d-%H%M%SZ)"
log "build id: ${BUILD_ID}"

# ── (a) alerta de mudanças não commitadas ────────────────────────────────────
DIRTY=$(git status --porcelain | grep -vE '^\?\? (VERSION|deploy\.sh)$' || true)
if [ -n "$DIRTY" ]; then
  warn "há mudanças NÃO COMMITADAS — o BUILD_ID (${GIT_SHA}) não representa 100% do que vai pro ar:"
  printf '%s\n' "$DIRTY" | head -15
else
  ok "working tree limpo"
fi

# ── deps (raiz = frontend; server = API) — só quando o lock mudar ────────────
deps_if_changed "$PROJECT_DIR" "root"
deps_if_changed "${PROJECT_DIR}/server" "server"

# prisma generate só quando o schema mudar (client do Prisma fica em node_modules)
SCHEMA="${PROJECT_DIR}/server/prisma/schema.prisma"
if [ -f "$SCHEMA" ]; then
  SCHEMA_HASH=$(sha256sum "$SCHEMA" | cut -d' ' -f1)
  SCHEMA_MARKER="${STATE_DIR}/schema.sha"
  if [ ! -f "$SCHEMA_MARKER" ] || [ "$(cat "$SCHEMA_MARKER")" != "$SCHEMA_HASH" ]; then
    log "(prisma) schema mudou — npx prisma generate"
    (cd server && npx prisma generate) || die "prisma generate falhou"
    # sincroniza o schema no banco de produção. SEM --accept-data-loss de propósito: mudanças
    # ADITIVAS (tabela/coluna nova) passam; mudanças destrutivas ABORTAM o deploy, exigindo
    # migração manual pensada em vez de perder dados silenciosamente.
    log "(prisma) sincronizando schema no banco — npx prisma db push"
    (cd server && npx prisma db push --skip-generate) || die "prisma db push falhou (mudança destrutiva? migre à mão)"
    printf '%s' "$SCHEMA_HASH" > "$SCHEMA_MARKER"
    ok "prisma client regenerado + schema sincronizado no banco"
  else
    ok "prisma client em dia (schema sem mudança)"
  fi
fi

# ── (b) testes — falhou = ABORTA ─────────────────────────────────────────────
log "(testes frontend) npm test  # vitest, tests/*.test.ts"
npm test || die "testes do frontend falharam"
ok "testes do frontend passaram"

log "(testes API) cd server && npm test  # vitest, banco SQLite de teste isolado"
(cd server && npm test) || die "testes da API falharam"
ok "testes da API passaram"

# ── (c) build do frontend (2 passos: tsc -b && vite build → dist/) ───────────
log "(build) npm run build"
npm run build || die "build falhou (tsc -b && vite build)"
[ -f dist/index.html ] || die "build não gerou dist/index.html"
ok "build ok (dist/ gerado, inclui modelo/ vindo de public/)"

# ── (d) BUILD_ID em arquivo que a produção serve ─────────────────────────────
printf '%s\n' "$BUILD_ID" > dist/build-id.txt
printf '%s\n' "$BUILD_ID" > VERSION   # auditoria local: o que DEVERIA estar no ar

# ── publicação: dist/ → docroot do nginx ─────────────────────────────────────
# rsync --delete é seguro aqui: dist/ contém TUDO que o docroot precisa
# (assets/, modelo/, index.html) — conferido em 2026-07-07.
# O ambiente de automação pode usar umask restritivo e gerar arquivos 600; o nginx
# roda sem root e precisa de leitura. Normaliza somente o artefato público dist/.
chmod -R a+rX dist/ || die "não foi possível normalizar permissões públicas de dist/"
log "(publicação) rsync dist/ → ${DOCROOT}/"
rsync -a --delete dist/ "${DOCROOT}/" || die "rsync pro docroot falhou"
ok "estáticos publicados no docroot"

# ── (e) restart da API — SÓ depois do build/publicação ok ────────────────────
# A API roda tsx direto do source (sem build) — restart já ativa o código novo.
# (app foi startado ad-hoc no pm2, sem ecosystem file — restart pelo nome.)
log "(restart) pm2 restart ${PM2_APP}"
pm2 restart "$PM2_APP" >/dev/null || die "pm2 restart ${PM2_APP} falhou"
sleep 2
# pm2 jlist expõe env (secrets) no JSON — filtrar com jq, NUNCA ecoar o JSON bruto.
read -r P_STATUS P_UPTIME < <(pm2 jlist 2>/dev/null | jq -r --arg n "$PM2_APP" \
  '.[] | select(.name==$n) | "\(.pm2_env.status) \(.pm2_env.pm_uptime)"') || true
[ "${P_STATUS:-}" = "online" ] || die "pm2 '${PM2_APP}' não está online (status: ${P_STATUS:-desconhecido})"
[ "${P_UPTIME:-0}" -ge $((DEPLOY_START_MS - 5000)) ] || die "uptime do pm2 NÃO resetou — a API antiga continua no ar"
ok "pm2 online, API reiniciada agora (uptime resetado)"

# ── (f) VERIFICAÇÃO: a produção REAL está servindo o build novo? ─────────────
log "(verificação) ${PUBLIC_URL}/build-id.txt deve conter ${BUILD_ID}"
wait_http "${PUBLIC_URL}/build-id.txt" "$BUILD_ID" 10 3 \
  || die "produção NÃO está servindo o build ${BUILD_ID} — conferido em ${PUBLIC_URL}/build-id.txt"
ok "produção confirmada servindo o build ${BUILD_ID}"

# smoke test da API pelo caminho público (nginx → :7611 → Prisma/SELECT 1)
log "(smoke) ${PUBLIC_URL}/api/health"
wait_http "${PUBLIC_URL}/api/health" '"ok":true' 15 3 \
  || die "API não respondeu {\"ok\":true} em ${PUBLIC_URL}/api/health"
ok "API saudável (health com banco ok)"

# ── (g) resumo + Orion ───────────────────────────────────────────────────────
log "RESUMO"
printf '  ─────────────────────────────────────────────\n'
printf '  ✅ DEPLOY OK — %s\n' "$PROJECT_NAME"
printf '     build:  %s\n' "$BUILD_ID"
printf '     testes: frontend + API passaram\n'
printf '     prova:  %s/build-id.txt == build local\n' "$PUBLIC_URL"
printf '     api:    /api/health ok, pm2 %s reiniciado\n' "$PM2_APP"
printf '  ─────────────────────────────────────────────\n'
notify_orion "🚀 ${PROJECT_NAME} deployado — build ${BUILD_ID} confirmado em prod (scanner.licitatech.online)"
ok "Orion avisado"
