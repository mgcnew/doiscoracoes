#!/usr/bin/env bash
# Publica o sistema na VPS (EST-04): envia o código desta máquina e reconstrói os serviços lá.
# O .env da VPS (senhas e endereço) fica só no servidor e nunca é enviado nem apagado.
# Uso: infra/vps/publicar.sh            (VPS padrão)
#      VPS=root@1.2.3.4 infra/vps/publicar.sh
set -euo pipefail

VPS="${VPS:-root@79.182.161.40}"
CHAVE="${CHAVE:-$HOME/.ssh/doiscoracoes_vps}"
DESTINO=/opt/doiscoracoes
SSH=(ssh -i "$CHAVE" -o BatchMode=yes "$VPS")

cd "$(dirname "$0")/../.."

if [ -n "$(git status --porcelain)" ]; then
  echo "Aviso: há mudanças sem commit; elas vão junto." >&2
fi
VERSAO="$(git rev-parse --short HEAD)"
echo "Publicando $VERSAO em $VPS..."

"${SSH[@]}" "mkdir -p $DESTINO"
rsync -az --delete \
  -e "ssh -i $CHAVE -o BatchMode=yes" \
  --include '.env.prod.example' \
  --exclude '.git/' --exclude 'node_modules/' --exclude 'dist/' \
  --exclude '.env' --exclude '.env.*' \
  --exclude 'frontend/test-results/' --exclude 'frontend/playwright-report/' \
  --exclude 'backend/arquivos/' --exclude 'coverage/' \
  ./ "$VPS:$DESTINO/"

"${SSH[@]}" "cd $DESTINO && echo $VERSAO > VERSAO && \
  test -f .env || { echo 'Falta o .env na VPS (modelo: .env.prod.example).' >&2; exit 1; } && \
  docker compose -f docker-compose.prod.yml up -d --build --remove-orphans && \
  docker image prune -f >/dev/null && \
  docker compose -f docker-compose.prod.yml ps"
