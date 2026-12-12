#!/usr/bin/env bash
# EST-02: grava a chave do Google Maps (Routes API) na VPS, sem ela aparecer na tela nem no histórico.
# Pede a chave escondida, testa uma rota a partir da própria VPS (a chave só vale para o IP dela),
# grava GOOGLE_MAPS_CHAVE no .env do servidor e reinicia só a API.
# Uso, desta máquina: infra/vps/chave-google.sh
set -euo pipefail

VPS="${VPS:-root@79.182.161.40}"
CHAVE_SSH="${CHAVE:-$HOME/.ssh/doiscoracoes_vps}"
DESTINO=/opt/doiscoracoes

read -rsp "Cole a chave do Google Maps e aperte Enter (não aparece na tela): " GOOGLE
echo
GOOGLE="$(printf '%s' "$GOOGLE" | tr -d '[:space:]')"
if [[ ! "$GOOGLE" =~ ^AIza[0-9A-Za-z_-]{30,}$ ]]; then
  echo "Isso não parece uma chave do Google (começa com AIza). Nada foi gravado." >&2
  exit 1
fi

# A chave vai na primeira linha da entrada do ssh, nunca na linha de comando (não fica em lista de
# processos nem no histórico); o resto da entrada é o roteiro que roda na VPS.
{
  printf '%s\n' "$GOOGLE"
  cat <<EOF_REMOTO
set -euo pipefail
cd $DESTINO
echo "Testando a chave a partir da VPS..."
RESP="\$(curl -s -X POST 'https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix' \
  -H 'content-type: application/json' -H "x-goog-api-key: \$K" \
  -H 'x-goog-fieldmask: condition,distanceMeters,status' \
  -d '{"origins":[{"waypoint":{"address":"Praça da Sé, São Paulo, SP"}}],"destinations":[{"waypoint":{"address":"Avenida Paulista, 1000, São Paulo, SP"}}],"travelMode":"DRIVE","routingPreference":"TRAFFIC_UNAWARE"}')"
if ! printf '%s' "\$RESP" | grep -q 'ROUTE_EXISTS'; then
  echo "O Google não aceitou a chave. Resposta:"
  printf '%s\n' "\$RESP" | head -c 600; echo
  echo "Confira: Routes API ativada, faturamento ligado e a restrição de IP com 79.182.161.40. Nada foi gravado."
  exit 1
fi
echo "Chave aceita: \$(printf '%s' "\$RESP" | grep -o '"distanceMeters": *[0-9]*' | head -1)."
cp .env .env.antes-google
if grep -q '^GOOGLE_MAPS_CHAVE=' .env; then
  sed -i "s|^GOOGLE_MAPS_CHAVE=.*|GOOGLE_MAPS_CHAVE=\$K|" .env
else
  printf 'GOOGLE_MAPS_CHAVE=%s\n' "\$K" >> .env
fi
docker compose -f docker-compose.prod.yml up -d api >/dev/null 2>&1
echo "Gravada no servidor e API reiniciada. O cálculo da taxa pela rota está ligado."
EOF_REMOTO
} | ssh -i "$CHAVE_SSH" -o BatchMode=yes "$VPS" 'IFS= read -r K && export K && bash -s'
