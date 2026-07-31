# Wizard de dois modos — Harmonização (Modo 1) × Realce (Modo 2)

**Especificação funcional e de estado da arte · scanner-clínico · 2026-07**
Público: profissional de saúde que opera o sistema. Objetivo: uma escolha crítica e informada de
qual padrão de trabalho usar em cada paciente, com o estado da arte de cada um à vista.

---

## 1. Por que dois modos

O sistema sempre trabalhou com um único regime implícito: **trazer o rosto para dentro de faixas
de referência** (harmonização). O profissional pediu um segundo regime, opcional e escolhido por
ele, em que — a pedido do paciente — se possa ir **além do padrão** (realce), com controle de
intensidade. Os dois compartilham a mesma máquina de medição, o mesmo catálogo de procedimentos e
os mesmos tetos de dose; **o que muda é apenas o ALVO** de cada métrica.

| | **Modo 1 — Harmonização** | **Modo 2 — Realce** |
|---|---|---|
| Alvo | borda mais próxima da faixa harmônica do perfil | além da faixa, até um teto de plausibilidade |
| Identidade | preservada (move o mínimo) | deliberadamente alterada, sob pedido |
| Intensidade | fixa (só corrige o que está fora) | contínua 0–100 %, por decisão do profissional |
| Simetria da suavização | espelhada por padrão | opcional (permite assimetria) |
| Quando usar | maioria dos casos clínicos | pedido explícito de acentuação estética |
| Salvaguarda comum | correções **por métrica/região**, nunca escore único de beleza | idem + saturação no teto |

---

## 2. Estado da arte de cada modo (texto do wizard)

### Modo 1 — Harmonização
Ancorado na **antropometria de tecido mole** (Farkas e cols.): faixas de referência populacionais,
estratificadas por sexo, etnia (opcional/educativa) e **formato de rosto**. Não persegue um "rosto
perfeito" — persegue **regularidade dentro da faixa do próprio perfil do paciente**, o que a
literatura de atratividade associa a *averageness* (Langlois & Roggman, 1990: rostos mais próximos
da média da população são julgados mais atraentes). É o regime clinicamente defensável e o padrão
recomendado. Evita explicitamente o **erro da máscara de Marquardt** (Holland, 2008): um ideal único
eurocêntrico não descreve beleza fora da população que o gerou.

### Modo 2 — Realce
Ancorado no conceito de **vetor de atratividade morfométrico** — mover a forma na direção associada
a maior atratividade percebida (olhos/boca mais definidos, mento mais projetado, dentro do
plausível). É o estado da arte *data-driven*, mas carrega uma ressalva honesta, exibida ao
profissional: **essa direção herda o viés dos dados que a definem** e não é um destino clínico
neutro. Por isso o Modo 2 é opt-in, tem intensidade graduável, satura num teto de plausibilidade
para não gerar resultado não-natural ("uncanny"), e continua reportando **por métrica** — nunca uma
nota de beleza.

> Ambos os modos preservam o guardrail **anti-beauty-score**: o sistema nunca reduz o rosto a um
> número. A diferença entre os modos é o alvo de cada métrica, não a forma de reportar.

---

## 3. Fluxo de telas

```
[1] Abertura ── o que o wizard decide, e que é reversível a qualquer momento
      │
[2] Estado da arte lado a lado ── cartões Modo 1 / Modo 2 (texto do §2), com as referências
      │
[3] Escolha do modo ── seleção única; Modo 1 pré-selecionado (recomendado)
      │
      ├── Modo 1 ─────────────► [4a] Confirmação: alvo na faixa, simetria da suavização LIGADA
      │
      └── Modo 2 ─────────────► [4b] Slider de intensidade (0–100 %) com preview ao vivo do teto,
                                      + escolha de simetria da suavização (ligada/opcional)
      │
[5] Resumo do plano ── correções POR MÉTRICA/REGIÃO + preview antes→depois; confirma → editor
```

- **Reversível:** trocar de modo não apaga medições nem edições geométricas já feitas; recomputa só
  os alvos. O profissional pode alternar Modo 1 ↔ Modo 2 para comparar.
- **Preview servindo os dois públicos:** o antes→depois é a mesma tela para paciente (comunicação)
  e profissional (planejamento); no Modo 2 o slider move o "depois" em tempo real.

---

## 4. Estado a introduzir (aditivo, não quebra nada)

Um único campo novo no store de sessão, com default que reproduz o comportamento atual:

```ts
// store/session.ts (aditivo)
export type ModoOperacao = "harmonizacao" | "realce"; // já exportado por engine/suggest/alignment
interface SessionState {
  // ... campos existentes intocados ...
  modo: ModoOperacao;          // default "harmonizacao" → comportamento idêntico ao de hoje
  realceIntensidade: number;   // default 0 → Modo 2 a 0 % == Modo 1 (continuidade garantida)
  mirrorSuavizacao?: boolean;  // override opcional; undefined → decidido por shouldMirrorSmoothing(modo)
}
```

- **Default seguro:** `modo="harmonizacao"`, `realceIntensidade=0`. Sem abrir o wizard, o sistema
  se comporta exatamente como antes desta entrega.
- **Ligação com os módulos já entregues:**
  - `planoHarmonizacao(...)` (Modo 1) e `planoRealce(..., realceIntensidade)` (Modo 2) — em
    `engine/suggest/`.
  - `shouldMirrorSmoothing(modo, mirrorSuavizacao)` — em `engine/warp/mirror-smooth.ts`. **Estado
    atual:** o espelhamento da suavização já está integrado no `LiquifyEditor`, mas hoje é gated pela
    trava de simetria `mirror` existente (o campo `modo` ainda não existe no store). **Na F-wizard:**
    ao introduzir `modo`/`mirrorSuavizacao` no store, troca-se a condição do editor de
    `if (mirror && ...)` para `if (shouldMirrorSmoothing(modo, mirrorSuavizacao) && ...)`, ligando o
    espelhamento à decisão de modo. `shouldMirrorSmoothing` já está pronto e testado para esse plugue.
- **Nada é removido:** a trava de simetria `mirror` das edições geométricas permanece; o wizard só
  passa a informar também a suavização.

---

## 5. Componentes de UI (a implementar na F-wizard)

| Componente | Responsabilidade | Reusa |
|---|---|---|
| `ModeWizard.tsx` | orquestra as telas [1]–[5]; grava `modo`/`realceIntensidade` no store | store/session |
| `ModeCard.tsx` | cartão de estado da arte (Modo 1/2) com referências | texto do §2 |
| `IntensitySlider.tsx` | slider 0–100 % do Modo 2, com leitura do teto por métrica | `planoRealce` |
| `BeforeAfterPreview.tsx` | antes→depois; no Modo 2, atualiza com a intensidade | preview existente |

Todos são **novos**; nenhum substitui componente atual. O botão de abrir o wizard entra ao lado do
editor, sem alterar o fluxo de quem não o usa.

---

## 6. Critérios de aceite

1. Abrir o app sem tocar no wizard ⇒ comportamento **bit-a-bit** igual ao de hoje (default
   harmonização, intensidade 0).
2. Modo 2 a 0 % de intensidade ⇒ plano idêntico ao Modo 1 (já garantido e testado em
   `enhancement.test.ts`).
3. Trocar de modo recomputa alvos sem perder medições/edições.
4. Após o plugue da F-wizard, a simetria da suavização segue `shouldMirrorSmoothing` (ligada no
   Modo 1; opcional no Modo 2). Até lá, segue a trava `mirror` existente (default desligada ⇒
   comportamento atual).
5. Nenhuma tela exibe escore único de beleza — só leitura por métrica/região.

---

## 7. Referências exibidas ao profissional

- **Farkas LG.** *Anthropometry of the Head and Face.* (base das faixas de tecido mole.)
- **Langlois JH, Roggman LA.** *Attractive faces are only average.* Psychological Science.
  1990;1(2):115–121. doi:10.1111/j.1467-9280.1990.tb00079.x.
- **Holland EP.** *Marquardt's Phi Mask: Pitfalls of Relying on Fashion Models and the Golden Ratio
  to Describe a Beautiful Face.* Aesthetic Plastic Surgery. 2008;32(2):200–208.
  doi:10.1007/s00266-007-9080-z (PMID 18175168).

*As faixas numéricas dos módulos de perfil são calibração provisória e requerem coorte real para
validação final; a estrutura e as interfaces são definitivas.*
