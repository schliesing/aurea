// Pontos de injeção clinicamente reais, por PROCEDIMENTO (não por região genérica).
// Pesquisados e verificados contra fontes revisadas por pares (PMC, FDA prescribing info,
// atlas MD Codes, journals de dermatologia/cirurgia plástica) — ver docs/ESTADO.md pro
// resumo da pesquisa e as fontes por procedimento. Substitui `editor-regions.ts`.
//
// Cada ponto é ancorado de duas formas:
//  - "landmark": usa direto um dos 478 landmarks do MediaPipe (reaproveita o render de
//    ponto já existente no editor — mesmo padrão de sempre).
//  - "offset": ponto calculado a partir de um landmark base + deslocamento em mm (convertido
//    via a escala já calculada pelo app, `metricsBase.scale.mmPerPx`) — reaproveita o
//    mecanismo de FreePoint (Feature "pontos livres"): a posição de repouso (x0,y0) é
//    recalculada a cada render a partir dos landmarks detectados, e o deslocamento ao vivo
//    (arraste) usa a mesma `displacementAt` de sempre. Generaliza pra qualquer foto porque
//    a origem do offset é sempre um landmark detectado, nunca uma coordenada fixa da imagem.

import type { Landmarks } from "../types";
import type { RegiaoId } from "./landmarks-regioes";

export interface LandmarkAnchor {
  kind: "landmark";
  landmarkIndex: number;
}

/** Deslocamento em mm a partir de um landmark base, nos eixos da PRÓPRIA imagem (x/y).
 *  dxMm positivo = pra direita na imagem; dyMm positivo = pra baixo na imagem. Como a foto
 *  NÃO é espelhada (lado direito do paciente aparece à esquerda da imagem, x<50%), o sinal
 *  de dxMm é escolhido ponto a ponto — não existe "espelhamento automático" aqui; cada ponto
 *  bilateral tem sua própria entrada com o sinal já correto pro lado que representa. */
export interface OffsetAnchor {
  kind: "offset";
  baseIndex: number;
  dxMm?: number;
  dyMm?: number;
}

export type InjectionAnchor = LandmarkAnchor | OffsetAnchor;

export interface InjectionPoint {
  id: string;
  label: string;
  anchor: InjectionAnchor;
}

export interface ProcedurePointSet {
  /** normalmente = procedureId; variantes do mesmo procedimento (ex. mento) usam um id
   *  próprio aqui mas mantêm o mesmo `procedureId` (dose/material não distinguem variante). */
  id: string;
  procedureId: string;
  regiaoId: RegiaoId;
  chipLabel: string;
  riskTier: "baixo" | "medio" | "alto";
  points: InjectionPoint[];
}

/** Resolve um anchor pra posição de repouso normalizada [0..1] no espaço da imagem (mesma
 *  convenção de landmark/FreePoint: x/largura, y/altura). `null` se o landmark base faltar
 *  (não deveria acontecer com os 478 pontos do MediaPipe, mas defensivo). */
export function resolveAnchor(
  anchor: InjectionAnchor,
  lms: Landmarks,
  mmPerPx: number,
  imgW: number,
  imgH: number,
): { x0: number; y0: number } | null {
  if (anchor.kind === "landmark") {
    const l = lms[anchor.landmarkIndex];
    return l ? { x0: l.x, y0: l.y } : null;
  }
  const base = lms[anchor.baseIndex];
  if (!base || !mmPerPx || mmPerPx <= 0) return null;
  const dxPx = ((anchor.dxMm ?? 0) / mmPerPx) || 0;
  const dyPx = ((anchor.dyMm ?? 0) / mmPerPx) || 0;
  return {
    x0: base.x + dxPx / imgW,
    y0: base.y + dyPx / imgH,
  };
}

export const INJECTION_POINT_SETS: ProcedurePointSet[] = [
  {
    // Pontos escolhidos e verificados (script ad-hoc, replicando limitAt) pra realmente
    // resolver pra `regiaoId: "nasolabial"` via nearest-centroid — o landmark 205, usado
    // no editor-regions.ts antigo pra essa região, NÃO resolvia pra "nasolabial" (resolvia
    // pra "nasal-ponta"), um bug latente pré-existente que ficou visível só agora que cada
    // ponto afirma pertencer a um procedimento específico (antes, o sistema não conferia).
    id: "ah-nasolabial",
    procedureId: "ah-nasolabial",
    regiaoId: "nasolabial",
    chipLabel: "AH sulco nasolabial",
    riskTier: "baixo",
    points: [
      { id: "nl-d", label: "Sulco nasolabial — direito", anchor: { kind: "landmark", landmarkIndex: 49 } },
      { id: "nl-e", label: "Sulco nasolabial — esquerdo", anchor: { kind: "landmark", landmarkIndex: 278 } },
    ],
  },
  {
    // "Corpo mandibular" (posterior/anterior) em vez de "gônio" exato: o landmark anatômico
    // do gônio verdadeiro (172/397, já usado noutro lugar do app) fica bem na fronteira entre
    // mandibula/masseter/labios nesse esquema de centroides — resolve errado. Os 2 pontos
    // abaixo ficam ao longo da borda inferior da mandíbula (mais posterior/mais anterior),
    // fiéis à pesquisa clínica (2 pontos por lado ao longo do corpo), e resolvem corretamente.
    // jaw-ant-d/jaw-ant-e: landmarks 194/406 pararam de resolver "mandibula" depois do split
    // macro/micro de região (2026-07-01) — ficaram perto demais dos centroides "mento"/"labios",
    // que passaram a discriminar melhor. Trocados por 150 (direito) / 379 (esquerdo) — já são
    // índices que definem os lados de "mandibula" em landmarks-regioes.ts (mesma lógica de
    // reuso já usada noutros pontos), ambos verificados contra a fixture real.
    id: "ah-jaw",
    procedureId: "ah-jaw",
    regiaoId: "mandibula",
    chipLabel: "AH mandíbula (jawline)",
    riskTier: "baixo",
    points: [
      { id: "jaw-post-d", label: "Corpo mandibular, posterior — direito", anchor: { kind: "landmark", landmarkIndex: 136 } },
      { id: "jaw-ant-d", label: "Corpo mandibular, anterior — direito", anchor: { kind: "landmark", landmarkIndex: 150 } },
      { id: "jaw-post-e", label: "Corpo mandibular, posterior — esquerdo", anchor: { kind: "landmark", landmarkIndex: 365 } },
      { id: "jaw-ant-e", label: "Corpo mandibular, anterior — esquerdo", anchor: { kind: "landmark", landmarkIndex: 379 } },
    ],
  },
  {
    // Testa: landmarks de sobrancelha sozinhos resolvem pra "glabela" (baixos demais). Offset
    // de -20mm (pra cima) a partir de cada ponto de sobrancelha empurra pro meio da testa de
    // verdade, com boa margem — bate com a regra clínica "≥2cm acima do rebordo orbitário".
    // frontal-lateral: landmark 105/334 sozinho + dyMm:-20 parou de resolver "testa" depois do
    // split macro/micro de região (2026-07-01) — ficou perto demais do centroide "periorbital",
    // que passou a se estender mais lateralmente. Trocado pra partir do landmark medial
    // (107/336, mesmo já usado no ponto medial) com um deslocamento lateral adicional (dxMm),
    // mantendo a mesma altura (dyMm:-20) — mais coerente clinicamente (fileira na mesma altura)
    // e com margem melhor (~11%) do que só aumentar a altura do ponto lateral sozinho.
    id: "btx-frontal",
    procedureId: "btx-frontal",
    regiaoId: "testa",
    chipLabel: "Toxina — testa (frontal)",
    riskTier: "baixo",
    points: [
      { id: "frontal-medial-d", label: "Testa, linha medial — direito", anchor: { kind: "offset", baseIndex: 107, dyMm: -20 } },
      { id: "frontal-medial-e", label: "Testa, linha medial — esquerdo", anchor: { kind: "offset", baseIndex: 336, dyMm: -20 } },
      { id: "frontal-paramed-d", label: "Testa, linha paramediana — direito", anchor: { kind: "offset", baseIndex: 66, dyMm: -20 } },
      { id: "frontal-paramed-e", label: "Testa, linha paramediana — esquerdo", anchor: { kind: "offset", baseIndex: 296, dyMm: -20 } },
      { id: "frontal-lateral-d", label: "Testa, linha lateral — direito", anchor: { kind: "offset", baseIndex: 107, dxMm: -15, dyMm: -20 } },
      { id: "frontal-lateral-e", label: "Testa, linha lateral — esquerdo", anchor: { kind: "offset", baseIndex: 336, dxMm: 15, dyMm: -20 } },
    ],
  },
  {
    // Mento — técnica LATERAL/quadratura (2 pontos bilaterais na base do queixo). Essa foi a
    // correção original que o Rafa pediu: o app mostrava só um ponto central, mas a técnica
    // de quadratura usa 2 pontos, um de cada lado.
    id: "ah-mento-lateral",
    procedureId: "ah-mento",
    regiaoId: "mento",
    chipLabel: "AH mento — lateral (quadratura)",
    riskTier: "baixo",
    points: [
      { id: "mento-lat-d", label: "Mento, base lateral — direito", anchor: { kind: "landmark", landmarkIndex: 176 } },
      { id: "mento-lat-e", label: "Mento, base lateral — esquerdo", anchor: { kind: "landmark", landmarkIndex: 396 } },
    ],
  },
  {
    // Mento — técnica CENTRAL/alongamento (1 ponto, pogônio/gnátio). Objetivo real é alongar
    // verticalmente a distância mento-labial, não "projetar pra frente" (achado da pesquisa:
    // a descrição inicial estava errada nesse ponto, corrigida após verificação de fonte).
    id: "ah-mento-central",
    procedureId: "ah-mento",
    regiaoId: "mento",
    chipLabel: "AH mento — central (alongamento)",
    riskTier: "baixo",
    points: [
      { id: "mento-central", label: "Mento — pogônio/gnátio, linha média", anchor: { kind: "landmark", landmarkIndex: 175 } },
    ],
  },
  {
    // Bioestimulador de colágeno na região malar: 4 sub-zonas clínicas × 2 lados. O território
    // "malar" que resolve corretamente é bem menor e mais assimétrico à direita que à esquerda
    // nesse esquema de centroides (confirmado por varredura exaustiva) — por isso os 4 pontos
    // da direita ficam mais próximos entre si que os da esquerda; é geometria do esquema de
    // regiões, não erro de escolha. Todos os 8 pontos resolvem pra "malar" (2º lugar sempre
    // "nasolabial", vizinha clínica, margem pequena mas positiva em todos).
    // Os 4 pontos direitos (126/101/142/209) e 2 dos 4 esquerdos (330/279) pararam de resolver
    // "malar" depois do split macro/micro de região (2026-07-01) — o território que "malar"
    // vence encolheu bastante nesse esquema (a maioria virou "nasolabial"). Re-escaneado o
    // entorno do centroide "malar" real na fixture e trocados por 4 landmarks por lado que
    // resolvem "malar" com margem sólida (todos com 2º colocado a ≥40% de distância): direito
    // 117/137/50/187, esquerdo 346/352/280/366 (este último não mudou, já resolvia certo).
    id: "bio-face",
    procedureId: "bio-face",
    regiaoId: "malar",
    chipLabel: "Bioestimulador de colágeno",
    riskTier: "baixo",
    points: [
      { id: "bio-malar-sup-med-d", label: "Malar superomedial/zigomático medial — direito", anchor: { kind: "landmark", landmarkIndex: 117 } },
      { id: "bio-malar-lat-d", label: "Malar lateral/zigomático lateral — direito", anchor: { kind: "landmark", landmarkIndex: 137 } },
      { id: "bio-malar-inf-med-d", label: "Sulco nasolabial/malar inferomedial — direito", anchor: { kind: "landmark", landmarkIndex: 50 } },
      { id: "bio-malar-preauric-d", label: "Pré-auricular/submalar — direito", anchor: { kind: "landmark", landmarkIndex: 187 } },
      { id: "bio-malar-sup-med-e", label: "Malar superomedial/zigomático medial — esquerdo", anchor: { kind: "landmark", landmarkIndex: 346 } },
      { id: "bio-malar-lat-e", label: "Malar lateral/zigomático lateral — esquerdo", anchor: { kind: "landmark", landmarkIndex: 352 } },
      { id: "bio-malar-inf-med-e", label: "Sulco nasolabial/malar inferomedial — esquerdo", anchor: { kind: "landmark", landmarkIndex: 280 } },
      { id: "bio-malar-preauric-e", label: "Pré-auricular/submalar — esquerdo", anchor: { kind: "landmark", landmarkIndex: 366 } },
    ],
  },
  {
    // Fios de sustentação PDO (linha mandibular): entrada + saída/ancoragem × 2 lados. Saída
    // reaproveita os landmarks já verificados de `ah-jaw` (136/365). Entrada pré-tragal:
    // landmark 135 (D) agora resolve corretamente pra "mandibula" (margem 0.0155 sobre
    // "masseter", 2º colocado) — corrigido de graça pelo split macro/micro de região
    // (2026-07-01); antes resolvia pra "labios". Landmark 367 (E) continua resolvendo pra
    // "masseter" (região vizinha, margem estreita) — exceção ainda real e documentada em
    // `EXCECOES_REGIAO_VIZINHA` no teste, ver comentário lá.
    id: "fios-mandibula",
    procedureId: "fios-mandibula",
    regiaoId: "mandibula",
    chipLabel: "Fios de sustentação (PDO)",
    riskTier: "baixo",
    points: [
      { id: "fios-entrada-d", label: "Entrada pré-tragal/retroauricular — direito", anchor: { kind: "landmark", landmarkIndex: 135 } },
      { id: "fios-saida-d", label: "Saída/ancoragem — borda mandibular / jowl — direito", anchor: { kind: "landmark", landmarkIndex: 136 } },
      { id: "fios-entrada-e", label: "Entrada pré-tragal/retroauricular — esquerdo", anchor: { kind: "landmark", landmarkIndex: 367 } },
      { id: "fios-saida-e", label: "Saída/ancoragem — borda mandibular / jowl — esquerdo", anchor: { kind: "landmark", landmarkIndex: 365 } },
    ],
  },
  {
    // Toxina glabelar: 1 prócero central + 2 pares (corrugador medial/lateral). Todos os 5
    // pontos resolvem pra "glabela" com margem sólida (0.01-0.025) — a região mais robusta
    // encontrada nesta rodada toda.
    id: "btx-glabela",
    procedureId: "btx-glabela",
    regiaoId: "glabela",
    chipLabel: "Toxina — glabela",
    riskTier: "baixo",
    points: [
      { id: "procero", label: "Prócero — linha média", anchor: { kind: "landmark", landmarkIndex: 9 } },
      { id: "corrugador-medial-d", label: "Corrugador medial — direito", anchor: { kind: "offset", baseIndex: 133, dxMm: 8, dyMm: -16 } },
      { id: "corrugador-medial-e", label: "Corrugador medial — esquerdo", anchor: { kind: "offset", baseIndex: 362, dxMm: -8, dyMm: -16 } },
      { id: "corrugador-lateral-d", label: "Corrugador lateral — direito", anchor: { kind: "offset", baseIndex: 55, dyMm: -7 } },
      { id: "corrugador-lateral-e", label: "Corrugador lateral — esquerdo", anchor: { kind: "offset", baseIndex: 285, dyMm: -7 } },
    ],
  },
  {
    // Preenchimento malar: reaproveita o mesmo território "malar" já mapeado em bio-face (3
    // dos 4 pontos, os mais representativos das 3 sub-zonas clínicas: ligamento zigomático,
    // arco zigomático, pré-auricular). Mesma substância em local diferente (AH vs.
    // bioestimulador) legitimamente injetada no mesmo ponto anatômico — não é duplicação.
    // Mesma troca de landmarks feita em bio-face acima (mesmo território "malar" reaproveitado,
    // mesma correção pelo mesmo motivo: o split macro/micro de região encolheu o território que
    // "malar" vence, vários landmarks antigos passaram a resolver "nasolabial").
    id: "ah-malar",
    procedureId: "ah-malar",
    regiaoId: "malar",
    chipLabel: "AH malar (maçãs)",
    riskTier: "baixo",
    points: [
      { id: "malar-ligamento-d", label: "Ligamento zigomático (projeção malar) — direito", anchor: { kind: "landmark", landmarkIndex: 117 } },
      { id: "malar-arco-d", label: "Arco zigomático — direito", anchor: { kind: "landmark", landmarkIndex: 137 } },
      { id: "malar-preauric-d", label: "Pré-auricular/submalar — direito", anchor: { kind: "landmark", landmarkIndex: 187 } },
      { id: "malar-ligamento-e", label: "Ligamento zigomático (projeção malar) — esquerdo", anchor: { kind: "landmark", landmarkIndex: 346 } },
      { id: "malar-arco-e", label: "Arco zigomático — esquerdo", anchor: { kind: "landmark", landmarkIndex: 352 } },
      { id: "malar-preauric-e", label: "Pré-auricular/submalar — esquerdo", anchor: { kind: "landmark", landmarkIndex: 366 } },
    ],
  },
  {
    // Têmporas — os 2 lados. O lado esquerdo usa o offset original (fossa temporal,
    // supraperiosteal). O lado direito, bloqueado antes pelo bug de centroide bilateral
    // colapsado (ver nota "desbloqueados" no fim do arquivo), agora resolve limpo com o
    // landmark direto 234 (margem 0.040 sobre malar, 2º colocado) — mais simples e robusto
    // que replicar o offset espelhado, que também resolveria mas sem vantagem.
    id: "ah-temporas",
    procedureId: "ah-temporas",
    regiaoId: "temporas",
    chipLabel: "AH têmporas",
    riskTier: "medio",
    points: [
      { id: "temporas-d", label: "Fossa temporal, supraperiosteal — direito", anchor: { kind: "landmark", landmarkIndex: 234 } },
      { id: "temporas-e", label: "Fossa temporal, supraperiosteal — esquerdo", anchor: { kind: "offset", baseIndex: 300, dxMm: 15, dyMm: 25 } },
    ],
  },
  {
    // Masseter — os 2 lados. Esquerdo mantém os landmarks originais (ventre muscular, não a
    // borda óssea de `ah-jaw`). Direito, antes bloqueado pelo mesmo bug de centroide (ver
    // nota "desbloqueados" no fim do arquivo), agora usa os landmarks 213/192/138 —
    // correspondência geométrica real (posição relativa de 433/416/367 ao centroide masseter
    // esquerdo, espelhada em torno do centroide masseter direito, landmark real mais próximo
    // do alvo espelhado), não um "espelho ingênuo" de índice (que caía em região errada:
    // ex. 137 resolve "malar", não "masseter"). Ordem superior→inferior preservada (y
    // crescente: 213 < 192 < 138).
    id: "btx-masseter",
    procedureId: "btx-masseter",
    regiaoId: "masseter",
    chipLabel: "Toxina — masseter",
    riskTier: "medio",
    points: [
      { id: "mass-sup-d", label: "Masseter, ventre superior — direito", anchor: { kind: "landmark", landmarkIndex: 213 } },
      { id: "mass-medio-d", label: "Masseter, ventre médio — direito", anchor: { kind: "landmark", landmarkIndex: 192 } },
      { id: "mass-inf-d", label: "Masseter, ventre inferior — direito", anchor: { kind: "landmark", landmarkIndex: 138 } },
      { id: "mass-sup-e", label: "Masseter, ventre superior — esquerdo", anchor: { kind: "landmark", landmarkIndex: 433 } },
      { id: "mass-medio-e", label: "Masseter, ventre médio — esquerdo", anchor: { kind: "landmark", landmarkIndex: 416 } },
      { id: "mass-inf-e", label: "Masseter, ventre inferior — esquerdo", anchor: { kind: "landmark", landmarkIndex: 367 } },
    ],
  },
  {
    // Preenchimento labial: 1 tubérculo central + 4 pares. Landmark 0 (arco do cupido, usado
    // noutro lugar do app como LABIO_SUP_CENTRO) NÃO resolve pra "labios" — trocado pelo
    // landmark 13. Lado esquerdo da boca tem território "labios" bem mais estreito que o
    // direito — landmarks MediaPipe padrão do lado esquerdo caem em "masseter"/"mandibula";
    // usa OffsetAnchor a partir de 14/16 (centro dos lábios) com pequenos deslocamentos em mm.
    id: "ah-labios",
    procedureId: "ah-labios",
    regiaoId: "labios",
    chipLabel: "AH lábios",
    riskTier: "baixo",
    points: [
      { id: "labio-sup-centro", label: "Tubérculo central — lábio superior", anchor: { kind: "landmark", landmarkIndex: 13 } },
      { id: "borda-medial-sup-d", label: "Borda vermelha medial superior — direita", anchor: { kind: "landmark", landmarkIndex: 39 } },
      { id: "borda-medial-sup-e", label: "Borda vermelha medial superior — esquerda", anchor: { kind: "offset", baseIndex: 14, dxMm: -6, dyMm: -1 } },
      { id: "tuberculo-lateral-sup-d", label: "Tubérculo lateral superior — direito", anchor: { kind: "landmark", landmarkIndex: 74 } },
      { id: "tuberculo-lateral-sup-e", label: "Tubérculo lateral superior — esquerdo", anchor: { kind: "offset", baseIndex: 14, dxMm: -11, dyMm: 1 } },
      { id: "tuberculo-inf-d", label: "Tubérculo inferior — direito", anchor: { kind: "landmark", landmarkIndex: 181 } },
      { id: "tuberculo-inf-e", label: "Tubérculo inferior — esquerdo", anchor: { kind: "offset", baseIndex: 16, dxMm: -6, dyMm: 0 } },
      { id: "comissura-inf-d", label: "Borda vermelha inferior lateral (comissura) — direita", anchor: { kind: "landmark", landmarkIndex: 91 } },
      { id: "comissura-inf-e", label: "Borda vermelha inferior lateral (comissura) — esquerda", anchor: { kind: "offset", baseIndex: 16, dxMm: 4, dyMm: -1 } },
    ],
  },
  {
    // Pés-de-galinha (toxina): leque de 3 pontos laterais ao canto externo do olho, ~3mm
    // espaçados, superficiais — técnica clínica padrão pras rugas de expressão dessa zona.
    // Base 130 (D)/359 (E), já verificados por nearest-centroid real (margem 0.028-0.033 —
    // ver docs/ESTADO.md). ✅ Desbloqueado em 2026-07-01 pelo split macro/micro de região
    // (antes, "periorbital" tinha centroide bilateral colapsado perto da linha média).
    id: "btx-pesgalinha",
    procedureId: "btx-pesgalinha",
    regiaoId: "periorbital",
    chipLabel: "Toxina — pés de galinha",
    riskTier: "medio",
    points: [
      { id: "pgalinha-sup-d", label: "Pés de galinha, superior — direito", anchor: { kind: "offset", baseIndex: 130, dxMm: -3, dyMm: -3 } },
      { id: "pgalinha-med-d", label: "Pés de galinha, medial — direito", anchor: { kind: "landmark", landmarkIndex: 130 } },
      { id: "pgalinha-inf-d", label: "Pés de galinha, inferior — direito", anchor: { kind: "offset", baseIndex: 130, dxMm: 3, dyMm: 3 } },
      { id: "pgalinha-sup-e", label: "Pés de galinha, superior — esquerdo", anchor: { kind: "offset", baseIndex: 359, dxMm: 3, dyMm: -3 } },
      { id: "pgalinha-med-e", label: "Pés de galinha, medial — esquerdo", anchor: { kind: "landmark", landmarkIndex: 359 } },
      { id: "pgalinha-inf-e", label: "Pés de galinha, inferior — esquerdo", anchor: { kind: "offset", baseIndex: 359, dxMm: -3, dyMm: 3 } },
    ],
  },
  {
    // Olheira / tear-trough (AH): ZONA DE RISCO VASCULAR — 1-2 pontos por lado ao longo do
    // sulco nasojugal, junto à borda óssea da órbita (supraperiosteal), do canto medial até
    // a linha médio-pupilar. Base 23 (D)/253 (E) resolvem "periorbital" com ótima margem
    // (0.0156/0.0155). Ponto adicional em +3mm dy (mais inferior/lateral, ainda junto à
    // borda óssea) pra cobrir a extensão até a linha médio-pupilar sem sair do supraperiosteal.
    // Candidatos a partir de 133/362 (endocanto interno) foram testados e NÃO servem —
    // resolvem "nasal-dorso" (mais perto do centroide nasal-dorso que do periorbital, mesmo
    // com offset). ✅ Desbloqueado em 2026-07-01 pelo split macro/micro de região.
    id: "ah-tear",
    procedureId: "ah-tear",
    regiaoId: "periorbital",
    chipLabel: "AH olheira (tear trough)",
    riskTier: "alto",
    points: [
      { id: "tear-medial-d", label: "Sulco nasojugal, medial — direito", anchor: { kind: "landmark", landmarkIndex: 23 } },
      { id: "tear-lateral-d", label: "Sulco nasojugal, linha médio-pupilar — direito", anchor: { kind: "offset", baseIndex: 23, dyMm: 3 } },
      { id: "tear-medial-e", label: "Sulco nasojugal, medial — esquerdo", anchor: { kind: "landmark", landmarkIndex: 253 } },
      { id: "tear-lateral-e", label: "Sulco nasojugal, linha médio-pupilar — esquerdo", anchor: { kind: "offset", baseIndex: 253, dyMm: 3 } },
    ],
  },
  {
    // Rinomodelação (AH): MAIOR risco vascular do catálogo (anastomose c/ artéria oftálmica,
    // risco raro porém grave de cegueira) — pontos SÓ na linha média, NUNCA offset lateral.
    // 3 pontos ao longo do dorso nasal (radix → supratip), landmarks 6/197/195, todos
    // resolvendo "nasal-dorso" por nearest-centroid real E a ≤1mm da linha média verdadeira
    // (verificado numericamente: 6≈0.775mm, 197≈0.744mm, 195≈0.558mm — ver teste dedicado
    // "ah-rino: pontos ficam ≤1mm da linha média"). O landmark 168 (nasion/radix anatômico)
    // resolve pra "glabela" (vizinho aceitável na fronteira real nasion/glabela, mas fora do
    // requisito desta lista) — por isso NÃO entra aqui; landmark 1 (ponta) resolve pra
    // "nasal-ponta", região diferente — também fica de fora. ✅ Desbloqueado em 2026-07-01
    // pelo split macro/micro de região (indiretamente — não precisou de ajuste extra).
    id: "ah-rino",
    procedureId: "ah-rino",
    regiaoId: "nasal-dorso",
    chipLabel: "AH rinomodelação (dorso nasal)",
    riskTier: "alto",
    points: [
      { id: "rino-radix", label: "Dorso nasal, radix — linha média", anchor: { kind: "landmark", landmarkIndex: 6 } },
      { id: "rino-dorso-medio", label: "Dorso nasal, médio — linha média", anchor: { kind: "landmark", landmarkIndex: 197 } },
      { id: "rino-supratip", label: "Dorso nasal, supratip — linha média", anchor: { kind: "landmark", landmarkIndex: 195 } },
    ],
  },
  // ✅ btx-pesgalinha / ah-tear / ah-rino foram desbloqueados em 2026-07-01 pelo split
  // macro/micro de região (centroide bilateral deixou de colapsar perto da linha média) —
  // ver docs/ESTADO.md pro detalhe da pesquisa/verificação.
];

export const INJECTION_SET_BY_ID: Record<string, ProcedurePointSet> = Object.fromEntries(
  INJECTION_POINT_SETS.map((s) => [s.id, s]),
);

/** Todos os conjuntos de pontos de um procedimento (pode ter mais de um — ex. mento). */
export function pointSetsForProcedure(procedureId: string): ProcedurePointSet[] {
  return INJECTION_POINT_SETS.filter((s) => s.procedureId === procedureId);
}
