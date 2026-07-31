# Microserviço de perfil automático (F6)

Estima **pose + pontos cefalométricos** da foto de **perfil** para pré-preencher o editor
manual quando o MediaPipe (browser) falha em yaw alto. CPU-only (onnxruntime), sem GPU/torch.

## Contrato

- `GET /health` → `{ status, backend, model_loaded, detail }`
- `POST /profile` `{ imageBase64 }` →
  - sucesso: `{ available:true, source, pose:{yaw,pitch,roll}, points:{ glabela:{x,y}, nasion, pronasale, columela, subnasale, labioSup, labioInf, sulcoMento, pogonio, menton } }` (x,y normalizados 0..1)
  - degradado: `{ available:false, reason }`

`trichion` e `cervical` continuam manuais (fora dos 68 landmarks faciais).

## Subir

```bash
bash setup.sh          # instala insightface + baixa modelo (1×, ~300MB) + uvicorn :7620
# ou, se o modelo já existe:
uvicorn app:app --host 127.0.0.1 --port 7620
```

Modo **degradado** (sem modelo): o serviço sobe, `/health` retorna `model_loaded:false` e o
front mantém o fluxo manual. Para habilitar a detecção real, rode o `setup.sh` (baixa o modelo).

## nginx (mesma origem do app)

O front chama `/profile-api` por padrão (`VITE_PROFILE3DDFA_URL` sobrescreve). Exponha:

```nginx
location /profile-api/ {
  proxy_pass http://127.0.0.1:7620/;
}
```

## PM2

```bash
pm2 start "uvicorn app:app --host 127.0.0.1 --port 7620" --name scanner-perfil-3ddfa --cwd $(pwd)
```

> Backend de visão: `insightface` (FaceAnalysis + `landmark_3d_68`) — 68 landmarks 3D em CPU,
> robusto em perfil. Para trocar por pesos **3DDFA-V2** ONNX nativos, implemente um backend
> alternativo em `app.py` (`_load_backend`) preservando o mesmo contorno de saída.
