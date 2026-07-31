"""Microserviço de PERFIL automático para o Scanner Clínico.

Quando o MediaPipe (no navegador) falha no perfil real (yaw alto), este serviço estima
pose + pontos cefalométricos a partir da foto de perfil, para PRÉ-PREENCHER o editor manual.
O profissional só ajusta o que precisar — mais rápido que marcar 12 pontos do zero.

Backend de visão (CPU, onnxruntime):
  - insightface (FaceAnalysis + landmark_3d_68): detecção robusta de 68 landmarks 3D que
    funciona em perfil. É a via "3DDFA-like" disponível por pip neste host (sem GPU/torch).
  - Se o modelo não estiver presente, o serviço sobe em modo DEGRADADO: /health informa
    model_loaded=false e /profile devolve available=false → o front cai no fluxo manual.

Privacidade: a imagem é processada em memória e NÃO é gravada em disco nem logada.
"""

from __future__ import annotations

import base64
import os
import re
from typing import Optional

import numpy as np
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="aurea-perfil-3ddfa", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[r for r in os.environ.get("CORS_ORIGINS", "*").split(",")],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ===== Backend de visão (lazy) =====
_BACKEND = {"app": None, "name": None, "tried": False, "error": None}


def _load_backend() -> None:
    """Tenta carregar o insightface uma única vez. Falha silenciosa → modo degradado."""
    if _BACKEND["tried"]:
        return
    _BACKEND["tried"] = True
    try:
        from insightface.app import FaceAnalysis  # type: ignore

        model_name = os.environ.get("INSIGHTFACE_MODEL", "buffalo_l")
        fa = FaceAnalysis(name=model_name, allowed_modules=["detection", "landmark_3d_68"],
                          providers=["CPUExecutionProvider"])
        fa.prepare(ctx_id=-1, det_size=(640, 640))  # ctx_id=-1 → CPU
        _BACKEND["app"] = fa
        _BACKEND["name"] = f"insightface:{model_name}:landmark_3d_68"
    except Exception as e:  # ImportError, modelo ausente, etc.
        _BACKEND["error"] = f"{type(e).__name__}: {e}"


def _decode_image(data_url: str) -> Optional[np.ndarray]:
    import cv2

    b64 = re.sub(r"^data:[^;]+;base64,", "", data_url).strip()
    try:
        raw = base64.b64decode(b64)
    except Exception:
        return None
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)  # BGR
    return img


# ibug-68 → pontos cefalométricos do editor (índices 0-based). trichion/cervical ficam
# manuais (não cobertos por 68 landmarks faciais). Alguns são compostos (média ponderada).
def _cephalometric_from_68(lm: np.ndarray, w: int, h: int) -> dict:
    def n(idx: int):
        return (float(lm[idx][0]) / w, float(lm[idx][1]) / h)

    def mid(a: int, b: int, t: float = 0.5):
        return (
            (float(lm[a][0]) * (1 - t) + float(lm[b][0]) * t) / w,
            (float(lm[a][1]) * (1 - t) + float(lm[b][1]) * t) / h,
        )

    glabela = mid(21, 22)  # entre as sobrancelhas internas
    pts = {
        "glabela": glabela,
        "nasion": n(27),       # raiz nasal (topo da ponte)
        "pronasale": n(30),    # ponta do nariz
        "columela": mid(30, 33, 0.55),
        "subnasale": n(33),    # base do nariz (centro)
        "labioSup": n(51),     # lábio superior (topo)
        "labioInf": n(57),     # lábio inferior (base)
        "sulcoMento": mid(57, 8, 0.45),  # sulco mentolabial
        "pogonio": n(8),       # mento anterior (aprox.)
        "menton": n(8),        # ponto mais inferior do queixo
    }
    # separa menton de pogonio levemente (menton um pouco mais baixo) para não coincidirem
    pog = pts["pogonio"]
    pts["menton"] = (pog[0], min(1.0, pog[1] + 0.012))

    # crista alar (para a razão de Goode): a base alar lateral — entre os pontos 31/35 do nariz,
    # o que está mais afastado da ponta horizontalmente (lado da bochecha no perfil).
    tipx = float(lm[30][0])
    al = lm[31] if abs(float(lm[31][0]) - tipx) >= abs(float(lm[35][0]) - tipx) else lm[35]
    pts["alar"] = (float(al[0]) / w, float(al[1]) / h)

    # garganta (pescoço) NÃO é mapeada — fora do conjunto facial de 68 pontos; fica manual.
    return {k: {"x": round(x, 5), "y": round(y, 5)} for k, (x, y) in pts.items()}


def _estimate_pose(face) -> Optional[dict]:
    pose = getattr(face, "pose", None)
    if pose is not None and len(pose) == 3:
        # insightface devolve [pitch, yaw, roll]
        return {"pitch": float(pose[0]), "yaw": float(pose[1]), "roll": float(pose[2])}
    return None


class ProfileReq(BaseModel):
    imageBase64: str


@app.get("/health")
def health():
    _load_backend()
    return {
        "status": "ok",
        "backend": _BACKEND["name"],
        "model_loaded": _BACKEND["app"] is not None,
        "detail": _BACKEND["error"] if _BACKEND["app"] is None else None,
    }


@app.post("/profile")
def profile(req: ProfileReq):
    _load_backend()
    fa = _BACKEND["app"]
    if fa is None:
        return {"available": False, "reason": "modelo de perfil não carregado (modo degradado)"}

    img = _decode_image(req.imageBase64)
    if img is None:
        return {"available": False, "reason": "imagem inválida"}

    h, w = img.shape[:2]
    try:
        faces = fa.get(img)
    except Exception as e:
        return {"available": False, "reason": f"falha na inferência: {type(e).__name__}"}
    if not faces:
        return {"available": False, "reason": "nenhum rosto detectado na foto de perfil"}

    # maior rosto
    face = max(faces, key=lambda f: (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1]))
    lm = getattr(face, "landmark_3d_68", None)
    if lm is None:
        return {"available": False, "reason": "modelo de 68 landmarks indisponível"}
    lm = np.asarray(lm)[:, :2]  # usa x,y projetados

    points = _cephalometric_from_68(lm, w, h)
    return {
        "available": True,
        "source": _BACKEND["name"],
        "pose": _estimate_pose(face),
        "points": points,
    }
