#!/usr/bin/env bash
# EST-07: cópia diária do backup automático para o Google Drive dos proprietários.
# Por decisão do proprietário (08/12/2026), a cópia vai sem chave e nada é apagado do Drive.
# Roda pelo systemd (doiscoracoes-backup-drive.timer), depois do backup automático das 3h.
set -euo pipefail

cd /opt/doiscoracoes
DIA="$(date +%F)"
PASTA="gdrive:Dois Corações - Backups"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

ARQUIVO="$TMP/doiscoracoes-$DIA.json.gz"
docker compose -f docker-compose.prod.yml exec -T api node src/cli/exportar-backup.ts --dia "$DIA" > "$ARQUIVO"
rclone copy "$ARQUIVO" "$PASTA" --log-level NOTICE
# Marca a última cópia que deu certo (a tela de Configurações pode ler no futuro).
date --iso-8601=seconds > /var/lib/doiscoracoes-backup-drive.ok
echo "Backup de $DIA enviado ao Google Drive ($(du -h "$ARQUIVO" | cut -f1))."
