# Modelos ideais de rosto + dois modos — resumo de diff e notas de migração

**Branch:** `melhorias-2026-07` · **base:** `main` (`d8c939d`) · **entrega 2 (modelos ideais)**
Todos os módulos são **aditivos**: campo novo, módulo novo ou flag opcional. `main` intocada; sem
deploy. Suíte após a entrega: **239 testes verdes / 25 arquivos / typecheck limpo**.

> Princípio mantido de ponta a ponta: *resultados aperfeiçoados sem quebrar o sistema que funciona
> hoje.* Nenhum comportamento existente foi substituído; o guardrail **anti-beauty-score**
> (reportar por métrica, nunca um escore único) é preservado nos dois modos.

---

## 1. O que entrou (6 frentes)

| # | Frente | Arquivo novo | Testes | Natureza |
|---|---|---|---|---|
| 1 | Classificador de formato de rosto | `src/engine/geometry/face-shape.ts` | 9 | leitura pura |
| 2 | Banco de distribuições harmônicas | `src/data/harmonic-norms.ts` | 8 | dados, estende ethnicity-norms |
| 3 | Modo 1 — vetor de alinhamento | `src/engine/suggest/alignment.ts` | 6 | função pura |
| 4 | Modo 2 — vetor de realce | `src/engine/suggest/enhancement.ts` | 7 | função pura |
| 5 | Simetria da suavização | `src/engine/warp/mirror-smooth.ts` + patch `LiquifyEditor.tsx` | 8 | módulo puro + integração |
| 6 | Wizard de dois modos (spec) | `docs/wizard-dois-modos.md` | — | especificação |

**Total desta entrega:** +697 linhas em 7 arquivos (6 código + 1 doc), 38 testes novos.

---

## 2. Detalhe por frente

### 1. Classificador de formato de rosto — `face-shape.ts`
- `classifyFaceShape(lms, w, h)` → `{ dominante, scores, razoes, pureza }`.
- 4 razões antropométricas com **três larguras distintas** (têmpora 234/454, bizigomático 116/345,
  bigonial 172/397) + ângulo gonial; saída por **escores de pertencimento softmax**, nunca rótulo
  duro. Arquétipos calibrados em espaço de pixel real (1000×1333): **87 % de acerto sob ruído 2 %**.
- **Migração:** nenhuma. Módulo isolado; ninguém é obrigado a consumi-lo.

### 2. Banco de distribuições harmônicas — `harmonic-norms.ts`
- Estende `ethnicity-norms.ts` (não toca nele) com 7 métricas **frontais** (intercantal, olho,
  nariz, boca largura/altura, mento, mandíbula), cada uma com `{media,min,max,sigma}`.
- Composição por perfil: **BASE → formato → sexo → etnia** (etnia sempre **alarga**, nunca estreita).
- **Nenhum rosto é armazenado** — só estatística de forma. Valores marcados *calibração provisória*.
- **Migração:** nenhuma. `faixaHarmonica/perfilHarmonico/zScoreHarmonico` são adições.

### 3. Modo 1 — alinhamento — `alignment.ts`
- `planoHarmonizacao(medidas, sexo, etnia, formato)` → correções **por métrica/região**.
- Alvo = **borda mais próxima** da faixa do perfil ⇒ move o mínimo, **preserva identidade**. Métrica
  já dentro da faixa não é tocada. Sem escore global (testado).
- **Migração:** nenhuma; não prescreve dose (isso segue em `clamps.ts`/`DOSE_CAP`).

### 4. Modo 2 — realce — `enhancement.ts`
- `planoRealce(medidas, sexo, etnia, formato, intensidade)` → correções além da faixa, na direção de
  realce, **intensidade contínua 0–1**, saturando em **teto de plausibilidade** (múltiplos de sigma).
- **Continuidade garantida e testada:** `intensidade = 0` ⇒ alvo idêntico ao Modo 1. Métrica sem
  direção de realce comporta-se como Modo 1. Monotônico na intensidade.
- **Migração:** nenhuma; ressalva de viés do vetor de atratividade registrada no próprio código.

### 5. Simetria da suavização — `mirror-smooth.ts` + `LiquifyEditor.tsx`
- Preenche a lacuna documentada no editor (*"Suavização nunca passa por aqui (não é espelhada)"*).
- `mirrorSmoothStroke` reflete o traço sobre o eixo médio (**isometria, involução**, preserva
  raio/intensidade normalizados = mesma proporção estrutural); `shouldMirrorSmoothing(modo, forcar)`
  decide por modo (Modo 1 espelha; Modo 2 opt-in).
- **Integração no editor (10 linhas):** no `onUp`, com a trava `mirror` ligada e traço fora do eixo
  (guarda ≥ 6 px), commita também o traço espelhado. **Sem a trava ligada, comportamento idêntico ao
  de hoje.**
- **Migração:** o único ponto que toca UI existente. É guardado pela trava `mirror` já existente;
  o default (trava desligada) reproduz o comportamento atual.

### 6. Wizard de dois modos — `docs/wizard-dois-modos.md`
- Especificação: estado da arte de cada modo, fluxo de 5 telas, **estado novo no store** (`modo`
  default `"harmonizacao"`, `realceIntensidade` default `0`), componentes UI novos, critérios de
  aceite. **Sem abrir o wizard, o sistema se comporta como antes.**

---

## 3. Estado a introduzir na F-wizard (quando for implementar a UI)

```ts
// store/session.ts (aditivo, defaults reproduzem o comportamento atual)
modo: ModoOperacao = "harmonizacao";   // engine/suggest/alignment exporta o tipo
realceIntensidade: number = 0;         // 0 % ⇒ Modo 2 == Modo 1
mirrorSuavizacao?: boolean;            // undefined ⇒ shouldMirrorSmoothing(modo) decide
```

Ligações já prontas: `planoHarmonizacao` / `planoRealce` / `shouldMirrorSmoothing`.

---

## 4. Como validar localmente

```bash
git checkout melhorias-2026-07
npm ci
npm run test       # 239 verdes / 25 arquivos
npm run typecheck  # limpo
```

## 5. Limites honestos (o que ainda precisa de dado real)

1. **Calibração dos arquétipos e faixas** (face-shape + harmonic-norms) é *provisória*: derivada de
   geometrias canônicas e proporções neoclássicas, validada sinteticamente. A forma final exige
   **coorte real rotulada** (idealmente incluindo a população miscigenada brasileira).
2. **Direção de realce do Modo 2** herda o viés dos dados que a definirem — por isso é opt-in,
   graduável e saturada. Requer curadoria clínica ao ligar em produção.
3. **Wizard** entregue como especificação; a implementação da UI (`ModeWizard.tsx` etc.) é a próxima
   fase.
