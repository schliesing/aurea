# ÁUREA (scanner-clinico) — API Node (molde: /root/escriba-v2/Dockerfile + /root/ponto-digital/Dockerfile).
# Base DEBIAN slim (NÃO alpine): o engine do Prisma é detectado como debian-openssl-3.x.
# O runtime é `tsx src/index.ts` (mesmo comando do PM2) — por isso as devDependencies
# ENTRAM na imagem de propósito (tsx e prisma CLI são necessários em produção aqui).
FROM node:24-bookworm-slim

ENV PYTHONDONTWRITEBYTECODE=1

# openssl: detecção correta do engine do Prisma; ca-certificates: Stripe API (HTTPS).
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Deps com lockfile. --include=dev é PROPOSITAL (tsx roda o TS em produção; prisma CLI
# faz o generate abaixo). NODE_ENV=production só depois, no runtime.
COPY package.json package-lock.json ./
RUN npm ci --include=dev && npm cache clean --force

# Prisma Client gerado DENTRO da imagem → engine compatível com a base (debian/openssl 3).
# O dev.db de produção NUNCA entra na imagem (.dockerignore); é volume em runtime.
COPY prisma/schema.prisma ./prisma/schema.prisma
RUN npx prisma generate

# Usuário não-root com UID/GID FIXOS (10003): torna previsível o `chown` dos volumes
# (prisma/dev.db + storage/) no cutover.
RUN groupadd -g 10003 aurea \
    && useradd -u 10003 -g aurea -M -s /usr/sbin/nologin aurea

# Código da app (dados/segredos ficam de fora via .dockerignore).
COPY --chown=aurea:aurea . /app

ENV NODE_ENV=production

USER aurea

EXPOSE 7611

# Mesmo runtime do PM2 (tsx direto, sem npx — npx tentaria escrever cache com FS read-only).
CMD ["node_modules/.bin/tsx", "src/index.ts"]
