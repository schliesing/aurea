# Scanner Clínico Facial

Aplicativo **clínico** (uso profissional) de análise facial geométrica e simulação de
harmonização. Distinto do projeto de marketing `harmonizacao-3d` (landing de vendas) — este é
a ferramenta de consultório.

- **Núcleo:** MediaPipe Face Landmarker (478 landmarks) rodando **no navegador** (privacidade/LGPD).
- **Análise:** mapeamento por terços/quintos + ângulos cefalométricos + simetria.
- **Malha:** FACEMESH poligonal (macro/micro por LOD no zoom), translúcida e ocultável.
- **Editor (F3):** liquify/warp/inflar com limites reais → procedimento + material + fidedignidade.
- **Visual:** claro clínico (default) + toggle escuro sci-fi + camada de animações.

## Stack
Vite + React 18 + TypeScript. Engine em TS puro (testável em Node) + Canvas2D/WebGL para render.
Backend (F5): Express + Prisma + Postgres (persistência, audit LGPD, material). A visão **nunca**
roda no servidor.

## Scripts
```bash
npm install
npm run dev        # http://localhost:5174
npm run build      # tsc -b && vite build  → dist/
npm run test       # vitest (engine geométrico contra fixture real)
npm run typecheck
```

## Estado
Ver `docs/ESTADO.md` (handoff completo). Fase atual: **F1 concluída e verificada**
(detecção em runtime + escala + terços/quintos + viewport duplo + malha + tema claro/escuro).

## Privacidade / LGPD
A foto do rosto é processada localmente no dispositivo; apenas o modelo `.task` vem do CDN.
Consentimento biométrico obrigatório antes do upload. Disclaimers de "não diagnóstico" presentes.
