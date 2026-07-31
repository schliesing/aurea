#!/usr/bin/env bash
# redeploy-docker.sh — aplica o código ATUAL de /root/scanner-clinico na caixa Docker.
# A caixa é um retrato congelado: editar código NÃO muda produção até rodar isto.
set -euo pipefail
cd /root/scanner-clinico
echo "── build (código atual) ──"
docker compose build
echo "── troca (downtime ~5-10s) ──"
docker compose up -d
sleep 6
echo "── health ──"
docker compose ps
curl -s --max-time 8 http://127.0.0.1:7611/api/health; echo; curl -s --max-time 30 http://127.0.0.1:7620/health | head -c 80; echo
