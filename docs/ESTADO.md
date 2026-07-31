# ESTADO — Scanner Clínico Facial (handoff para retomar)
_Atualizado: 2026-07-01. Fonte-da-verdade para continuar numa sessão nova._

## Como retomar
Rafa diz algo como **"continuar o scanner clínico facial"**. Aí: ler este arquivo + o plano
aprovado (`/root/.claude/plans/dazzling-fluttering-quill.md`) + `git log`, e seguir do "PRÓXIMO".

## O que é (e o que NÃO é)
App **clínico profissional** de análise facial + simulação de harmonização. **Separado** do
`/root/harmonizacao-3d` (FaceSimulator = peça de **marketing** pra landing). Este é a ferramenta de
consultório que **mede o rosto enviado** (sem template fixo). Depois de pronto, alimenta melhorias no
de marketing — não o contrário.

## Decisões travadas (entrevista com o Rafa)
- Entrega: **web/PWA** agora, desktop depois. Stack Vite+React18+TS.
- Dados: backend **Express+Prisma+Postgres** (F5); **visão roda 100% no browser** (LGPD).
- Estrela: análise geométrica **e** editor liquify, peso igual.
- Visual: claro clínico default + **toggle escuro sci-fi** + animações.
- Público: **só profissional** (sem autosserviço); há "modo apresentação" (view, não role).
- Perfil 90°: MediaPipe até ~3/4 + **ajuste manual guiado** no perfil real (F2); 3DDFA-V2 server (F6).
- Procedimentos: catálogo completo (injetáveis + não-cirúrgicos + cirúrgicos-hipótese) com **liga/desliga por item** (F4).
- Etnia/sexo: **coletados, nunca inferidos**. Captura por foto (IMAGE) no V1.

## Stack / arquivos-chave
- `src/engine/mediapipe/landmarker.ts` — FaceLandmarker em **runtime** (GPU→CPU fallback, lazy WASM). **VERIFICADO** in-browser: 478 landmarks, 52 blendshapes, matriz 4x4.
- `src/engine/mediapipe/pose.ts` — yaw/pitch/roll (matriz + fallback) + gate de confiabilidade.
- `src/data/face-landmarks.ts` — **mapa índice→anatomia VALIDADO** contra a fixture real (gap nº1 resolvido). Single source of truth.
- `src/data/landmarks-regioes.ts` — região→índices (starter).
- `src/engine/geometry/{scale,tercos,quintos,metrics,lod,vec}.ts` — métricas F1. **Escala = intercantal INTERNA (133↔362) ≈ 31,5mm** (corrigido erro do dossiê que usava os externos).
- `src/lib/viewport-fit.ts` — projetor único (fit+zoom+pan). Canvas e rótulos usam o mesmo → alinhamento garantido.
- `src/components/MeshCanvas.tsx` — foto + malha + guias num só canvas 2D sob o projetor.
- `src/components/{FaceViewer,MeasureLabels,RegionsPanel,Toolbar,FlowRail,UploadScreen,ConsentModal,Disclaimer}.tsx`.
- `src/store/{session,ui}.ts` — zustand.
- `src/data/{landmarks-mulher,facemesh-connections,procedimentos}.ts` — **reuso** do harmonizacao-3d (fixture, 2556 arestas, 13 procs).
- `tests/geometry.test.ts` — 7 testes contra a fixture real (verde).

## Verificação feita (F1 DoD ✅)
- `npm run build` verde (tsc + vite, bundle ~103KB gzip). `npm run test` 7/7.
- **Runtime real no browser** (Playwright + foto real `mulher-antes.png`): detecção MediaPipe **GPU**, 478 landmarks em 4,6s (1º load), pose frontal correta, escala 31,3mm, terços/quintos calculados, viewport duplo + malha + rótulos + tema claro/escuro + scan — tudo renderizando.
- Lição: índice 10 ("topo da testa") **não é a linha do cabelo** → terço superior subestimado (ratio1~0.48). Tratado com ressalva no resultado; tricótion vira ajustável no editor manual da F2.

## ⚠️ Deploy (pendente decisão do Rafa)
- `scanner.licitatech.online` **não resolve** — DNS no Hostinger (`dns-parking.com`); precisa Rafa criar registro **A → 5.189.156.236**. `temporario1/2` já ocupados (catálogo / landing de marketing).
- Build pronto em `dist/`. Quando houver domínio: nginx estático + certbot (padrão temporario2) ou `location /scanner/`.
- Screenshots do Playwright ficam no **sandbox** (Rafa não vê) → só link deployado mostra de verdade.

## ✅ F2 CONCLUÍDA (2026-06-27)
- **Simetria frontal** (`geometry/simetria.ts`): eixo nasion→subnasal, 7 pares + desvio do mento (mm). Guardrail: leve assimetria = normal.
- **Ângulos de perfil** (`geometry/angulos-perfil.ts`): nasofrontal, nasolabial, nasofacial, mentolabial, convexidade — de pontos MANUAIS (ângulos não precisam de escala).
- **Editor manual** (`components/ProfileLandmarkEditor.tsx` + `data/profile-defaults.ts`): 12 pontos arrastáveis no perfil, mesma projeção (alinhados). Botão "Marcar pontos" no viewer de perfil; auto-abre quando "sem-rosto".
- **Baselines** (`data/ethnicity-norms.ts`): faixas por sexo + override por etnia (opcional/educativo, nunca ideal único). Seletor de etnia no upload.
- Painel: card de simetria + seção de ângulos de perfil (ao vivo). 13 testes; engine provada em runtime (simetria 1,22% na foto real; 5 ângulos calculados).
- Pendente p/ F2.x: Goode/E-line (precisam ponto extra/escala de perfil), QA de imagem (blur/resolução), ângulo cervicomental.

## ✅ F3 CONCLUÍDA (2026-06-27) — editor Liquify/Warp
- **Render** (`components/WarpCanvas.tsx`, three.js): malha-grade 49×49 texturizada, vértices deslocados por campo (forward warp → sem buraco). Comparador A/B interpola o deslocamento. Lazy-loaded (three só baixa ao abrir o Editor; bundle inicial 107KB, chunk editor 119KB).
- **Campo** (`engine/warp/field.ts`): push/inflate/twirl com falloff cosseno. `applyFieldToLandmarks` → métricas ao vivo.
- **Limites reais** (`engine/warp/clamps.ts`): max de deslocamento por região (olho 0.022 … mento 0.07, normalizado); região pelo centroide mais próximo; `clampVec`.
- **UI** (`components/LiquifyEditor.tsx` + `store/editor.ts`): ferramentas mover/inflar/reduzir/girar, pincel, intensidade, undo/redo/limpar, 16 pontos arrastáveis, comparador, readout (região + deslocamento mm + fidedignidade estimada + Δ métricas ao vivo). Botão "Editor ✦" na Toolbar.
- 20 testes (7 novos de warp). **Provado em runtime**: arrastar mento → região "Mento" (limite 7%), ponto distante intacto (falloff), terço inferior 1.086→0.809. Editor monta WebGL em produção (site live), sem crash.
- ⚠️ Vite DEV recarrega 1× ao abrir o editor (otimização de deps do three) — NÃO acontece em produção.
- Pendente F3.x: arraste com simetria espelhada, lock de região, Jacobian anti-flip, crispness no zoom.

## ✅ AJUSTE DE LAYOUT (2026-06-28, pedido do Rafa)
Palco ÚNICO grande (rosto centralizado/em plenitude) + **toggle Frontal/Perfil** (`view-switch`, frontal é prioridade) em vez dos dois viewers pequenos. Laterais mais estreitas/compactas (rail 196px, regions 286px; cards/fontes condensados). Editor já era frontal-grande. `store/ui.ts: activeView`.

## ✅ F4 CONCLUÍDA (2026-06-28) — catálogo + sugestão + material + fidedignidade
- **Catálogo** (`data/procedure-catalog.ts`): ~18 procedimentos em 3 categorias (injetável/não-cirúrgico/cirúrgico-encaminhamento), cada um com agente, região (RegiaoId), métricas afetadas, **faixa de material** (ml AH / U botox / frascos / fios) ou null (cirúrgico), tempo, evidência A–D, disclaimer, `enabledDefault`.
- **Settings** (`store/settings.ts` + `SettingsModal.tsx`): liga/desliga por item (+ por categoria), persiste no localStorage. Botão "⚙ Procedimentos" na toolbar.
- **Fidedignidade** (`engine/suggest/fidelity.ts`): teto 85%, cai após 70% do limite da região, BLOCKED se passa do limite.
- **Motor** (`engine/suggest/engine.ts`): `suggestForRegion` (movimento no editor → procedimentos da região + material estimado do deslocamento + tempo + fidedignidade — no readout do editor) e `hypothesesFromMetrics` (desvios de terços/quintos/ângulos → painel "Hipóteses para avaliação" com confiança, como o print).
- 29 testes (9 novos). Verificado no site live: hipóteses (malar/mento/mandíbula 78%, etc.), modal de configuração completo, sugestões no editor. Só procedimentos LIGADOS entram.

## ✅ AJUSTES + AUDITORIA CLÍNICA (2026-06-28)
**Bugs/UX (pedido do Rafa, verificado no Chrome real dele via Claude-in-Chrome + screenshots):**
- 🐛 **Editor mostrava tela branca** (canvas 300×150, `setSize` nunca rodava). Causa: `LiquifyEditor` faz early-return enquanto a imagem carrega → `ResizeObserver` (deps `[]`) media o stage antes dele existir → stage 0×0. Fix: deps `[detect, img]` (reattacha quando pronto). Confirmado: buffer 1534×742, 60% preenchido.
- ✂️ **Auto-crop**: `faceCropRect` (bbox dos landmarks + margem, mais topo p/ testa) + `makeProjector` ganhou `crop`; threaded por MeshCanvas/MeasureLabels/FaceViewer/WarpCanvas/LiquifyEditor. WarpCanvas projeta o ponto JÁ deslocado (crop-correto). Rosto agora grande e centralizado.
- 🧰 **Toolbar movida pro rail** (vertical, seção "Ferramentas") → topo livre, foto expande. `store/ui.ts: activeView` já existia.
- `preserveDrawingBuffer:true` no renderer (permite ler pixels p/ verificação).
- 🚪 **Modo apresentação sem saída** (movi a toolbar pro rail → o botão sumia junto). Fix: **ESC** + botão flutuante "✕ Sair da apresentação" (`.presentation-exit`, App.tsx).
- 🧑‍⚕️ **Paciente modelo (demo)**: `public/modelo/frontal.png` (= mulher-antes envelhecida, precisa de procedimentos) + `public/modelo/perfil.jpg` (frame de perfil 90° extraído do giro `giro-mulher-left.mp4` via ffmpeg — mesma pessoa). Botão "⚡ Usar paciente modelo" no UploadScreen carrega ambos num clique (fetch→File→analyzeView), seta paciente f/caucasian. Verificado no Chrome real.
- 📐 **Botões da toolbar na VERTICAL** (full-width, não cortam mais) no rail.
- ↔️ **Painéis laterais RECOLHÍVEIS** (`store/ui.ts: railCollapsed/regionsCollapsed`, persistido): seta `‹`/`›` recolhe o painel pra borda deixando só uma tira (`.panel-strip`) com seta p/ expandir. Dos DOIS lados. Centro (imagem) cresce: ~781→1227px com ambos recolhidos. (Troquei o splitter arrastável por isso a pedido do Rafa — mais confiável.) Verificado no Chrome real.

## ✅ AJUSTES UI #2 + EDITOR ORIENTADO A PROCEDIMENTOS (2026-06-28, verificado no Chrome real)
- **Rail cabe SEM scroll** (viewport curto ~608px): botões da toolbar em **2 colunas** (`flex 1 1 50%`), **fluxo virou stepper horizontal** (`flow-dots`), sessão em 1 linha, caps/paddings/fontes apertados. railOver = 0.
- **Editor agora MAIOR que a análise** (467 vs 447px): chips em 1 linha rolável, paddings menores, **readout+compare flutuam SOBRE o palco** (`.liq-overlay-foot`, absolute) em vez de roubar altura.
- **🎯 Editor orientado a PROCEDIMENTOS** (`data/editor-regions.ts` + `store/editor.activeRegions`): acabaram os 16 pontos fixos. Agora **pontos pequenos (7px, `.liq-point`/`.lp-dot`) só das regiões/procedimentos LIGADOS**; chips no topo do editor ligam/desligam cada área → os pontos **aparecem/somem** (verificado: desligar "Mento" 11→8 pontos). **Previsão**: `hypothesesFromMetrics` → regiões dos procedimentos indicados vêm LIGADAS por padrão (na modelo: Mento/Mandíbula/Maçãs do desvio dos terços). Arrastar = warp + procedimento+material+fidedignidade no readout.

**Auditoria do especialista orofacial (agente crítico) — APLICADO:**
- Landmark alar errado `129/358`→**`98/327`** (super-media → falso "nariz largo"; agora ratioAlar ~0,93 "dentro do ideal"). `face-landmarks.ts`.
- Doses reduzidas: `ah-mento` max 4→3, `ah-jaw` max 3→2. **`ah-tear` (olheira) → enabledDefault false + disclaimer de risco vascular/cegueira** (`D_VASC`).
- Terços: faixa 0,95–1,05 → **0,90–1,11**, linguagem "variação" (não "desequilíbrio"). `mentolabial` 107→**110–130**.
- Convexidade renomeada → "Ângulo facial (tecido mole, G-Sn-Pog)". Hipóteses: "%"→**prioridade alta/média/baixa** (não sugerir falsa precisão estatística).
- **Clamps apertados** (mento 0.07→0.04 ≈12mm, etc.) — 17,8mm de queixo era grotesco; agora plausível.

**Auditoria — PENDENTE (entra na F4.x/F5):**
- ⚠️ **Anti-flip (Jacobiano)** no warp: clamp só limita magnitude isolada; falta impedir inversão/cruzamento de malha.
- ⚠️ **Teto de dose SOMADA** por sessão/paciente (toxina/AH acumulados) — hoje só por procedimento.
- ⚠️ Campo **`contraindicacoes`** por procedimento (gestação, autoimune p/ toxina, anticoagulação…) — não existe.
- ⚠️ Triagem de **dismorfia (BDD)** + linguagem que enfatize variação normal (não "corrigir o ideal").
- Eixo de simetria por **regressão de múltiplos pontos** de linha média (hoje só nasion→subnasal — vicia se o nariz é desviado).
- Escala em mm sempre rotular "estimativa" (depende de foto frontal calibrada).

## ✅ F5 CONCLUÍDA (2026-06-28) — Backend + LGPD + laudo
**Backend** (`server/`, Express + Prisma + **SQLite** — trocável p/ Postgres; PM2 `aurea-api` na porta do `.env`, nginx `/api` no vhost do scanner). NÃO roda visão.
- `prisma/schema.prisma`: Profissional, Paciente, Sessao, Foto, Consent, AuditLog, Procedimento. JSON guardado como String (SQLite).
- `src/encrypt.ts`: **AES-256-GCM** da foto (IV+tag no banco; chave em `PHOTO_ENCRYPTION_KEY`). `src/audit.ts`: **hash-chain** (fila serializa appends; `verifyChain`). `src/routes/{sessions,consent}.ts`. `src/jobs/purge.ts`: expurgo das fotos vencidas (6/6h, retenção 30d). `src/index.ts`: auth por token (MVP), CORS, limite 30mb.
- Rotas: POST `/consent`, POST `/sessions` (salva + cifra fotos), GET `/pacientes`, GET `/pacientes/:id/sessoes`, GET `/sessions/:id` (decifra), DELETE `/sessions/:id` (revogação), GET `/audit/verify`.
**Cliente**: `lib/api.ts` (token embutido — MVP), `lib/pdf.ts` (laudo jsPDF, **lazy-load**), `components/SessionActions.tsx` (Salvar/Laudo/Histórico no rail), `components/HistoryModal.tsx` (lista → reabrir/excluir), `store/session.loadSavedSession`, consent POST no aceite.
**Verificado no Chrome REAL do Rafa (ponta a ponta)**: consent registrado → salvar (2 fotos `.enc` no disco) → audit íntegra → histórico lista → **reabrir decifra e reconstrói** a vista → laudo chunk servido. Bundle inicial ~115KB (jsPDF em chunk sob demanda).
**DPIA**: `docs/DPIA.md`. ⚠️ PENDÊNCIAS p/ produção real (no DPIA): **auth real** (hoje token público), criptografar NOME, contraindicações, triagem BDD, controlador/DPO.

## ✅ EDITOR "rosto pleno" + F6/F8 PARCIAL (2026-06-29)
- 🖼️ **Editor: rosto sem nada na frente** — o comparador/leitura saíram do overlay sobre o palco para uma **barra fina abaixo** (`.liquify-foot`). Verificado no Chrome real (rodapé abaixo do palco; rosto pleno).
- **F8 (segurança clínica, da auditoria) — FEITO**: (1) **simetria com eixo por REGRESSÃO PCA** dos pontos de linha média (`simetria.ts midlineAxis`; desvio do mento vs eixo superior); (2) **CONTRAINDICAÇÕES** por agente (`procedure-catalog CONTRAINDICACOES`) no Settings; (3) **triagem de TDC/dismorfia** no consentimento + Settings.
- **F6 (perfil) — FEITO**: **Linha E de Ricketts** (`angulos-perfil computeEline`, `ELineResult`) no painel de perfil.

## ✅ FASES FINAIS ENTREGUES (2026-06-29) — verificadas no Chrome real do Rafa
- **Anti-dobra de malha (Jacobian)** — `engine/warp/jacobian.ts` (`jacobianDet`/`minJacobian`/`safeEdit`, piso `J_MIN`); o editor passa cada edição (draft + commit) por `safeEdit` → a malha nunca inverte. Verificado: warp de 12,1 mm no mento ficou plausível. Testes em `tests/warp.test.ts`.
- **Teto de DOSE SOMADA** — `suggest/engine.ts` (`planFromEdits`/`doseTotals`/`doseWarnings`) soma AH ml + toxina U vs `DOSE_CAP`; surface no rodapé do editor ("Dose somada do plano: AH x ml", vermelho acima do teto). Testes em `tests/suggest.test.ts`.
- **F7/POLIS** — `lib/useCountUp.ts` (números contam ao aparecer); MeshCanvas **desenha a malha aresta-a-aresta** (reveal 0→1) + guias entram no fim; cards sobem em cascata; glow no modo escuro; `prefers-reduced-motion` respeitado.
- **Autenticação real** — backend `auth.ts` (bcrypt + JWT 12h + RBAC admin/prof/view + anti-brute-force) + rota `auth/login`/`auth/me` + `requireAuth` em todas as rotas; **nome do paciente CIFRADO** em repouso (AES-256-GCM; `nome` em claro = null). Front: `LoginScreen` + `store/auth.ts` + gate no `App` + "Sair" no rail. Seed admin (`prisma/seed.ts`, login `schliesing@licitatech.online`). Verificado E2E (login→token→rota 200; senha errada→401; nome decifra; DB só cifrado). ⚠️ `JWT_SECRET` no `server/.env`; trocar senha do seed antes de produção.
- **3DDFA-V2 / perfil automático** — microserviço `server-3ddfa/` (FastAPI + onnxruntime CPU; backend insightface `landmark_3d_68`). `POST /profile` → pose + 10 pontos cefalométricos (glabela…menton). **NO AR**: PM2 `scanner-perfil-3ddfa` :7620, nginx `/profile-api/`, modelo carregado (`/root/.insightface/models/buffalo_l`). Verificado: perfil real a **yaw −80°** (onde o MediaPipe falha) → 10 pontos corretos. Front: botão "✨ Detectar perfil (auto)" no `ProfileLandmarkEditor` pré-preenche os pontos; degrada p/ manual se o serviço cair. `trichion`/`cervical` seguem manuais.

## ✅ MELHORIAS ALGORÍTMICAS (2026-06-29, após workflow de 21 agentes) — verificadas no Chrome
Pesquisa+verificação clínica/eng/ética ANTES de integrar (síntese do workflow). Entregue em 5 commits:
- **Cervicomental + Goode** — `angulos-perfil.ts` 2 specs novos (goode=razão `''`, cervicomental=°) + **correção de ASPECT** no `indexar` (desnormaliza x por w/h — corrigia razão distorcida em foto não-quadrada; teste 3-4-5). ProfilePointId `alar`/`garganta`; faixas cervicomental por sexo; goode↔ah-rino/cir-rino, cervicomental↔cir-lifting (fechou órfão). Disclaimer de postura (Frankfort). `server-3ddfa` auto-preenche `alar`.
- **Δ-faixa + procedência** — `vec.deltaFaixa` (desvio por métrica, NUNCA agregado) + `Fonte` estruturada (`ethnicity-norms` SOURCES + ressalva honesta p/ latino/caucasian/nao_informado). Render no perfil + tooltip. **Teste anti beauty-score** (proíbe escore agregado).
- **Faixas frontais por sexo×etnia** — `faixaFrontal` (quintos: fifths/alar) estratifica só onde há dimorfismo (terços/simetria neutros); OVERRIDE alarga base alar p/ african/east_asian (não rotula variação normal). Threading de etnia em `computeMetrics`.
- **Malha**: `regionGate` (máscara — warp não vaza p/ feição vizinha, default ON, opcional), **mirror-edit** (espelho bilateral pelo eixo PCA, par anti-dobra encadeado), **StressOverlay** (heatmap Jacobiano = plausibilidade, NÃO qualidade) + badge "simulação atenuada". Toggles no editor.
- **Provisionamento/template viz**: plano de tratamento no **laudo PDF** (`warp/plan.ts` compartilhado), **janela móvel de toxina 90d** (`toxinaNaJanela`+`doseWarnings(prior)` — corrige teto que só olhava a sessão), **bandas de referência sombreadas** (terços/quintos, toggle "Faixas ref.", default off).
- **REJEITADO pela verificação** (não implementar): MLS multi-ponto, dose-por-ponto-de-injeção, preset feminização/masculinização (ideal único + sem trava de idade), FWHR. 58 testes verdes.

## PRÓXIMO (menores)
- 3DDFA-V2: trocar insightface por pesos 3DDFA-V2 ONNX nativos (backend plugável em `server-3ddfa/app.py`); cervicomental auto (precisa pescoço, fora do 68-pts).
- Surface da janela de toxina 90d no editor exige carregar histórico do paciente (hoje a função existe + testada; falta fiar a leitura das sessões anteriores).
- Auth: tela de admin p/ criar/gerir profissionais (hoje via seed); rotacionar `JWT_SECRET` e a senha de seed antes de pacientes reais.
- Trava de IDADE no editor (pré-requisito ético antes de qualquer preset de alvo) — hoje inexistente.
- ⚠️ Rafa pode voltar à **interface de edição** — manter o hábito de verificar com Computer Use/screenshots se o rosto está pleno.

## Registrado também em
- Plano: `/root/.claude/plans/dazzling-fluttering-quill.md`
- Memória local: `/root/.claude/projects/-root/memory/projeto-aurea-facial.md`

## ✅ ZOOM/PAN NO EDITOR (2026-06-30) — finalizada a WIP que estava pela metade
A sessão anterior deixou 3 arquivos não-commitados com zoom do editor **incompleto**
(os canvas WarpCanvas/StressOverlay NÃO recebiam zoom/pan → malha e pontos desalinhariam;
o pan nunca era ligado; seleção/teclado sem efeito; sem controles na UI). **Finalizado e commitado** (`7066578`):
- `view {zoom,panX,panY}` agora flui pra WarpCanvas, StressOverlay e o projetor dos pontos (alinhados).
- **Roda do mouse** dá zoom dentro do palco (preventDefault → não rola a página); **arrastar o fundo** = pan.
  `movedRef` evita o "salto" (um pan não aplica a ferramenta no pointerup).
- **Controles flutuantes** no canto do palco: `−  %  +  ⟳(ajustar à tela)`.
- **Ajuste fino por teclado**: ponto seleciona ao clicar/arrastar (destaque visual `.sel`); setas movem
  (Shift = passo menor), cada seta = 1 push desfazível, já passa pelo anti-dobra (`safeEdit`) e espelho.
- Verificado: tsc limpo, **58 testes verdes**, build verde, deployado em scanner.licitatech.online.
  ⚠️ Interação com GPU real (WebGL) **a confirmar no Chrome do Rafa** — headless é instável p/ WebGL.

## ✅ EDITOR: ZOOM/PAN + READOUT LATERAL FLUTUANTE + SELEÇÃO DE PONTO (2026-06-30)
Sessão de UX do editor, toda **verificada no Chromium headless** (descoberta: Playwright serve p/ este app
com `--enable-unsafe-swiftshader --use-gl=angle --use-angle=swiftshader --ignore-gpu-blocklist`; não precisa
mais do Mac do Rafa p/ validação visual). Scripts-modelo em `/tmp/scanner-zoom-test.mjs` e `/tmp/scanner-side-test.mjs`.

- **Zoom/pan do palco** (commit `7066578`) — finalizei WIP que estava pela metade (canvas não recebiam zoom/pan).
  Roda do mouse = zoom (preventDefault), arrastar o fundo = pan (`movedRef` evita o "salto" de aplicar ferramenta),
  controles flutuantes `− % + ⟳`. `view{zoom,panX,panY}` flui p/ WarpCanvas, StressOverlay e o projetor dos pontos.

- **Rail sem scroll lateral** (commits `ec8a65e`, `980b535`) — reclamação de várias sessões, **finalmente medida**:
  `.rail` tinha `overflow-y:auto` → eixo X virava `auto` junto (spec CSS) → barra lateral; +"Opacidade da malha"
  com `nowrap`+input 70px forçava 216px e como toolbar é `align-items:stretch` TODOS os grupos estouravam os ~189px.
  Fix: `overflow-x:hidden` + label empilhado (`span.opacity-cap`) + fonte dos botões 9.5px. hOverflow 17px→0 (medido).
  **Lição: layout = MEDIR `scrollWidth-clientWidth` por elemento, não olhar a olho.**

- **Readout flutuante na LATERAL DIREITA** (commit `e21bbf0`) — a caixa de material/dose era irmã do palco NO FLUXO →
  ao editar um ponto ela aparecia, encolhia a imagem e dava "salto" (reclamação do Rafa). Virou `.liq-side`:
  painel `absolute` VERTICAL na lateral direita, DENTRO do palco → **não reflowa nem cobre o rosto**
  (palco 926×666 idêntico antes/durante/depois; painel a ~300px à direita do centro). Aparece só quando há edição OU
  ponto selecionado.

- **Seleção de ponto + ajuste por setas** (commit `e21bbf0`) — corrigido bug que impedia selecionar: o `click`
  borbulhava do ponto p/ o palco e `onStageClick` fazia `setSelectedIdx(null)` na hora → ponto faz `stopPropagation`.
  Agora clica no ponto → destaca + aviso "mova com ← ↑ → ↓ (Shift = micro)"; setas geram push micro
  (0.0014 / Shift 0.0004 normalizado ≈ 0.4mm por seta), já com anti-dobra + espelho. Tudo via `onStageKey` (stage com `tabIndex`).

**PRÓXIMO (retomar daqui):** trava de IDADE no editor (ético); tela admin de profissionais; rotacionar JWT_SECRET+senha-seed;
surface da janela de toxina 90d no editor (precisa carregar histórico do paciente).

## ✅ PARTE ADMINISTRATIVA COMPLETA (2026-06-30) — commits 954057c + 8fde520
Backend Express+Prisma/SQLite, **PM2 `aurea-api` :7611**, nginx `/api`. Verificado via API + Chromium.
- **Schema**: Profissional +`ativo` +`tokenVersion` +`mustChangePw` (db push aplicado).
- **auth.ts**: JWT carrega `tv` (=tokenVersion). `requireAuth` é async e confirma no banco: conta ativa +
  tokenVersion bate → **revogação real de sessão** (bump invalida o token na hora).
- **routes/admin.ts** (requireRole admin): GET/POST `/admin/profissionais`, PATCH `:id` (nome/papel/ativo),
  POST `:id/senha` (reset provisório), POST `:id/rotacionar`, POST `/admin/rotacionar-sessoes` (global),
  GET `/admin/audit` (verifyChain + 40 últimos). **Trava do último admin ativo** (409).
- **routes/auth.ts**: `/auth/change-password` (encerra senha provisória), login bloqueia conta desativada (403).
- **scripts/rotate-jwt.mjs**: rotação do JWT_SECRET no `.env` (backup + restart) — credencial global.
- **LGPD**: `DELETE /pacientes/:id` apaga ficha inteira (sessões + arquivos de foto + registro, cascata Prisma).
- **Front**: `AdminModal` (abas Profissionais/Segurança), `ChangePasswordModal` (gate de senha provisória no App),
  `HistoryModal`→"Fichas de pacientes" (busca + excluir ficha admin), botão "⚙️ Administração" no rail (só admin).
  `store/ui.adminOpen`, `store/auth.mustChangePw`+`clearMustChangePw`, `lib/api` endpoints admin/LGPD.
- **Verificações**: RBAC→403, rotação→401, desativar→login 403, último-admin→409, criar prof na UI (1→2),
  auditoria íntegra (97 regs), LGPD cascata (paciente+sessões removidos). 58 testes verdes. Scripts: `/tmp/scanner-admin-test.mjs`.

**Pendências de produção (segurança):** TROCAR a senha-seed `schliesing` (via reset no admin ou SEED_ADMIN_PASSWORD) +
rodar `rotate-jwt.mjs` antes de pacientes reais. Trava de IDADE no editor ainda pendente (ético).

## ✅ PONTOS LIVRES NO EDITOR (2026-06-30) — feature 1/5 da rodada aprovada em plano

Plano completo (5 features) em `/root/.claude/plans/purrfect-baking-moonbeam.md`. 3DDFA-V2 nativo **descartado**
do escopo — pesos oficiais dependem do Basel Face Model (licença não-comercial por padrão); insightface já
resolve o caso técnico (perfil real testado a −80°), sem risco jurídico.

- **Nova ferramenta "+ Ponto"** (`EditTool` em `types.ts` ganhou `"ponto"`): clique no rosto cria um ponto
  arrastável em QUALQUER posição — não precisa mais só dos pontos fixos por região. Reaproveita 100% da
  matemática existente (`displacementAt`/`limitAt`/`clampVec`/`safeEdit` já operam em `(x,y)` cru, não em
  índice de landmark).
- `store/editor.ts`: `freePoints: FreePoint[]` (`{id,x0,y0}`, efêmero — não persiste na sessão salva, já que
  replay só depende de `edits[]`) + `addFreePoint`/`removeFreePoint`/`clearFreePoints`. Limpos também no
  "Limpar" e ao trocar de foto.
- `LiquifyEditor.tsx`: `selectedIdx`/`dragOrigin` alargados pra aceitar `number | string` (landmark ou ponto
  livre); pontos livres renderizam junto dos de região (visível em "Mover ponto" e "+ Ponto"), arraste/nudge
  por seta reusa os handlers existentes sem duplicação; clique-direito remove.
- CSS: `.liq-point-free`/`.lp-dot-free` (borda tracejada, distingue visualmente dos pontos padrão); cursor
  `copy` no tool "+ Ponto".
- 58 testes inalterados (feature é só interação, sem lógica de engine nova). Verificado via Playwright contra
  produção (`/tmp/scanner-freepoint-test.mjs`): 2 pontos livres criados, arraste gera edit clampado + sugestão
  de procedimento, undo mantém o handle (só desfaz o edit), clique-direito remove, "Mover ponto" continua
  mostrando o ponto restante, "Limpar" some com tudo. Zero erros de página. Deployado em produção.

## ✅ TRAVA DE IDADE — SÓ ALERTA (2026-07-01) — feature 2/5

Decisão do Rafa: nunca bloqueia, só sinaliza — a decisão fica com o profissional.

- **Schema**: `Paciente.dataNascimento String?` (ISO date, nullable) — **não** reaproveitei `faixaEtaria`
  (é uma faixa textual legada, não dá pra recalcular idade exata a partir dela). Migration aplicada via
  `prisma db push` no banco real (`server/prisma/dev.db` — resolvido relativo ao `schema.prisma`, **não**
  ao cwd; existe um `server/dev.db` de 0 bytes que é arquivo "fantasma"/decoy, o real fica em
  `server/prisma/`). PM2 `aurea-api` reiniciado após `prisma generate`.
- `src/lib/age.ts` — `idadeAnos(iso, hoje?)`: **bug real pego pelo teste** — `new Date("YYYY-MM-DD")`
  parseia como meia-noite UTC, que em fuso negativo (Brasil, UTC-3, servidor confirmado) vira o dia
  anterior no horário local e desvia a idade em ±1 perto do aniversário. Fix: parse manual do calendário
  local via regex, sem depender do parser de string do `Date`. 6 testes em `tests/age.test.ts`
  (incluindo o caso de véspera de aniversário que pegou o bug).
- `UploadScreen.tsx`: `<input type="date">` opcional. `AgeNotice.tsx` (novo): badge âmbar (nunca vermelho —
  é aviso, não "fora do ideal") — variante completa no topo do `RegionsPanel` e variante `compact` fixa no
  canto superior-esquerdo do palco do editor. Nenhum botão/ferramenta/procedimento é desabilitado em
  lugar nenhum (confirmado via Playwright: todos os tools do editor continuam `disabled=false`).
- Backend: `contracts.ts` + `routes/sessions.ts` threadam `dataNascimento` nos branches `create` **e**
  `update` de paciente (o `update` só gravava nome/sexo/etnia antes — bug de passagem corrigido) + no
  retorno de `GET /sessions/:id`.
- 64 testes verdes, build verde. Verificado via Playwright em produção: badge aparece na análise e no
  editor com paciente de 11 anos, texto correto, salvar → Fichas → Reabrir traz a data de volta e o
  badge reaparece. Zero erros de página. Deployado.

**⚠️ Nota operacional**: `npx prisma db push`/`generate` contra o banco real de produção foi bloqueado
pelo classificador de segurança do modo automático até confirmação explícita do Rafa — autorizado por ele
pra esta e as próximas migrations aditivas já descritas no plano (Features 3 e 4).

## ✅ SEGURANÇA PRÉ-PRODUÇÃO — SÓ MECANISMO (2026-07-01) — feature 3/5

Decisão do Rafa: só construir o mecanismo agora; a rotação de fato (senha-seed + JWT_SECRET) ele faz
depois manualmente — não mudei nenhuma credencial real nesta sessão.

- **Sinal prod/dev**: `DEPLOY_ENV` (novo env var, default `"development"`) — documentado em
  `.env.example`. **Não** setei no `.env` real do servidor (isso é o passo manual do Rafa); confirmado
  que continua "development" hoje (o card de aviso corretamente NÃO aparece em produção agora).
- **Schema**: `SystemState` (tabela singleton `id="singleton"`) guarda
  `credenciaisRotacionadasEm: DateTime?` — flag global (JWT_SECRET é do sistema inteiro, não por
  profissional, por isso não é uma coluna em `Profissional`).
- `server/prisma/seed.ts`: se `DEPLOY_ENV=production` e `SEED_ADMIN_PASSWORD` não setada → `FATAL` +
  `exit(1)` (não deixa mais cair silenciosamente pro padrão `"schliesing"` em produção). Testado nos
  dois sentidos contra um banco descartável (`/tmp/seed-test.db`, nunca o real): falha sem a senha,
  funciona com ela.
- `server/src/index.ts`: aviso **não-fatal** no boot se `DEPLOY_ENV=production` e nunca houve rotação
  registrada — só loga, não derruba o processo.
- `server/scripts/rotate-jwt.mjs`: depois de reescrever o `.env`, agora também grava
  `SystemState.credenciaisRotacionadasEm` (precisou de `dotenv` explícito no script — ele roda fora do
  `index.ts`, que é quem normalmente carrega o `.env`).
- `routes/auth.ts` (`/auth/change-password`): quando quem troca a própria senha é `role="admin"`, grava
  o mesmo flag — mais simples e robusto que hardcodar o e-mail do seed.
- `routes/admin.ts`: novo `GET /admin/security-status` → `{deployEnv, credenciaisRotacionadasEm}`.
- `AdminModal.tsx` (aba Segurança): card de aviso (mesmo estilo âmbar do `AgeNotice`, reuso de
  `.age-card`) só quando `deployEnv==="production" && !credenciaisRotacionadasEm`; nota verde com
  timestamp quando já rotacionado. Puramente informativo — nenhuma ação é bloqueada.
- 64 testes verdes (nada de engine mudou aqui), build verde, `tsc` limpo em frontend e backend.
  Verificado: migration aplicada em produção (aditiva, tabela nova), PM2 reiniciado sem erro,
  Playwright confirma que o card não aparece com `DEPLOY_ENV=development` (comportamento correto —
  ainda não testei visualmente o card aparecendo, pois isso exigiria `DEPLOY_ENV=production` real no
  servidor, fora de escopo desta sessão).

**Pendência (ação manual do Rafa antes de pacientes reais):** setar `DEPLOY_ENV=production` no
`server/.env` real + trocar a senha-seed (via `/auth/change-password` ou reset no admin) + rodar
`node scripts/rotate-jwt.mjs && pm2 restart aurea-api`.

## ✅ JANELA DE TOXINA 90 DIAS (2026-07-01) — feature 4/5

`toxinaNaJanela()`/`doseWarnings(t, priorBtxU)` já existiam prontos e testados (sessão de 29/06) mas
nunca eram chamados com histórico real — sempre 0. Faltava só a fiação.

- **Bug pré-existente corrigido primeiro** (senão a janela nunca veria histórico real):
  `SessionActions.tsx::salvar()` nunca enviava `paciente.id` no payload, embora o backend (`POST
  /sessions`) já soubesse reaproveitar paciente existente via `input.paciente.id` — cada "Salvar" de
  paciente já cadastrado criava um `Paciente` **duplicado**. Fix: `store/session.ts` ganhou
  `Paciente.pacienteId`, capturado do retorno do save e do `GET /sessions/:id` (que já devolvia
  `paciente.id`, só não era guardado). Confirmado no Playwright: 2 saves do mesmo "Paciente modelo"
  → 1 paciente com 2 sessões nas Fichas (antes seriam 2 pacientes).
- **Schema**: `Sessao.doseBtxU`/`doseAhMl` (Float?, snapshot da dose DESTA sessão no momento do save)
  — optei por persistir o snapshot em vez de recalcular de `edicoes` a cada abertura (evita N+1 fetch
  de sessões antigas e mantém a dose como fato histórico estável, não recalculada com clamps de hoje).
- Novo endpoint `GET /pacientes/:id/toxina-90d` — `prisma.sessao.aggregate` soma `doseBtxU` das
  sessões dos últimos 90 dias (auditado como os outros `DATA_ACCESS`).
- `SessionActions.tsx::salvar()` computa `dosePlanFromEdits` e envia `doseBtxU`/`doseAhMl`;
  `LiquifyEditor.tsx`/`laudo()` passam `priorBtxU` (do store) como 4º argumento de
  `dosePlanFromEdits`. Pill no `.liq-side`: "Toxina prior+atual=soma U (janela 90d / 400 U)".
- **🐛 Bug real pego pelo PRÓPRIO teste Playwright** (não pelos testes unitários): o fetch de
  `priorBtxU` era um `useEffect` reativo em `paciente.pacienteId` — mas esse id **se repete** entre
  saves/reaberturas do MESMO paciente, então o efeito nunca disparava de novo (React não refaz efeito
  se a dependência tem o mesmo valor). Resultado: a dose ficava presa no valor da 1ª sessão salva,
  nunca somava a 2ª em diante. Fix: trocado por fetch **imperativo** direto em `salvar()` (após
  capturar `resp.pacienteId`) e em `HistoryModal.tsx::reabrir()` — não depende de o id ter mudado.
  Verificado: sessão A (13U) → sessão B (13U, mesmo paciente) → reabrir ficha → novo edit (16U) →
  pill mostra corretamente **26+16=42 U** (antes do fix mostrava 13+16=29, perdendo a sessão B).
- 66 testes verdes (2 novos em `tests/warp.test.ts` cobrindo `dosePlanFromEdits` com `priorBtxU`≠0).
  Verificado end-to-end no Playwright em produção (`/tmp/scanner-toxin-test.mjs`): região "Testa"
  (só alcançável via o tool "+ Ponto" da Feature 1 — nenhuma das 9 regiões fixas do editor cobre
  glabela/testa/masseter, os alvos de toxina).

**Nota**: sessão reaberta via Fichas não recarrega `edicoes` no editor (comportamento pré-existente,
fora de escopo desta feature) — só os dados de análise (foto/landmarks/métricas) voltam.

## ✅ PINCEL DE SUAVIZAR (2026-07-01) — feature 5/5 (ÚLTIMA da rodada do plano)

O item de maior incerteza do plano. Ferramentas antigas (mover/inflar/reduzir/girar) só deslocam a
malha (UV), nunca tocam pixel — suavizar (apagar linha de expressão, uniformizar pele) é operação de
TEXTURA, algo que não existia neste código.

- **`src/types.ts`**: `WarpEdit` virou união `GeometricEdit | SmoothStroke` (`SmoothStroke{id,type:
  "smooth",path,radiusNorm,intensity}`). Convivem na MESMA pilha `edits`/`redo` — Ctrl+Z desfaz a
  última ação seja ela qual for, sem mesclar duas pilhas por timestamp.
- **Isso tocou os 4 arquivos centrais de segurança geométrica** (`field.ts::displacementAt`,
  `jacobian.ts::minJacobian/scaleEdit`, `plan.ts::editMagnitude/dosePlanFromEdits`) — cada um ganhou
  um guard `type==="smooth"` → no-op (zero deslocamento, zero contribuição ao Jacobiano, zero dose).
  `scaleEdit`/`safeEdit` viraram genéricos (`<T extends WarpEdit>`) pra preservar o subtipo exato de
  entrada/saída (evita cast solto nos call sites do editor).
- **Composição confirmada sem conflito**: `THREE.Texture` aceita `HTMLCanvasElement` — troquei a fonte
  da textura de `<img>` pra um canvas "camada de beleza" via nova prop `textureSource` em
  `WarpCanvas.tsx` (prioridade sobre `image`). O warp geométrico só lê UV, nunca pixel — as duas coisas
  são ortogonais, confirmado funcionando junto (zoom/pan/mover ponto continuam OK com a nova fonte).
  Textura só é re-enviada à GPU (`texture.needsUpdate`) quando `beautyVersion` sobe — NÃO a cada frame
  de arraste geométrico, que não toca pixel nenhum (evita o risco de perf identificado no plano).
- **`src/engine/warp/beauty.ts`** (novo): `applySmoothDab` lê blur SEMPRE da cópia ORIGINAL intocada e
  escreve no canvas de TRABALHO (evita blur-sobre-blur em passadas repetidas) — usa `ctx.filter =
  "blur(Npx)"` (Chromium evergreen) + máscara radial de 5 paradas aproximando o mesmo falloff cosseno
  das ferramentas geométricas. `rebuildBeautyLayer` reconstrói o canvas de trabalho DO ZERO a cada
  mudança em `edits` (replay de todos os `smooth` na ordem) — undo/redo funcionam de graça, mesmo
  princípio do lado geométrico.
- **Teto de plausibilidade** (mesma filosofia de `clamps.ts`/`DOSE_CAP`/`J_MIN`): `SMOOTH_MAX_RADIUS_NORM`
  (0.12, no teto do slider "Pincel" existente), `SMOOTH_MAX_BLUR_PX` (8), `SMOOTH_MAX_INTENSITY` (0.7 —
  nunca 100%, pele suaviza, nunca vira "plástico"/apagada).
  ⚠️ **v1 sem máscara de exclusão automática** (olhos/lábios/sobrancelha) — decisão do plano: as
  9 regiões fixas do editor só têm pontos esparsos, não polígonos de contorno; construir isso é
  trabalho extra numa feature já incerta. v1 conta com raio pequeno (teto 12% da largura) pra exigir
  posicionamento deliberado sobre os olhos. **Gap conhecido, registrado aqui para v2.**
- **UX do traço**: aplica só no `pointerup` (não em live-preview durante o arraste) — decisão
  deliberada pra evitar re-upload de textura full-res a cada frame de drag (risco de perf citado no
  plano); o traço acumula pontos com espaçamento mínimo (`brushRadius*0.4`) durante o arraste e vira
  UM `SmoothStroke` só ao soltar.
- Ferramenta "Suavizar" separada de Inflar/Reduzir (pedido do Rafa), reaproveita os sliders de
  raio/intensidade já existentes.
- **76 testes verdes** (10 novos): confirmam que `type:"smooth"` é no-op em `displacementAt`/
  `jacobianDet`/`minJacobian`/`editMagnitude`/`dosePlanFromEdits`, e que `clampSmoothParams` nunca
  deixa passar raio/intensidade acima do teto (nem com entrada negativa). **Suíte completa (76)
  rodada antes/depois** — este era o item que mais precisava disso, por tocar arquivos centrais de
  anti-inversão de malha e teto de dose.
- Verificado via Playwright em produção (`/tmp/scanner-smooth-test.mjs`): traço na bochecha muda os
  pixels do canvas (confirmado por hash do `toDataURL()`), NÃO aparece pill de dose/procedimento
  (suavização não é procedimento clínico), Ctrl+Z restaura o canvas ao pixel exato de antes, redo
  reaplica o pixel exato de depois. **Regressão**: pontos de região, "Mover ponto" e zoom/pan
  continuam funcionando idênticos (nenhuma quebra nas 4 features anteriores). Zero erros de página.

**Gaps de v1 documentados pro Rafa (não implementados, escopo deliberadamente pequeno):**
- Sem máscara automática de exclusão de olhos/lábios/sobrancelha (só disciplina de raio pequeno).
- Sem preview ao vivo durante o arraste (só no soltar) — trade-off deliberado de performance.
- Perf com fotos muito grandes (>3000px) não foi estressada — os testes usaram a foto padrão do
  "paciente modelo" (~1500px).

---

## Estado final da rodada (5/5 features do plano `/root/.claude/plans/purrfect-baking-moonbeam.md`)

Todas as 5 features aprovadas foram implementadas, testadas (76 testes verdes) e verificadas via
Playwright em produção, cada uma em seu próprio commit. 3DDFA-V2 nativo permanece fora de escopo
(risco de licença do Basel Face Model — ver decisão registrada no início do plano).

**Pendências operacionais que ficam com o Rafa** (nenhuma tocada nesta sessão):
- Setar `DEPLOY_ENV=production` no `server/.env` real + trocar a senha-seed + rodar
  `node scripts/rotate-jwt.mjs && pm2 restart aurea-api` (Feature 3).
- Trava de IDADE ainda é só aviso — decisão consciente do Rafa, não uma pendência técnica.
- v2 do pincel de suavizar: máscara de exclusão de olhos/lábios (Feature 5, gap documentado acima).

---

## PONTOS DE INJEÇÃO CLINICAMENTE REAIS — nova rodada (batches, plano em `/root/.claude/plans/purrfect-baking-moonbeam.md`)

Pesquisa clínica completa (18 agentes, fontes cruzadas: PMC, FDA prescribing info, atlas MD Codes,
journals revisados por pares — cada procedimento verificado por 2ª fonte independente) dos pontos reais
de aplicação de toxina/AH pros 12 procedimentos do catálogo, motivada pelo Rafa apontar que o mento
mostrava 1 ponto central quando a técnica real de quadratura usa 2 pontos bilaterais. Decisões: mento
ganha as 2 técnicas (profissional escolhe), pontos passam a ser por PROCEDIMENTO (não região genérica),
escopo = 12 procedimentos em batches (mais seguro → mais arriscado).

⛔ **3DDFA-V2 nativo permanece fora de escopo** — Rafa propôs "disfarçar" os pesos do Basel Face Model
pra fugir da licença comercial; recusei explicitamente (derivar de dataset licenciado e disfarçar a
origem não remove a obrigação de licença — é dolo, risco jurídico real num produto de saúde comercial).
Mantido insightface.

### ✅ BATCH 1/5 — scaffolding + `ah-nasolabial` + `ah-jaw` (2026-07-01)

- **`src/data/injection-points.ts`** (novo): `InjectionAnchor` = `{kind:"landmark"}` (landmark MediaPipe
  direto, reaproveita o render já existente) OU `{kind:"offset", baseIndex, dxMm?, dyMm?}` (ponto
  calculado — reaproveita o mecanismo de `FreePoint` da feature "pontos livres": posição de repouso
  recalculada a cada render a partir dos landmarks detectados + `displacementAt` de sempre pro arraste
  ao vivo). `ProcedurePointSet{id, procedureId, regiaoId, chipLabel, riskTier, points[]}` — um conjunto
  por procedimento (mais de um quando há variantes, ex. mento).
- **`clamps.ts`/`field.ts`/`plan.ts`/`jacobian.ts`/`landmarks-regioes.ts` intocados** — só troquei DE
  ONDE os pontos vêm, não como arraste/clamp/dose funcionam.
- **`LiquifyEditor.tsx`**: os 5 pontos de consumo de `EDITOR_REGIONS` migrados; chip bar agora itera
  `INJECTION_POINT_SETS` filtrado por `enabled[procedureId]` (só mostra procedimento que a clínica
  realmente oferece); pontos `offset` reaproveitam o render/drag/nudge dos pontos livres (Feature 1)
  via um novo array derivado (`pontosComputados`, `useMemo`, não estado do zustand); `onToggleSet`
  genérico faz variantes do mesmo procedimento serem mutuamente exclusivas (usado já agora pro padrão,
  vira útil de verdade no mento no Batch 2).
- **🐛 Bug real pego ANTES de virar produção** (não pelos testes unitários — pelo script de verificação
  numérica contra a fixture, que virou depois um teste padrão): escolhi `landmark 149/378` pra "corpo
  mandibular" e `172/397` (o gônio anatômico "de verdade", já usado noutro lugar do app) pro ponto de
  ângulo — mas ao *arrastar* na produção, o readout mostrou **"Mento (queixo)"** em vez de "Mandíbula".
  Causa: o sistema de clamp (`limitAt`) resolve a região pelo centroide mais próximo, e como os 12
  centroides de região ficam todos perto de x≈0.5 (média dos 2 lados), um ponto lateral é discriminado
  quase só pela altura (Y) — e nessa altura específica, várias regiões ficam a poucos milímetros de
  distância umas das outras (fronteira "photo finish"). **Descoberta extra**: o MESMO problema já
  existia, sem ninguém notar, no `editor-regions.ts` ANTIGO — o landmark 205 (usado pra "nasolabial"
  desde sempre) resolve pra `nasal-ponta`, não `nasolabial`. Ninguém via porque o sistema antigo nunca
  afirmava "este ponto É desse procedimento específico" — só agora que cada ponto tem rótulo clínico
  próprio esse desalinhamento fica visível e importa de verdade.
- **Fix**: escrevi um script de verificação (depois virou teste Vitest padrão — ver abaixo) que roda o
  MESMO algoritmo de `limitAt`/`regionCentroids` contra a fixture real e confere se cada ponto proposto
  resolve pra região certa. Troquei os candidatos até achar landmarks que (a) ficam anatomicamente
  plausíveis E (b) resolvem pra região correta com alguma margem: `ah-jaw` agora usa 2 pontos por lado
  ao longo do corpo mandibular (`landmark` 136/194 direito, 365/406 esquerdo — "posterior"/"anterior",
  não mais "gônio" exato, que cai bem na fronteira entre 3 regiões nesse esquema); `ah-nasolabial` usa
  49/278 em vez do 205/425 antigo.
- **Novo teste de regressão PADRÃO** (`tests/injection-points.test.ts`, describe "cada ponto resolve pra
  REGIÃO CORRETA"): roda `regionCentroids`/`limitAt` de verdade (não uma reimplementação) contra TODOS
  os `INJECTION_POINT_SETS` — vai cobrir automaticamente os próximos batches conforme forem adicionados,
  pra esse tipo de erro nunca mais passar despercebido.
- **Achado incidental (não é bug meu, é comportamento pré-existente)**: se só 1 procedimento está ativo
  no editor e o profissional desliga o único chip, `activeRegions` zera e um `useEffect` de "seleção
  padrão por hipótese" (que já existia, guard `activeRegions.length > 0`) re-liga automaticamente algo
  — o profissional não consegue ficar com ZERO chips ativos. Confirmado que essa mesma lógica já existia
  antes das minhas mudanças (não é regressão) — fora de escopo corrigir agora, só documentando.
- 90 testes verdes (14 no novo arquivo). Verificado via Playwright em produção
  (`/tmp/scanner-injection-batch1-test.mjs`): chips corretos, 4 pontos com tooltip clínico específico
  no jawline, readout **"Linha da mandíbula"** (corrigido — antes mostrava "Mento" errado), 2 pontos na
  nasolabial, toggle liga/desliga funcionando (com 2+ ativos), pontos livres (Feature 1) sem regressão.
  Zero erros de página.

### ✅ BATCH 2+3/5 — 9 procedimentos + 2 parciais + limpeza (2026-07-01)

Consolidado num único round (Rafa autorizou "todos de uma vez"). `LiquifyEditor.tsx` **não precisou de
nenhuma mudança nova** — a migração do Batch 1 já deixou os 5 pontos de consumo genéricos
(`INJECTION_POINT_SETS` inteiro, filtrado por `enabled[procedureId]`), então cada procedimento novo
entrou só editando `src/data/injection-points.ts`.

**Shipado (9 procedimentos, 12 conjuntos de pontos contando as 2 variantes do mento):**
- **`btx-frontal`** — 6 pontos `offset` (dyMm:-20 a partir das 6 sobrancelhas 107/336/66/296/105/334).
  Landmark de sobrancelha sozinho resolve pra "glabela" (baixo demais); regra clínica "≥2cm acima do
  rebordo orbitário" bateu com -20mm de folga confortável.
- **`ah-mento` (2 técnicas, chip mutuamente exclusivo via `onToggleSet` já existente do Batch 1)**:
  **lateral/quadratura** (landmarks 176/396, base lateral bilateral — a correção original que o Rafa
  pediu) e **central/alongamento** (landmark 175, pogônio/gnátio — pesquisa corrigiu a hipótese inicial:
  o objetivo real é alongar a distância mento-labial verticalmente, não projetar o queixo pra frente).
- **`bio-face`** (bioestimulador de colágeno) — 8 landmarks, 4 sub-zonas clínicas × 2 lados
  (126/101/142/209 direito, 355/330/279/366 esquerdo). Verificado: território "malar" que resolve certo
  é mais estreito à direita que à esquerda nesse esquema de centroides — geometria do esquema, não erro
  de escolha.
- **`fios-mandibula`** (PDO) — entrada + saída/ancoragem × 2 lados; saída reaproveita os landmarks já
  verificados de `ah-jaw` (136/365). **2 exceções documentadas** (ver teste): a entrada pré-tragal, na
  altura do trago, não tem NENHUM landmark que resolva pra mandibula/masseter nesse esquema —
  135(D)→"labios", 367(E)→"masseter" em vez de "mandibula" (sempre 2º lugar, margem estreita) — mesma
  classe de bug do periorbital, aceito e registrado como exceção formal no teste de regressão em vez de
  escondido.
- **`btx-glabela`** — prócero central (landmark 9) + 2 pares corrugador medial/lateral (2 landmark + 2
  offset). Região mais robusta de toda a pesquisa (margem 0.01–0.025 pra "glabela"). Confirmado limpo
  via Playwright isolado (arrastar "Prócero" e "Corrugador lateral — direito" → readout "Glabela" nos
  dois, depois de eu ter inicialmente testado um ponto errado por causa de chips residuais — ver nota
  de metodologia abaixo).
- **`ah-malar`** — reaproveita deliberadamente 3 dos 4 landmarks de `bio-face` (mesmo território
  anatômico, substância diferente — não é duplicação).
- **`ah-temporas`** (⚠️ **só lado ESQUERDO**) e **`btx-masseter`** (⚠️ **só lado ESQUERDO**) — o lado
  DIREITO de ambos é estruturalmente bloqueado: varredura exaustiva confirmou que nenhum ponto
  anatomicamente plausível resolve pra "temporas"/"masseter" à direita nesse esquema de centroides
  (mesma raiz do bug do periorbital). Decisão própria (não do Rafa) de enviar parcial — risco médio, não
  alto, e assimetria unilateral documentada é mais aceitável que os 3 casos de risco alto adiados.
- **`ah-labios`** — tubérculo central (landmark 13, trocado do landmark 0/arco-do-cupido que não resolvia
  pra "labios") + 4 pares landmark/offset. Lado esquerdo da boca tem território "labios" mais estreito
  que o direito — usa `OffsetAnchor` a partir de 14/16 em vez de landmark MediaPipe padrão.

**⛔ Batch 4 CANCELADO** (não "adiado depois de tentar" — decisão explícita do Rafa ao ver o escopo do
bug crescer): `btx-pesgalinha`, `ah-tear` (ambos bloqueados por "periorbital") e `ah-rino` (bloqueado por
"nasal-dorso", que colapsa com "periorbital" na mesma altura — só a ponta do nariz, landmark 1, resolve
certo; é o procedimento de MAIOR risco de toda a pesquisa, anastomose com a artéria oftálmica). Varredura
exaustiva provou que reindexar (`REGIOES.indices`) não resolve — testadas 4 combinações diferentes pra
periorbital, nenhuma funciona: o centroide bilateral sempre cai perto de x≈0.5 (linha média), tornando Y
(não X) o fator dominante, e várias regiões ficam a poucos mm de distância na mesma altura ("fronteira
photo finish"). **Ideia de produto do Rafa pros 2 primeiros**: o efeito visual desejado de
pés-de-galinha/olheira é mais parecido com o que o **pincel de suavizar** (Feature 5, textura/pixel) já
faz do que com warp geométrico de pontos — avaliar automatizar esse link numa sessão futura. **Direção de
arquitetura do Rafa pro conserto real**: "macro/micro mapeamento" de região (regiões amplas continuam
existindo, ganham sub-regiões finas dentro — ex. periorbital-direita/periorbital-esquerda) + aproveitar o
zoom já existente no editor pra precisão dentro da micro-região. Ambos registrados em
`/root/.claude/projects/-root/memory/aurea-suavizar-periorbital-ideia.md` pra retomar depois.

**Metodologia de verificação (reforçada nesta rodada)**: todo ponto foi conferido ANTES de virar código
contra `/tmp/verify-points.mjs` (réplica exata de `regionCentroids`/`limitAt` rodando contra a fixture
real `landmarks-mulher.ts`), e o teste de regressão padrão (`tests/injection-points.test.ts`, describe
"cada ponto resolve pra REGIÃO CORRETA") cresceu automaticamente para cobrir os 9 procedimentos novos sem
precisar escrever teste por teste — ele itera `INJECTION_POINT_SETS` inteiro. Nova constante
`EXCECOES_REGIAO_VIZINHA` documenta formalmente as 2 exceções de `fios-mandibula` (em vez de afrouxar o
teste ou esconder o problema). **Lição de metodologia de teste (Playwright)**: ao testar glabela
isoladamente, um script inicial pegou `pts[0]` (primeiro ponto no DOM) achando que seria um ponto de
glabela — mas com múltiplos chips ainda ativos (o `useEffect` de "seleção padrão por hipótese", já
documentado no Batch 1, impede zerar os chips), `pts[0]` era na verdade um ponto da mandíbula, que também
resolve corretamente — não era bug, era teste mal isolado. Corrigido testando pelo `title` exato do
tooltip clínico (`"Prócero — linha média"`, `"Corrugador lateral — direito"`) em vez de por posição no
DOM — confirma glabela de verdade, com margem.

**Batch 5 (limpeza)**: `src/data/editor-regions.ts` **apagado** (confirmado, só 3 menções residuais em
comentários, zero import/uso real). `tsc --noEmit` limpo, **100 testes verdes**, build de produção verde
(`LiquifyEditor` chunk 486KB/124KB gzip — cresceu por causa da massa de dados clínicos, sem lazy-load
adicional necessário nesta rodada).

**Estado final da rodada de pontos de injeção**: 9/12 procedimentos com pontos clinicamente reais
(2 deles só lado esquerdo), 3/12 adiados pra sessão futura com plano de arquitetura já combinado com o
Rafa. `editor-regions.ts` removido — `injection-points.ts` é agora a única fonte de pontos do editor.

## PRÓXIMO (retomar daqui — sessão futura, não iniciar sem pedido explícito do Rafa)

1. **Conserto do esquema de região** (`landmarks-regioes.ts`/`clamps.ts`): "macro/micro mapeamento" —
   regiões bilaterais amplas (periorbital, nasal-dorso, temporas, masseter) ganham sub-regiões
   direita/esquerda, resolvendo o colapso de centroide perto de x≈0.5. Toca `procedure-catalog.ts` e
   `suggest/engine.ts` também (ambos só importam o TIPO `RegiaoId`, não os dados — blast radius já
   mapeado). Acompanha: zoom já existente no editor vira ferramenta de precisão dentro da micro-região.
2. **Depois do conserto**, implementar os 3 procedimentos adiados: `btx-pesgalinha` e `ah-tear` — avaliar
   primeiro se fazem mais sentido como link automatizado pro pincel de suavizar (ideia do Rafa) em vez de
   pontos de warp geométrico; `ah-rino` com o mesmo rigor de verificação já estabelecido (risco vascular
   mais alto de toda a pesquisa).
3. **Opcional, menor**: completar o lado direito de `ah-temporas`/`btx-masseter` (hoje só esquerdo) — só
   é possível depois do conserto de esquema do item 1, mesma causa raiz.
4. Pendências operacionais antigas que continuam com o Rafa (não mudam): `DEPLOY_ENV=production` +
   rotação de senha-seed/JWT_SECRET antes de pacientes reais.

---

## ✅ CONSERTO DO ESQUEMA DE REGIÃO (macro/micro) + 3 procedimentos desbloqueados + PROFUNDIDADE 3D (2026-07-01)

Pesquisa prévia (5 frentes paralelas) concluiu que dava pra resolver os 2 pedidos do Rafa **sem
adicionar nenhum modelo/dependência nova**: (1) separar os índices de cada região bilateral por lado
em vez de trocar o esquema inteiro, e (2) usar o `z` que o MediaPipe já fornece (capturado, nunca usado)
pra dar relevo real ao preview. Implementado por um esquadrão de agentes em paralelo, **com 2 problemas
reais pegos e corrigidos DEPOIS do relatório dos agentes** — ver "Achados na revisão" abaixo.

### Conserto do bug de região (`landmarks-regioes.ts` + `clamps.ts`)

- `RegiaoFacial` ganhou um campo opcional `lados?: {direita, esquerda}`. As 6 regiões bilaterais
  (periorbital, têmporas, malar, masseter, nasolabial, mandibula) agora têm seus índices ORIGINAIS
  divididos por lado (usando a convenção já documentada x<50%=direito/x>50%=esquerdo, verificada índice
  a índice contra a fixture real antes de codar).
- `regionCentroids()` gera DOIS centroides pra cada região bilateral (um por lado, mesmo `id`) em vez de
  UM centroide médio dos dois lados — a causa raiz do bug era essa média colapsar perto de x≈0.5.
  `limitAt()`/`RegiaoId`/`MAX_BY_REGION` e TODOS os outros consumidores (catálogo, motor de sugestão,
  pontos de injeção) **não mudaram nem uma linha** — o contrato público é idêntico, só ficou mais preciso
  por dentro. Fix cirúrgico, exatamente como planejado.
- **Efeito colateral, esperado e corrigido**: como o esquema de "território" de cada região mudou, uma
  boa quantidade de pontos já shipados (que "acertavam" a região antes por causa do bug, não apesar
  dele) passou a resolver diferente. Ver "Achados na revisão" — todos corrigidos antes do deploy.

### 3 procedimentos desbloqueados (`injection-points.ts`)

- **`btx-pesgalinha`** (periorbital, risco médio): leque de 3 pontos por lado ao redor do canto externo
  do olho (landmarks 130 D / 359 E + offsets ±3mm).
- **`ah-tear`** (periorbital, **risco alto**): 2 pontos por lado ao longo do sulco nasojugal
  (landmarks 23 D / 253 E + offset +3mm), supraperiosteal.
- **`ah-rino`** (nasal-dorso, **MAIOR risco do catálogo** — anastomose com artéria oftálmica): 3 pontos
  **só na linha média** (radix=6, dorso médio=197, supratip=195) — **verificado numericamente que cada
  um fica ≤1mm da linha média real** (0.78mm/0.74mm/0.56mm), teste dedicado em
  `tests/injection-points.test.ts`. Landmark 168 (nasion anatômico) e 1 (ponta) ficaram de fora por
  resolverem pra regiões vizinhas (glabela/nasal-ponta), não nasal-dorso.
- **`ah-temporas`/`btx-masseter`**: completado o lado direito que faltava (antes só esquerdo) —
  `temporas-d` (landmark 234), `mass-sup-d`/`mass-medio-d`/`mass-inf-d` (landmarks 213/192/138,
  correspondência geométrica real ao espelhar a posição relativa do lado esquerdo, não um "espelho
  ingênuo" de índice — testado que o espelho ingênuo caía em região errada).
- **Mudança de segurança em `procedure-catalog.ts`**: `ah-rino` estava com disclaimer genérico
  (`D_INJ`) e `enabledDefault:true`, inconsistente com o risco que a própria pesquisa desta rodada
  confirmou (maior de todo o catálogo). Alinhado com o padrão já usado em `ah-tear`: agora
  `disclaimer: D_VASC` + `enabledDefault: false`. Verificado no Settings em produção: aparece
  desmarcado por padrão.

### Achados na revisão (ANTES do deploy — não estavam no relatório dos agentes)

O teste de regressão padrão (`describe("cada ponto resolve...")`) para de checar no PRIMEIRO ponto que
falha dentro de cada `it` — isso mascarou o tamanho real do problema. Rodei uma verificação separada que
confere TODOS os pontos de uma vez (sem esse short-circuit) e achei **10 pontos afetados** (o relatório
dos agentes só tinha pego 4). Todos corrigidos com o mesmo método de sempre (candidato → verificar contra
a fixture real → só aceitar com margem clara):
- `ah-jaw` (jaw-ant-d **e** jaw-ant-e, esquerdo não tinha sido checado): 194→150, 406→379.
- `bio-face`/`ah-malar` (6 de 8 pontos malar, não só 2): o território que "malar" vence encolheu bem
  mais do que o esperado depois do split — sup-med/ligamento (126→117 D, 355→346 E), lateral/arco
  (101→137 D, 330→352 E), inferomedial (142→50 D, mantido 279 E), pré-auricular (209→187 D, mantido
  366 E). Todos verificados com margem ≥18% sobre o 2º colocado.
- `btx-frontal` (frontal-lateral-d/e): passou de offset simples (landmark 105/334, dyMm:-20) pra partir
  do landmark medial (107/336) com um deslocamento lateral adicional (dxMm:∓15) na MESMA altura — mais
  coerente clinicamente (fileira na mesma altura) que só aumentar a altura do ponto lateral sozinho, e
  com margem bem melhor (~11% vs. ~4% testando só a altura).
- `100 → 111 testes`, todos verdes. **Verificado via Playwright em produção, procedimento por
  procedimento, em sessões isoladas** (script de teste combinado tinha um bug de estado que mascarava
  resultado — corrigido testando cada um numa página nova).

### ✅ PROFUNDIDADE 3D no preview (`WarpCanvas.tsx` + novo `engine/warp/depth.ts`)

- `interpolateZ(lms,x,y,k=8)`: interpola o `z` do MediaPipe (já capturado, nunca usado) em qualquer
  ponto da grade via inverse-distance-weighting sobre os 478 landmarks. Pura, testada
  (`tests/depth.test.ts`, 6 testes) contra a fixture real com um `z` sintético plausível (a fixture
  offline só tinha x,y).
- A malha 49×49 do `WarpCanvas` ganhou profundidade real de base (`zGrid`, `useMemo` por
  landmarks/toggle, recalculado só quando muda a foto — não a cada frame de edição). `computeVertexNormals()`
  + material trocado de `MeshBasicMaterial` (sem luz) pra `MeshStandardMaterial` (roughness 0.85) +
  2 luzes novas na cena (direcional suave de cima-esquerda + ambiente fraco). Ortogonal ao warp
  geométrico de sempre (só x,y) — mesmo princípio da camada de beleza do pincel de suavizar.
- Toggle "◐ Profundidade 3D" no editor (`store/editor.ts: depth3d`, default `true`).
- **🐛 Bug real pego SÓ na verificação visual via Playwright** (não pelos testes unitários, que usam
  fixture sintética sem esse problema): a câmera ortográfica tinha `near/far` fixos em `(-1,1)` desde o
  construtor — só `left/right/top/bottom` eram reprojetados pro tamanho do palco em pixels a cada
  render. O relevo (z × `DEPTH_SCALE=60`) passou a exceder esse range antigo pras áreas de mais
  profundidade (nariz, bochecha), e a câmera **cortava (clipping) o centro inteiro do rosto** —
  confirmado por screenshot: um buraco em forma de ampulheta no meio da cara, só a borda sobrando.
  Fix: `near=-1000/far=1000` (margem generosa), recalculado junto com left/right/top/bottom. Re-verificado
  por screenshot: rosto completo, sem buracos, com e sem o toggle.
- Efeito é **sutil por design** (evitar caricatura) — visualmente quase imperceptível no screenshot a
  100% de zoom; Rafa deve testar ao vivo pra julgar se quer mais intensidade (`DEPTH_SCALE` é a única
  constante a ajustar).

**Estado final**: 111 testes verdes, tsc limpo, build limpo, deployado e verificado em produção
(procedimento por procedimento + screenshots do relevo 3D antes/depois do fix de clipping).

**PRÓXIMO** (fora de escopo desta rodada, registrado pra futuro): lado direito de têmporas/masseter já
completo — não sobrou nenhuma região bilateral parcial. `DEPTH_SCALE` pode ser aumentado se o Rafa achar
o relevo fraco demais ao testar ao vivo. Pendências operacionais antigas continuam as mesmas (rotação de
credenciais antes de pacientes reais).

---

## ✅ CURVATURA DE SUPERFÍCIE (matemática pura) — overlay de ressalto/sulco (2026-07-01)

Depois da profundidade 3D (relevo via `z` do MediaPipe), o Rafa perguntou especificamente pela "questão
da matemática pura" que a pesquisa original tinha levantado (frente 5 das 5 pesquisas paralelas) — pediu
pra implementar e, se precisasse, pesquisar mais pra deixar mais fiel.

- **`src/engine/warp/curvature.ts`** (novo): `meanCurvatureGrid(zGrid, n, smoothPasses=3)` — fórmula
  clássica de curvatura média de height field via diferenças finitas centrais (confirmada por pesquisa
  na web contra fonte primária, não de memória: `H = [(1+fy²)fxx − 2·fx·fy·fxy + (1+fx²)fyy] /
  [2(1+fx²+fy²)^1.5]`). Zero IA, zero modelo externo, zero licença — só geometria diferencial sobre a
  grade 49×49 que a Profundidade 3D já calcula.
- **Convenção de sinal testada, não assumida**: aplicada sobre profundidade (`-z`, já que o MediaPipe usa
  "menor z = mais perto da câmera"), verificado com fixtures sintéticas de bump/valley conhecidos —
  H<0 = convexo/ressalto (maçã do rosto, ponta do nariz), H>0 = côncavo/sulco (nasolabial, tear-trough).
- **🐛 Bug real pego na verificação visual, corrigido antes de considerar pronto**: a primeira versão,
  sem pré-suavização, deu um resultado em "xadrez" de ruído cobrindo o rosto inteiro — não destacava
  ressalto/sulco de verdade. Causa: o `z` interpolado por IDW é contínuo mas NÃO suave (2ª diferença
  célula-a-célula alterna de sinal quase a cada passo, confirmado numericamente), e curvatura precisa de
  2ª derivada — que amplifica esse ruído. Fix: blur de caixa separável (3 passes) sobre a profundidade
  ANTES de diferenciar (prática padrão pra estimar curvatura sobre dado ruidoso). Reverificado numérica E
  visualmente: sinal ficou limpo e coerente (ex. crista do dorso nasal destacada em âmbar, sem ruído
  espalhado pelo resto da pele).
- **`src/components/CurvatureOverlay.tsx`** (novo, mesmo padrão do `StressOverlay.tsx` já existente):
  heatmap translúcido — âmbar=convexo/ressalto, azul=côncavo/sulco — só aparece onde a magnitude passa
  de um piso (pele lisa fica limpa). Toggle "◑ Curvatura" no editor (`store/ui.ts: showCurvature`,
  default `false`, mesmo padrão do toggle "▦ Estresse").
- **10 testes** (`tests/curvature.test.ts`): sinal de bump/valley/flat, escala com amplitude, bordas sem
  NaN, e — importante — 2 testes específicos de que a suavização remove ruído célula-a-célula SEM apagar
  o sinal largo de verdade (comparando com/sem suavização no mesmo dado sintético ruidoso).
- **Escopo desta rodada** (deliberado, não é lacuna esquecida): implementei só a "matemática pura" +
  visualização. NÃO toquei no sistema de classificação de região (`clamps.ts` — já corrigido e verificado
  nesta mesma sessão, mexer de novo sem necessidade demonstrada seria risco desnecessário) nem construí a
  máscara automática de exclusão de olhos/lábios pro pincel de suavizar (usaria curvatura + os contornos
  de olho/lábio que `facemesh-connections.ts` já tem prontos — ambos ficam como extensão futura, não
  pedidos explicitamente nesta rodada).

**Estado final**: 121 testes verdes (119→121... na verdade 111→121, +10), tsc limpo, build limpo,
deployado e verificado visualmente em produção (overlay ligado/desligado, sem erros de página).

---

## ✅ AJUSTE FINO — profundidade 3D ficou visível de verdade (2026-07-01)

Rafa pediu pra ajustar o `DEPTH_SCALE` (efeito tinha ficado sutil demais). Na comparação visual real
(Playwright, não só olhar o número), o gargalo não era só a escala — era a luz-chave vir quase de FRENTE
(`keyLight.position` com Z alto, pouco X), que revela pouquíssimo relevo numa superfície rasa por
natureza. Corrigido junto:
- `DEPTH_SCALE`: 60 → 130.
- Luz-chave: de quase-frontal `(-0.4, 0.6, 1)` pra RASANTE `(-1.3, 0.5, 0.25)` — mais X, bem menos Z.
- Luz ambiente: 0.65 → 0.45 (mais contraste, sombra ainda não vira preto puro).

**Verificado por screenshot real, ligado vs. desligado, lado a lado**: agora dá pra ver claramente um
gradiente de sombra (lado da luz vs. lado oposto) e relevo do nariz/bochecha/mandíbula — antes disso os
dois estados (ligado/desligado) eram quase indistinguíveis no screenshot, apesar de o valor anterior ter
sido "testado" numa rodada anterior. **Lição**: "testei e ficou bom" de um agente precisa de comparação
visual real lado a lado, não só a palavra de quem implementou — mesma lição já registrada nesta sessão
pro bug de clipping da câmera.

121 testes continuam verdes (mudança é só render/tuning, sem lógica nova), tsc limpo, build limpo,
deployado.

---

## ✅ AUDITORIA AGNÓSTICA + PRIMEIRAS CORREÇÕES DE SEGURANÇA (2026-07-01)

Rafa pediu uma auditoria completa e agnóstica do sistema — esquadrão de 9 agentes em paralelo
(segurança/LGPD, qualidade de código, banco de dados, segurança clínica do software, especialista em
harmonização orofacial com acesso a literatura, testes, falhas silenciosas, performance, a11y), cada
achado passando por verificação adversarial (um segundo agente tentando refutar antes de confirmar).
**40 achados confirmados**, consolidados em 27 no relatório final (7 crítico/alto, 11 médio, 9 baixo).

Corrigidos os 3 primeiros itens críticos + o bug de dose:

- **RBAC ausente** (`server/src/routes/sessions.ts`, `consent.ts`): nenhuma rota usava
  \`requireRole\` (só \`requireAuth\` genérico) — um profissional \`role:"view"\` (deveria ser só-leitura)
  conseguia criar/editar/**apagar** prontuário via API direta. Fix: \`requireRole("admin","prof")\` em
  POST/DELETE de sessions.ts e POST /consent. GET continua aberto pra todos os papéis autenticados.
- **IDOR**: \`profissionalId\` já existia no schema (\`Paciente\`/\`Sessao\`) mas nunca era preenchido nem
  usado pra filtrar — qualquer profissional lia/apagava paciente de qualquer outro. Fix: \`POST /sessions\`
  agora grava o dono; \`GET /pacientes\` filtra por dono (exceto \`admin\`, que continua vendo tudo — decisão
  do Rafa, é o comportamento atual e a base do multi-tenant futuro); as demais rotas devolvem **404** (não
  403, anti-enumeração) se o recurso não pertencer ao profissional autenticado.
  ⚠️ **Nota de produto importante**: o Rafa confirmou que o destino real é **multi-tenant completo**
  (cada profissional assinante com seu próprio segmento — pacientes, personalização, laudo com logotipo
  próprio, formulário de onboarding) — isso é uma iniciativa maior, própria, **não implementada agora**.
  O que foi feito hoje é só a correção de segurança imediata (isolamento por dono), que também é a base
  necessária pra esse futuro multi-tenant.
- **Dose de toxina contada em dobro** (`src/components/SessionActions.tsx`): depois de salvar, o total de
  90 dias buscado do backend já incluía a sessão recém-salva, e a mesma dose era somada de novo a partir
  das edições ainda abertas na tela — duplicando o valor no aviso de segurança E no laudo PDF. Fix de 1
  linha: `setPriorBtxU(r.btxU - dose.totals.btxU)` em vez de `setPriorBtxU(r.btxU)`.
- **Suíte de testes do backend criada do zero** (`server/tests/`, 49 testes — antes não existia nenhum):
  `auth.test.ts` (login, requireAuth, revogação por tokenVersion), `rbac.test.ts` (view bloqueado,
  prof/admin liberados), `isolamento.test.ts` (o mais importante — valida o fix de IDOR ponta a ponta via
  HTTP real: profissional B recebe 404 em tudo que pertence a A, admin não é restrito), `encrypt.test.ts`
  (round-trip de cifra/decifra), `audit.test.ts` (integridade da cadeia de hash). Banco de teste
  descartável em `/tmp`, nunca toca o banco real — `global-setup.ts` roda `prisma db push` só contra o
  arquivo de teste, confirmado por mtime que `dev.db` real nunca muda.
  🐛 **Bug de portabilidade pego na minha revisão**: a implementação inicial tinha `/usr/bin/npx`
  hardcoded no setup do banco de teste (confusão entre o hook do Claude Code que só afeta comandos que
  EU rodo via ferramenta Bash, e uma chamada real de `child_process` dentro do próprio código de teste,
  que nunca passa por esse hook) — corrigido pra `npx` simples, testado que funciona igual.

Tudo revisado por mim linha a linha antes de aceitar (mesma prática desde o início da sessão) — nenhum
commit/deploy do backend ainda, fica pra confirmação explícita do Rafa antes de reiniciar o PM2 de
produção (é autenticação/acesso a dado clínico rodando ao vivo).

**Pendente da auditoria** (não implementado ainda, ordem sugerida): teto de dose duplicado no cálculo
real de 90d é feito em SQL sem teste; contraindicações nunca aparecem no ponto de decisão (só num painel
isolado); falha de decifragem retorna `null` silenciosamente (indistinguível de expurgo LGPD legítimo);
têmporas/nasolabial com risco clínico subestimado; disclaimer da rinomodelação cita a zona errada;
resto é dívida técnica de performance/a11y/cobertura, ver relatório completo da auditoria (não persistido
em arquivo — foi entregue direto na conversa).

---

## ✅ OBSERVABILIDADE (numeração + auditoria pesquisável) + FALHAS SILENCIOSAS + CONTRAINDICAÇÕES (2026-07-01)

Rafa pediu numeração sequencial + forma de auditar/buscar (log de atividades e observabilidade), e pra
continuar a sequência da auditoria agnóstica (falhas silenciosas restantes + contraindicações). 3 tracks
em paralelo + migração real do banco de produção.

### Numeração sequencial + auditoria pesquisável
- **Achado real do agente, corrigido**: o plano original pedia `@default(autoincrement())` em `numero`/
  `seq` — Prisma só permite isso em campo `@id`, e o `@id` de `Paciente`/`AuditLog` já é o UUID. Pivô
  correto: numeração atribuída **pela aplicação** (`server/src/sequence.ts`), não pelo SQLite —
  `Paciente.numero` via `MAX(numero)+1` dentro de uma transação; `AuditLog.seq` reaproveitando a fila
  que `audit.ts` já usa pra serializar o encadeamento de hash (zero corrida nova).
  ⚠️ Nota técnica não 100% resolvida: `Paciente.numero` depende do isolamento de transação do SQLite via
  Prisma pra evitar corrida entre 2 `POST /sessions` simultâneos de pacientes novos — na pior hipótese,
  falha alto (constraint `@unique`), nunca duplica silenciosamente. Baixo risco pro volume de uma
  clínica pequena, mas registrado pra se o app crescer.
- **`GET /admin/audit`** ganhou filtro real (`action`, `result`, `de`/`ate`, `pacienteId` resolvido pro
  hash antes de filtrar — respeita o design de nunca guardar id em claro) + paginação de verdade (antes
  só "40 últimos"). UI nova em `AdminModal.tsx` (aba Segurança).
- **Migração no banco real, com backfill seguro** (nullable → backfill por ordem de criação → travar
  NOT NULL): 6 pacientes numerados 1-6, 218 registros de auditoria numerados 1-218, confirmado via
  contagem antes/depois. PM2 reiniciado, testado ao vivo (login, listagem com `numero`, busca de
  auditoria com filtro/paginação) — zero erro de página.

### Falhas silenciosas corrigidas
- Falha de decifragem (nome/foto) agora audita `DATA_ACCESS` `FAILURE` `decrypt_error` — fica
  distinguível de expurgo LGPD legítimo (que já tinha seu próprio `PURGE`, confirmado).
- `HistoryModal.tsx::excluirFicha` não finge mais sucesso quando a exclusão LGPD falha — mostra erro
  real, não fecha o painel.

### Contraindicações no ponto de decisão
- `Suggestion`/`Hypothesis` ganharam `contraindicacoes: string[]`; aparecem inline nos cards do editor,
  no painel de hipóteses e no laudo PDF — confirmado visualmente em produção (card "Preenchimento malar"
  mostrando "⚠️ Contraindicações: Gestação e lactação...").

### Nota de processo
As 3 tracks rodaram em paralelo tocando arquivos parcialmente sobrepostos (`sessions.ts` foi editado por
2 delas ao mesmo tempo) — os relatórios individuais mencionaram fricção real durante a execução
(um teve que reverter/restaurar `schema.prisma` temporariamente pra rodar sua própria suíte). Revisão
minha linha a linha confirmou que o resultado FINAL em disco está correto e coerente (nada foi perdido),
mas é um lembrete de que rodar múltiplos agentes em paralelo no MESMO arquivo pede revisão extra —
watchlist pra próxima vez: preferir tracks com arquivos disjuntos, ou isolar em git worktree quando não der.

**Estado final**: 123 testes de frontend + 49 de backend, tsc limpo nos dois, build limpo, migração
aplicada com backfill verificado, deployado (frontend + backend reiniciado), tudo confirmado ao vivo via
Playwright (numeração, busca de auditoria, contraindicações) sem erro de página.

**Discussão em aberto, não decidida**: Rafa levantou a ideia de o sistema virar multi-tenant de verdade
(cada profissional assinante com sua própria base de pacientes, laudo com logotipo próprio, onboarding)
e cogitou usar o CRM Twenty como base pro Scanner. Ficou combinado adiar essa decisão — é arquitetura
grande (dado de saúde num CRM hoje usado só pra lead comercial, requisitos de cifragem/auditoria que o
Scanner já tem sob medida e não se sabe se o Twenty suporta) — fica reservado pra pesquisa/conversa
dedicada numa sessão futura.

---

## ✅ PERFIL DA CLÍNICA + MARCA NO LAUDO + MÁSCARA DO PINCEL + TETO DE RESOLUÇÃO (2026-07-01)

Rumo à produção do SaaS. Decisões do Rafa nesta rodada: **cobrança fica de fora** (vai usar um checkout
mais sofisticado tipo Stripe, decisão separada — NÃO amarrei nada no Asaas); o que entra agora é o
**formulário de perfil da clínica** que personaliza o cabeçalho/rodapé dos documentos. Além disso, 2
melhorias técnicas da auditoria de melhorias.

**Investigação prévia (3 frentes, read-only) que embasou tudo** — registrada aqui pra não repetir:
- **Multi-tenant**: o isolamento por dono já está ~85% pronto (feito na rodada anterior). O gap real é a
  camada de negócio (cadastro/cobrança/marca), não o isolamento. Existe `licitatech-accounts`
  (conta.licitatech.online, Asaas, JWT compartilhado, signup pronto) reaproveitável pra auth+billing —
  MAS o Rafa vai trocar o checkout, então isso fica pendente da decisão de checkout.
- **Twenty CRM como base**: veredito NÃO (opção B rejeitada). O Twenty (v2.15, Docker em `/root/twenty-crm`)
  não cifra campo sensível, não tem auditoria imutável, não expira anexo — as 3 coisas que o Scanner já
  tem e que app de saúde precisa; e o próprio DPA do Twenty diz que não é feito pra dado de saúde.
  Recomendação: manter backend próprio (A) agora; híbrido (só metadado comercial no Twenty) no futuro.
- **Melhorias técnicas**: máscara olho/lábio no pincel (alto valor, feito) e teto de resolução (feito)
  são os de melhor custo-benefício. MITO derrubado: "foto HD melhora a análise" é FALSO — o MediaPipe
  reamostra pra ~192px internamente, então landmarks/métricas são idênticos acima de ~1000-1500px; HD só
  ajuda a nitidez visual, não a precisão. Refinos adiados: filtro bilateral na curvatura; matriz métrica
  do MediaPipe pra escala do relevo. Pulados (gold-plating): malha adaptativa, malha anatômica no warp.

**Perfil da clínica + marca no laudo** (2 agentes em paralelo, revisado por mim linha a linha):
- `Profissional` ganhou 9 campos OPCIONAIS (nomeClinica, cnpj, responsavelTecnico, registroConselho,
  telefone, endereco, emailContato, logoDataUrl, perfilCompletoEm). Migração aditiva/nullable aplicada no
  banco real (sem backfill, sem risco).
- `server/src/routes/perfil.ts` (novo): `GET/PUT /me/perfil` — SEMPRE opera em `req.user.id`, nunca aceita
  id de fora (sem IDOR). Logo validado como data URL de imagem + limite ~500KB.
- 🐛 **Bug latente real pego pelo agente**: `adminRouter.use(requireRole("admin"))` é sem path → intercepta
  com 403 QUALQUER rota `/api/*` montada DEPOIS dele. Por isso `perfilRouter` teve que ser montado ANTES
  do `adminRouter` (senão `/me/perfil` daria 403 pra não-admin). Verificado e corrigido.
- Frontend: `PerfilModal.tsx` (formulário no padrão dos modais existentes, upload de logo reduzido a
  ~256px no cliente), onboarding automático no 1º login (dispensável, não bloqueia), botão "🏥 Minha
  clínica" no rail. `pdf.ts` desenha logo+clínica no cabeçalho e responsável+CRO+CNPJ+contato no rodapé
  quando há perfil; cai no genérico quando não há (sem quebrar).
- Verificado ao vivo: form renderiza com dados salvos, GET/PUT persistem, `perfilCompletoEm` marca no 1º
  preenchimento.

**Máscara + teto de resolução**:
- `src/engine/warp/mask.ts` (novo): encadeia as arestas dos contornos do MediaPipe (olho/lábio/sobrancelha)
  em anéis ordenados + point-in-polygon (ray casting) + dilatação ~12% pra proteger a borda (cílio/vermelhão
  do lábio). `beauty.ts` zera o alpha do dab dentro das zonas de exclusão (LIGADA por construção — sempre
  correto pra ferramenta clínica). 17 testes. Verificado ao vivo: pincel passa sobre o olho e os olhos
  ficam INTACTOS.
- `WarpCanvas.tsx`: teto de textura adaptativo (piso 2048 = mínimo garantido do WebGL, teto 4096) via
  downscale em canvas scratch; `generateMipmaps=false` explícito. A análise não perde nada (MediaPipe já
  reamostra), é só robustez contra foto gigante travar em tablet de clínica.

**Estado final**: 147 testes frontend + 56 backend, tsc limpo, migração aplicada, deployado (frontend +
backend reiniciado), verificado ao vivo via Playwright.

**Próximos passos combinados (não feitos ainda)**: checkout/cobrança (Stripe — decisão do Rafa, separada);
SSO com licitatech-accounts (depende do checkout); limpar os 6 pacientes de teste antes do go-live real
(deixei pra depois pra não perder o "paciente modelo" das verificações). Modelo tenant recomendado:
começar profissional-solo (o que já é), evoluir pra clínica-multi-seat depois só com demanda.

---

## ✅ MODO FOCO (edição em tela cheia) (2026-07-01)

Rafa notou que o botão de setas (⤢) no visualizador tinha ícone de "expandir" mas só resetava o zoom
(`FaceViewer.tsx`, era `aria-label="Redefinir enquadramento"` chamando `resetViewport`) — por isso parecia
"não fazer nada". Pediu um modo de expandir de verdade: tela cheia, ferramentas de edição continuam,
painéis de informação minimizados pro lado, prioridade absoluta ao rosto.

- **Novo `focusMode`** (`store/ui.ts`): distinto do `presentationMode` (que esconde as ferramentas, pro
  paciente assistir). Ao ligar: (1) `document.documentElement.requestFullscreen()` — tela cheia REAL do
  navegador (mesmo padrão do `toggleTheme`, que já toca no `document`; chamado dentro do gesto do clique,
  requisito da API); (2) recolhe os dois painéis laterais pras tiras de 26px (guarda o estado anterior em
  `_prevRail`/`_prevRegions` e restaura ao sair). As ferramentas de edição ficam no centro (`.main`),
  então continuam.
- **Botão ⤢ agora expande de verdade** — no `FaceViewer` (repurposado; o reset virou um ⟳ separado, ícone
  que o editor já usava) E no editor (`.liq-zoom`, novo). Fica destacado (`.on`, verde) quando ativo.
- **Sair**: botão flutuante "✕ Sair do foco (ESC)" (embaixo/centro, pra não colidir com a barra do editor
  no topo) + tecla ESC + sincronização com `fullscreenchange` (se o usuário sai da tela cheia pelo
  navegador, o foco desliga e os painéis voltam). App.tsx.
- Verificado ao vivo (Playwright): colunas do grid `210/942/288` → `26/1388/26` (rosto de 942 pra
  **1388px**), ferramentas (Suavizar) continuam, tiras laterais aparecem, botão de sair aparece/some,
  sair restaura o layout exato. Zero erros de página. 147 testes verdes, tsc/build limpos, deployado.

**Refino (mesma sessão, a pedido do Rafa)**: no modo foco as ferramentas ainda ficavam no TOPO,
empurrando o rosto pra baixo. Agora, no foco, `.liquify` vira `flex-direction: row` e o container novo
`.editor-side` (ferramentas + chips) vira uma COLUNA LATERAL de 172px (em modo normal é `display:
contents` — não altera nada). O rodapé some no foco. Resultado medido: o palco vai de `top:100/altura:746`
para `top:0/bottom:900/altura:900` — o rosto encosta no topo E no fundo da tela. Botão "Sair do foco"
movido pro canto inferior esquerdo (na lateral, não sobre a imagem). Verificado visualmente.

---

## ✅ MODO "ANÁLISE AUTOMÁTICA" — passo 1: relatório por região (2026-07-01)

Rafa pediu uma "avaliação automática" (contraparte do editor manual): análise da face comparada a
padrões, região por região, mostrando "como está / como deveria / sugestão de procedimento". Ele
inicialmente descreveu como "comparar com rostos-modelo de beleza". **Reenquadrei (com aprovação dele):**
- ⛔ NÃO usamos "rosto-modelo de beleza" nem escore de beleza — isso reverteria a decisão anti-beauty-score
  já travada por teste (`tests/perfil.test.ts`) e teria risco clínico (dismorfia), legal/viés (LGPD, dado
  de saúde) e de produto (linguagem "variação", não "defeito").
- ✅ Referência = **faixas proporcionais por população** (sexo/etnia), que já existiam (`ethnicity-norms.ts`).
- Rafa escolheu explicitamente essa abordagem (AskUserQuestion) sobre a de "rosto de beleza".

**Feito em 2 passos; este é o PASSO 1 (só relatório — sem simulação/warp automático, que é o passo 2):**
- **`src/engine/suggest/autoanalise.ts`** (novo, função pura): `montarAnaliseAutomatica(metrics, angulos,
  enabled)` → 7 seções na ordem pedida (testa, periorbital, nariz, malar, mandíbula, mento, simetria).
  Cada uma: itens `{metrica, valorTexto, faixaTexto, status, leitura}` + `sugestoes` (as `Hypothesis[]` de
  `hypothesesFromMetrics` filtradas pela região via `PROC_BY_ID`). **Reaproveita 100% o motor existente —
  não reinventa métrica nem sugestão.** `planoSugerido` (deduplicado) + `resumoFaixas` (CONTAGEM factual
  dentro/atenção/fora, explicitamente NÃO um escore).
- **`src/components/AnaliseAutomaticaModal.tsx`** (novo): apresenta o relatório com "Como está / Faixa de
  referência / leitura" por região, hipóteses com prioridade + contraindicações + disclaimer por
  procedimento, plano sugerido e a contagem — tudo rotulado "para avaliação profissional, não é
  diagnóstico nem escore de rosto". Botão "Análise automática" ao lado de Frontal/Perfil.
- **Guardrail verificado**: teste anti-beauty-score continua verde; teste novo (`tests/autoanalise.test.ts`,
  12 testes) varre recursivamente as chaves e prova que não há campo de escore agregado. 159 testes verdes,
  tsc/build limpos, deployado. Verificado ao vivo (7 regiões na ordem, moldura correta, zero palavra de
  escore vazada, zero erro de página).

**PASSO 2 (próximo, não feito)**: simulação automática — aplicar o plano sugerido como warps no rosto
(ponto de partida que o profissional refina no editor manual), a ponte automático→manual. Precisa de
cuidado extra (auto-gerar mudança geométrica num rosto), respeitando clamps/anti-dobra/teto de dose já
existentes.

---

## 🛡️ MVP-1.0 "ÁUREA" — BLINDAGEM DE SEGURANÇA PRÉ-PRODUÇÃO (2026-07-01)

Sistema renomeado pra **Áurea** (login/rail/title). Auditoria de segurança de dados dedicada + correções.

**Correções de CÓDIGO aplicadas + testadas + deployadas (commit efc3700):**
- 🔒 **IDOR de ESCRITA fechado** (`server/src/routes/sessions.ts` POST /sessions): reusar paciente por id
  agora confere dono antes do update (404 anti-enumeração). Era um buraco real deixado na 1ª rodada de
  IDOR (que só cobriu leitura/exclusão). Teste de regressão em `isolamento.test.ts` (57 testes backend).
- 🔒 **CORS ancorado** (`^...$`) — `evil-scanner.licitatech.online` não casa mais.
- 🔒 **Rate-limit** (`express-rate-limit`, 300/min por IP em `/api`, fora do `/health`) — corta
  exfiltração/DoS sem atrapalhar uso clínico (verificado: login e uso normal seguem OK).

**OPERACIONAL de servidor aplicado nesta sessão + verificado (config, fora do repo):**
- ✅ `DEPLOY_ENV=production` no `server/.env` + PM2 restart (liga as travas de produção; a aba Segurança
  do admin agora mostra o aviso "credenciais não rotacionadas" — correto, lembra de trocar a senha).
- ✅ nginx: **HSTS + CSP + `server_tokens off`** no vhost (backup `.bak-*` guardado). A CSP libera
  `cdn.jsdelivr.net` (WASM MediaPipe) + `storage.googleapis.com` (modelo) + `wasm-unsafe-eval` + `blob:`
  (workers) + `data:`/`blob:` imgs + `'unsafe-inline'` styles (React inline). **Verificado ao vivo via
  Playwright: MediaPipe detecta normalmente, editor abre, ZERO violação de CSP, ZERO erro.**
- ✅ Permissões: `chmod 600` no `.env` e `dev.db`, `700` no `storage`.

**🔴 FALTAM 2 CRÍTICOS — SÓ O RAFA PODE FAZER, antes de paciente real:**
1. **Trocar a senha-seed do admin** (ainda é `schliesing`) — logar e trocar pela tela (grava
   `credenciaisRotacionadasEm`, apaga o aviso).
2. **Backup da chave de cifra separado do banco**: `PHOTO_ENCRYPTION_KEY` (e `JWT_SECRET`) hoje NÃO são
   copiados em backup nenhum (os scripts de backup excluem `.env` de propósito — key separation correta).
   Guardar essas chaves no cofre central cifrado (`/root/COFRE.md`), offline do backup do `.db`.
   ⚠️ Perder a chave = TODAS as fotos/nomes viram irrecuperáveis (sem key-escrow hoje).

**Deferidos (não bloqueiam MVP single-clinic):** upgrade `jspdf` 2.5.2→4.2.1 (breaking, impacto
client-side limitado a dado do próprio usuário autenticado); data minimization (`faixaEtaria` vs
`dataNascimento` redundantes; `etnia` opcional); âncora externa da cadeia de auditoria.

**Estado bom-feito confirmado pela auditoria (não mexer):** cifra AES-256-GCM foto+nome, `.env` fora do
git, backup com key-separation + guarda anti-vazamento, purge apaga arquivo real, `npm audit` backend
limpo, sem console.log de PHI, HTTPS/Certbot.

**PRÓXIMO no MVP-1.0:** (2) teste funcional de cada função no ar; (3) manual ilustrado (PDF) via Orion.

---

## 📘 MVP-1.0 "ÁUREA" — TESTE FUNCIONAL + MANUAL ILUSTRADO (2026-07-02)

**Nome oficial: Áurea** (rebrand no ar). Chaves de recuperação (`PHOTO_ENCRYPTION_KEY`/`JWT_SECRET`) no
cofre cifrado como `AUREA_*` + entregues ao Rafa pra cópia offline (escrow).

**Teste funcional completo (Playwright, ao vivo):** 15 áreas varridas — login, consentimento, upload/
paciente modelo, análise frontal (métricas), overlays, tema escuro, análise automática, minha clínica,
fichas, admin/segurança (auditoria íntegra), editor, arrastar ponto (readout de dose OK), toggles do
editor, modo foco (colunas 26/1388/26), laudo PDF. **Resultado: 100% OK, zero erro de página, nenhum
defeito funcional a consertar.**

**Manual do usuário ilustrado (PDF):** `docs/MANUAL-AUREA.md` (fonte, 10 seções, redigido lendo o código
botão por botão) → montado em PDF de 26 páginas (`docs/Manual-Aurea.pdf`, regenerável via
`docs/manual-build/`: markdown→HTML estilizado com capa Áurea + 12 screenshots reais embutidos → Chromium
`page.pdf()`). **Entregue ao Rafa pelo Orion** (regra canônica de output). Screenshots capturados ao vivo
na varredura de QA (reuso: QA + ilustração numa passada só).

**Estado do MVP-1.0:** funcional 100%, blindado (RBAC/IDOR/CORS/rate-limit/HSTS/CSP/perms), nomeado,
manual entregue. **Faltam só 2 ações do Rafa antes de paciente real:** trocar a senha-seed do admin
(decidiu manter `schliesing` por ora) + já fez a cópia offline da chave. Deferidos (não bloqueiam):
jspdf upgrade, data minimization.

---

## ✅ COBRANÇA STRIPE (LIVE) + AUTO-SIMULAÇÃO + CLÍNICO + MULTI-TENANT (2026-07-02/03)

**💳 Billing Stripe — EM PRODUÇÃO.** Backend próprio isolado (não Asaas/Twenty). REGRA DE OURO: sem
`STRIPE_SECRET_KEY` no `.env`, tudo dormente (503 + ninguém bloqueado). `server/src/stripe.ts` (lazy),
`routes/billing.ts` (status/plan/checkout/portal), `routes/stripe-webhook.ts` (público, corpo CRU, HMAC,
idempotente), `auth.ts::requireActiveSubscription` (trava só ESCRITAS clínicas; admin/dormente passam).
Front: `SignupScreen` (autocadastro), `SubscribeScreen` (portão + preço R$597/mês·7d), `store/billing.ts`,
App lê `?assinatura=ok|cancelada` + poll. **LIVE**: produto `prod_Uoa1…`, price `price_1Towr4…` (R$597 BRL),
webhook + Customer Portal, moeda TRAVADA em BRL (`adaptive_pricing:false`), trial 7d (`STRIPE_TRIAL_DAYS`).
Conta Stripe NOVAFORGE é BRASILEIRA (BR/BRL, charges+payouts ON) e COMPARTILHADA com Dr.IAgo/Escriba.
Chaves no cofre `AUREA_STRIPE_*` (test+live). E2E validado (cadastro→portão→checkout→webhook→trialing→libera).
Detalhe: [[aurea-stripe-billing-live]]. ⚠️ Rafa: ROTACIONAR a `sk_live` (foi colada no chat).

**🐛 Fix de crash + isolamento de teste**: (1) crash da janela de migração (P2022 no login por `.env` sem
a coluna) blindado — try/catch nas rotas públicas + `process.on("unhandledRejection")` (um erro isolado
nunca derruba o servidor de todas as clínicas). (2) Vitest carregava o `.env` real (com `sk_live`) → billing
ligava na suíte e quebrava 18 testes de isolamento/rbac silenciosamente. Fix em `tests/setup-env.ts`: seta
`STRIPE_*=""` (dotenv não sobrescreve; `hasBilling()` false na suíte).

**🩺 Correções clínicas (auditoria)**: disclaimers vasculares POR SÍTIO (`procedure-catalog.ts`): `ah-rino`
usava `D_VASC` que dizia "(periorbital)" — ERRADO; agora `D_VASC_NARIZ` (dorso, anastomose oftálmica, maior
risco de cegueira). `ah-temporas`→`D_VASC_TEMPORA`, `ah-nasolabial`→`D_VASC_NASOLABIAL` (não mais o genérico
`D_INJ`). + `tests/toxina.test.ts` (a agregação SQL da janela 90d não tinha teste).

**🎯 Auto-análise PASSO 2 — simulação automática** (`src/engine/suggest/autosimular.ts`, novo/puro): o botão
"Simular no editor" na `AnaliseAutomaticaModal` transforma o plano sugerido em warps iniciais AJUSTÁVEIS no
editor (não prescrição). Reusa TODO o aparato de segurança (nenhum engine modificado): posição=pontos de
injeção reais, direção=`DIRECTION_BY_REGION` (tabela clínica), magnitude=fração do teto×confiança, anti-dobra
via `safeEdit`, teto de dose via `dosePlanFromEdits` (reduz/descarta; cirúrgico pulado; toxina quase-inerte).
`store/editor.loadEdits`. 7 testes. Verificado ao vivo (24 pontos semeados: malar/mento/mandíbula).

**🔐 Multi-tenant — isolamento AUDITADO (25 rotas, security-reviewer)**. O business layer (cadastro/cobrança/
marca) já estava feito; o núcleo restante era garantir isolamento à prova de falha. 1 gap real achado+corrigido:
`POST /consent` aceitava `pacienteId` sem checar dono → prof forjava consent de paciente alheio; fix + 3 testes
(`consent.ts`, `isolamento.test.ts`). Todo o resto (sessions/pacientes/toxina/perfil/billing/admin) já isolava
certo. **166 front + 82 back verdes**, tsc/build limpos, tudo deployado.

**PENDÊNCIAS desta rodada:**
- ⚠️ **Rafa (segurança, antes de paciente real):** ROTACIONAR a `sk_live` exposta no chat; trocar a senha-seed
  do admin (ainda `schliesing`); rodar `rotate-jwt.mjs`.
- ~~**FINDING 2 (BAIXO):** numeração de paciente global vazava o volume da plataforma.~~ ✅ **RESOLVIDO**:
  numeração POR TENANT (`sequence.ts` scopa por profissionalId; `@@unique([profissionalId, numero])`; migração
  aplicada, 6 legados preservados). Cada clínica começa na ficha #1. +1 teste em isolamento.test.ts.
- **Multi-seat** (vários usuários por clínica sob 1 assinatura): deferido por decisão prévia — só com demanda.
- **NÃO limpar** os 6 pacientes de teste: Rafa vai usá-los nas DEMOS pra compradores.
