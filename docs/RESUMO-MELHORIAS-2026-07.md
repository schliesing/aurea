# Resumo de melhorias — aurea

**Branch:** `melhorias-2026-07` (a partir de `main` @ `d8c939d`) · **`main` intocada, sem deploy**
**Status:** 201 testes verdes (era 166) · `tsc --noEmit` limpo · 9 commits de código/estudo + commits de docs
(contagem exata: `git rev-list --count main..melhorias-2026-07`)

Todas as mudanças são **aditivas**: novos campos opcionais, novos módulos ou parâmetros
opcionais. Nenhuma assinatura pública mudou de forma incompatível; nenhum comportamento
default foi alterado. Onde havia risco de mexer num campo existente (`SimetriaResult.nota`),
o campo foi **restaurado byte-a-byte** e o comportamento novo foi para um campo separado.

---

## 1. Simetria — captura de assimetria vertical (canting)
**Commits:** `52730f6`, `d12252b` · **Arquivos:** `simetria.ts`, `types.ts`, `tests/simetria-vertical.test.ts`

- **Problema:** a métrica media só o resíduo **horizontal** (perpendicular ao eixo médio). Um par
  com um lado mais **alto** que o outro (olho/comissura/sobrancelha) pontuava **0%** — ponto cego real.
- **Correção aditiva:** novos campos `cantingPct`, `combinedPct`, `statusCombinado` em `SimetriaResult`
  e `cantingPct` em `ParSimetria`. Reaproveita a projeção no eixo médio (o `combinedPct` é o resíduo 2D).
- **Compatibilidade:** `globalPct`, `status` e `nota` **inalterados** (mesmas fórmulas/textos, derivados
  do resíduo horizontal). O aviso de canting fica no campo **novo** `notaCombinada` (só preenchido
  quando o componente vertical eleva a leitura).
- **Migração (opcional):** para exibir a assimetria 2D completa, o consumidor passa a ler
  `combinedPct`/`statusCombinado`/`notaCombinada`. Sem migrar, tudo segue como antes.

## 2. Confiança das medidas em mm por pose + referência por etnia
**Commit:** `2b68268` · **Arquivos:** `scale.ts`, `metrics.ts`, `types.ts`, `tests/scale-pose.test.ts`

- `computeScale`/`computeMetrics` ganharam parâmetro **opcional** `pose?` e `etnia`. Sem `pose`,
  comportamento **idêntico**.
- Novos campos opcionais em `ScaleInfo`: `confiancaMm` (0..1 = fração da medida preservada dada a
  pose, via `cos` do ângulo out-of-plane) e `avisoMm` (texto quando a rotação degrada a precisão).
  **Não bloqueia** — o gate de 45° do detector continua sendo a única barreira dura.
- `ETNIA_FACTOR` ajusta a referência intercantal de forma conservadora (≤3%) e documentada;
  `latino`/`nao_informado` ficam neutros (sem base para ajuste direcional).
- **Migração:** para ativar, passe `pose` a `computeMetrics(lms, w, h, sexo, etnia, pose)` — a pose
  já é estimada por `estimatePose`.

## 3. Convenção de Euler da pose — verificada e travada
**Commit:** `e9f6875` · **Arquivo:** `tests/pose-euler.test.ts` (sem alterar `pose.ts`)

- Verifiquei numericamente (`Rz·Ry·Rx`) que a leitura column-major de `eulerFromMatrix` recupera
  yaw/pitch/roll com valor e **sinal** corretos. **Não havia bug.** Adicionei o teste de regressão
  que faltava (matrizes de rotação conhecidas + sinal do yaw + gate de confiabilidade).

## 4. Profundidade → curvatura → predição de sulcos  *(melhoria estética central)*
**Commit:** `e590b38` · **Arquivos:** `sulco-detect.ts` (novo), `engine.ts`, `tests/sulco-detect.test.ts`

- **Problema:** `hypothesesFromMetrics` só reagia a **proporções**. Os procedimentos de sulco
  `ah-nasolabial` e `ah-tear` têm `metricas: []` no catálogo → **nunca** podiam ser sugeridos pela
  análise automática, embora sejam feições de **relevo**, não de proporção.
- **Novo módulo `sulco-detect.ts`:** lê a curvatura do height-field 3D (mesma usada pelo overlay),
  mede a **concavidade** nos sítios anatômicos dos sulcos (nasolabial, tear-trough, mentolabial) e
  devolve severidade 0..1 relativa ao próprio relevo da face (escala-invariante).
- **Acoplamento aditivo:** `hypothesesFromMetrics(..., sulcos?)` ganhou um parâmetro **opcional**.
  Sem ele, a saída é **bit-a-bit idêntica** (testado com `JSON.stringify`). Com ele, destrava
  `ah-nasolabial`/`ah-tear` quando o relevo os justifica, e reforça `ah-mento` no sulco mentolabial.
- **Migração:** `const sev = sulcoProcedureSeverities(detectSulcos(landmarks));` →
  `hypothesesFromMetrics(metrics, angulos, enabled, sev)`.

## 5. Qualidade da avaliação de profundidade (cobertura + fusão de perfil)
**Commit:** `d57878e` · **Arquivos:** `depth-quality.ts` (novo), `tests/depth-quality.test.ts`

- `depthCoverageAt/Mean/Grid`: quantificam a **confiança** do IDW por ponto/região — onde há poucos
  landmarks (testa alta, têmporas, pescoço) o z é extrapolado e pouco confiável. Serve para ponderar
  a curvatura e não sugerir sulco em zona de baixa cobertura.
- `fuseExternalZ`: **fusão opt-in** do z do insightface (`landmark_3d_68`, melhor em perfil) com o do
  MediaPipe, ponderada por confiança. **Não muta a entrada**; identidade quando `conf=0`.
- **Migração:** para o perfil, obtenha os 68 pontos 3D do serviço `server-3ddfa`, mapeie para UV e
  chame `fuseExternalZ(lms, externos, conf)` antes de montar o height-field.

## 6. Estudo de repetibilidade / incerteza  *(entregável de análise)*
**Commits:** `a4c32b6`, `445faa2` · **Arquivo:** `tests/repeatability.study.test.ts`

- Harness sobre o **motor real** + **fixture real** (478 landmarks), N=60 réplicas, rotação ±5° +
  ruído de digitalização. Emite CSV de variância por stdout (sem `node:fs`, typecheck limpo).
- **Achados:** proporções robustas (CV 4–9%); assimetria absoluta e desvio do mento em mm frágeis
  (CV 38% e 76%) — são grandezas pequenas perto de zero. A simetria **combinada** (nova) é mais
  estável (26%) que a horizontal isolada (38%).
- **Entregáveis:** `relatorio-repetibilidade.pdf`, `repetibilidade_fig.png`, `variancia-metricas.csv`.

## 7. Preview estético mais realista (opt-in)
**Commit:** `13bf2a5` · **Arquivos:** `field-realism.ts` (novo, `field.ts` intocado), `tests/field-realism.test.ts`

- `anisotropicFalloff`: falloff elíptico para feições **alongadas** (mandíbula, dorso, nasolabial).
  Com `aspect=1` é **idêntico** ao falloff circular de `field.ts` (testado a 12 casas).
- `depthShadeFactor`: multiplicador de brilho derivado do gradiente de profundidade → o preview
  ganha volume percebido. Com `amount=0` retorna **exatamente 1**. Não desloca malha nem entra na dose.
- **Migração:** o editor liga a anisotropia/shading por flag; desligado, o resultado é o de hoje.

---

## Como revisar e integrar

```bash
cd /root/aurea
git checkout melhorias-2026-07
npm run test        # 201 verdes
npm run typecheck   # limpo
git diff --stat main..melhorias-2026-07
```

Nada foi merjado em `main` nem feito deploy. As melhorias 1–3 já estão ativas no motor (campos
novos preenchidos automaticamente); as melhorias 4, 5 e 7 são **opt-in** e só passam a agir quando
o app as liga (parâmetro/flag) — decisão sua, feature a feature.

## O que ficou como estudo (não vira código sem seus dados)
- **Validação das faixas de referência para a população brasileira** (miscigenada): precisa de um
  conjunto de fotos reais rotuladas — direção certa, mas sem dado não se ajusta a faixa com segurança.
- **Verificação anatômica cruzada dos índices FaceMesh** contra múltiplas faces reais.
- **Calibração da curva dose↔deslocamento** contra literatura de resultado real por ml.
