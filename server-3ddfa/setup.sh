#!/usr/bin/env bash
# Sobe o microserviço de perfil. Instala o backend de visão (insightface) e baixa o modelo
# (uma vez, ~300MB). Sem isso o serviço roda em modo DEGRADADO (front cai no fluxo manual).
set -euo pipefail
cd "$(dirname "$0")"

PORT="${PROFILE3DDFA_PORT:-7620}"

echo "== Instalando dependências (CPU) =="
pip3 install -q insightface onnxruntime opencv-python-headless fastapi 'uvicorn[standard]' || {
  echo "Aviso: falha ao instalar insightface — serviço sobe em modo degradado."
}

echo "== Baixando/aquecendo o modelo (buffalo_l, ~300MB na 1ª vez) =="
python3 - <<'PY' || echo "Aviso: modelo não disponível agora — modo degradado."
from insightface.app import FaceAnalysis
fa = FaceAnalysis(name="buffalo_l", allowed_modules=["detection", "landmark_3d_68"],
                  providers=["CPUExecutionProvider"])
fa.prepare(ctx_id=-1, det_size=(640, 640))
print("modelo de perfil pronto")
PY

echo "== Iniciando uvicorn em :$PORT =="
exec uvicorn app:app --host 127.0.0.1 --port "$PORT"
