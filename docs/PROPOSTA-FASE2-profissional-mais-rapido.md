# Proposta — Fase 2 da auditoria: "profissional mais rápido"

Data: 11/07/2026 · Autor: Claude Opus 4.8 (sessão autônoma) · **Status: aguardando aprovação do Rafa**

> Escrita enquanto o Rafa reinicia o Mac. A Fase 1 (segurança + confiança das medidas) já está no
> ar. Esta é a proposta de UX da Fase 2 para **aprovar antes de codar as telas** — o Rafa é exigente
> com UX, então nada de tela grande vai a produção sem o olho dele. A **fundação testável** (motor de
> achados prioritários) já foi implementada nesta sessão porque não tem risco visual.

## Objetivo da Fase 2 (auditoria)

Transformar a "bancada densa" (tudo na tela de uma vez) num **fluxo guiado** com um **modo essencial**
padrão, para o profissional fazer uma consulta completa sem navegar por controles técnicos.

## Princípio: reusar, não reinventar

O Áurea JÁ tem o motor que precisamos:
- `montarAnaliseAutomatica(metrics, angulos, enabled)` → relatório região por região (status
  dentro/atenção/fora + leitura + hipóteses de procedimento + `resumoFaixas`).
- Guardrail canônico: **nunca** um escore/nota de "beleza". Tudo por métrica e por região.
- A **confiança das medidas** (Fase 1): `scale.confiancaMm`/`avisoMm` (pose) e `assessConsistency`
  (entre capturas repetidas).

O modo essencial é uma **camada de apresentação** sobre isso — não um motor novo.

## 1. Modo Essencial (tela padrão pós-análise)

Em vez de abrir direto na bancada técnica, após a análise mostra os **3–5 achados prioritários**
(só os "fora" e "atenção" — nunca lista o que está na faixa como se fosse problema), cada um com a
leitura factual e a **próxima ação**. Botão para "Ver análise completa" (= modo avançado atual).

```
┌───────────────────────────────────────────────────────────────┐
│  Paciente 001 · análise frontal          [ Modo avançado  ⚙ ]  │
├───────────────────────────────────────────────────────────────┤
│                          │  2 fora da faixa · 1 atenção · 4 na faixa
│      [ foto do rosto ]   │  Consistência entre capturas: BOA
│     marcadores nas 3     │
│      regiões-achado      │  ┌─────────────────────────────────────┐
│                          │  │ ① Mento — abaixo da faixa            │
│                          │  │    médio/inferior 0.82 · faixa 0.90–1.11
│                          │  │    → Avaliar na consulta; simular     │
│                          │  ├─────────────────────────────────────┤
│                          │  │ ② Base do nariz — acima da faixa      │
│                          │  │    alar/intercantal 1.18 · ref ≈1.00  │
│                          │  │    → Avaliar; variação pode ser normal│
│                          │  ├─────────────────────────────────────┤
│                          │  │ ③ Assimetria — atenção                │
│                          │  │    2.4% · faixa ≤3% · confiança BAIXA │
│                          │  │    → Repetir captura antes de decidir │
│                          │  └─────────────────────────────────────┘
│  [ Simular harmonização ]      [ Análise completa ]     [ Laudo ]  │
└───────────────────────────────────────────────────────────────┘
```

Regras (sem beauty-score): a ordenação é **factual** — "fora" antes de "atenção", e dentro de cada
grupo preserva a ordem anatômica (testa→…→simetria). Não há soma nem nota. Quando a captura tem
consistência baixa (Fase 1), o achado ganha a ação "repetir captura" em vez de "avaliar".

## 2. Modo Avançado (o que existe hoje)

A bancada atual (FaceViewer + RegionsPanel + editor + Análise automática completa) vira o **modo
avançado**, acessível por um toggle. Zero regressão: quem quer o detalhe técnico tem tudo.

- Persistir a preferência (essencial vs avançado) por profissional (localStorage), default essencial.

## 3. Fluxo progressivo (trilho)

Evoluir o `FlowRail` num trilho de etapas com a atual destacada:

```
Captura ─● Qualidade ─● Medidas ─○ Plano ─○ Simulação ─○ Laudo
```

Não força linearidade rígida (o profissional pula), mas dá orientação de "onde estou / o que falta".

## 4. Checklist clínico (antes de emitir laudo)

Um passo curto antes do laudo: anamnese mínima, alergias, gestação/amamentação, uso de
anticoagulantes, procedimentos prévios, **triagem TDC** e confirmação de consentimento. Guardado na
sessão (JSON em `Sessao.qaFrontal`-like campo novo) e impresso no laudo. Bloqueia emitir laudo sem
os itens críticos respondidos.

## 5. Laudo versionado (rastreabilidade)

O `Sessao` já guarda `modelVersion`, `consentVersion`, `dpiaVersion`, `metrics`, `edicoes`. Faltam e
serão adicionados ao laudo/save: **faixas usadas** (por sexo/etnia), **incerteza/confiança** das
medidas (Fase 1), **dispositivo/captura** (resolução, pose) e **edições manuais** aplicadas. Uma
seção "Parâmetros e rastreabilidade" no PDF. Baixo risco visual, alto valor clínico/jurídico.

## 6. Histórico longitudinal

Comparar sessões do mesmo paciente na mesma pose: timeline, doses acumuladas (a janela de toxina de
90 dias já existe), sobreposição. Reusa o `HistoryModal` + `listSessoes`.

## Plano de implementação incremental (ordem sugerida)

| # | Incremento | Risco de reprovação | Depende do Rafa? |
|---|---|---|---|
| 2.0 | **Motor de achados prioritários** (puro, testável) | nenhum | ✅ já feito nesta sessão |
| 2.1 | Modo Essencial (tela) + toggle essencial/avançado | **alto (UX)** | **sim — aprovar o mockup** |
| 2.2 | Laudo versionado (rastreabilidade + incerteza) | baixo | não (revisar o PDF) |
| 2.3 | Checklist clínico antes do laudo | médio | validar os campos |
| 2.4 | Fluxo progressivo (trilho de etapas) | alto (navegação) | **sim** |
| 2.5 | Histórico longitudinal | médio | validar |

## Decisões que preciso de você (Rafa)

1. **Aprova o mockup do Modo Essencial** acima? (layout, "próxima ação" por achado, quantos achados)
2. Modo essencial é o **padrão** (abre nele) e o avançado fica no toggle — concorda?
3. Ordem: faço o **laudo versionado (2.2)** já (é seguro, não te trava), enquanto você decide a UX
   do essencial/fluxo? É o caminho de menor risco.

Enquanto você não responde, avanço só no que é seguro (motor 2.0 feito; posso fazer o 2.2 laudo
versionado). As telas (2.1, 2.4) esperam seu ok.
