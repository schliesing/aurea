# ÁUREA (scanner-clinico) — microserviço de PERFIL (insightface CPU).
# Multi-stage: o insightface compila extensão nativa no build (toolchain só no builder;
# a imagem final fica sem gcc). Molde: /opt/nexus/backend/Dockerfile.
FROM python:3.12-slim AS builder

RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential g++ \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt /tmp/requirements.txt
# Cython/numpy antes: o setup do insightface precisa deles para compilar a extensão.
# --ignore-installed no passo do prefix: sem ele o pip PULA o numpy (já presente no
# site-packages do builder) e o /install final sobe SEM numpy → ModuleNotFoundError.
RUN pip install --no-cache-dir cython numpy \
    && pip install --no-cache-dir --prefix=/install --ignore-installed -r /tmp/requirements.txt

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

# libgomp1: onnxruntime (OpenMP) · libglib2.0-0: opencv · libgl1/libxcb1/libsm6/libxext6:
# o insightface depende do opencv-python FULL (não-headless), que linka contra X/GL.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 libglib2.0-0 libgl1 libxcb1 libsm6 libxext6 \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /install /usr/local

# Usuário não-root com UID/GID FIXOS (10004). Com -m: o $HOME existe e recebe o volume
# do modelo (~/.insightface, montado read-only pelo compose — NÃO rebaixar p/ degradado).
RUN groupadd -g 10004 aurea3d \
    && useradd -u 10004 -g aurea3d -m -d /home/aurea3d -s /usr/sbin/nologin aurea3d

ENV HOME=/home/aurea3d
ENV INSIGHTFACE_MODEL=buffalo_l

WORKDIR /app
COPY --chown=aurea3d:aurea3d app.py /app/app.py

USER aurea3d

EXPOSE 7620

CMD ["python", "-m", "uvicorn", "app:app", "--host", "0.0.0.0", "--port", "7620", "--workers", "1"]
