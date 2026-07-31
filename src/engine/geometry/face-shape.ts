// Classificador de FORMATO DE ROSTO (aditivo, 2026-07).
//
// Não altera nada existente: é um módulo de leitura pura que deriva, dos landmarks já detectados,
// o formato facial (oval / redondo / quadrado / triangular-coração / oblongo) por ESCORES DE
// PERTENCIMENTO suaves — nunca um rótulo único duro. O formato condiciona as faixas harmônicas
// (harmonic-norms.ts) e os vetores de alinhamento/realce; por isso a saída traz tanto o formato
// dominante quanto o vetor completo de pertencimentos, para que o consumidor decida o quão
// "puro" é o formato antes de aplicar qualquer faixa.
//
// Antropometria: as razões usadas (bizigomático:altura, bigonial:bizigomático, testa:mandíbula,
// ângulo gonial) são as descritas na literatura morfológica facial. Os limiares são de PARTIDA
// (marcados como calibração provisória) — refináveis com coorte real, sem mudar a interface.

import type { Landmarks } from "../../types";
import { toPx, dist, angleAt } from "./vec";
import {
  TRICHION, MENTON, FACE_DIR, FACE_ESQ,
  ZIGOMATICO_DIR, ZIGOMATICO_ESQ, MANDIBULA_ANGULO_DIR, MANDIBULA_ANGULO_ESQ,
} from "../../data/face-landmarks";

export type FaceShape = "oval" | "redondo" | "quadrado" | "triangular" | "oblongo";

export interface FaceShapeScores {
  /** formato de maior pertencimento */
  dominante: FaceShape;
  /** 0..1 por formato, somam ~1 (softmax) — quão próximo de cada arquétipo */
  scores: Record<FaceShape, number>;
  /** razões brutas medidas, para transparência clínica e para o laudo */
  razoes: {
    zigAlturaRatio: number;      // largura bizigomática / altura facial
    jawZigRatio: number;         // largura bigonial (mandíbula) / bizigomática
    templeJawRatio: number;      // largura têmpora / bigonial
    anguloGonial: number;        // ângulo do ramo mandibular (graus)
  };
  /** pureza do formato dominante: 1 = arquétipo puro, →0 = misto (dominante ~ 2º lugar) */
  pureza: number;
}

/** Arquétipo de cada formato nas 4 razões, DERIVADO de geometrias de contorno canônicas medidas
 *  (não chutado): calibração provisória — requer coorte real para refino, sem mudar a interface.
 *  Ordem das razões: [bizig/altura, mandíbula/bizig, têmpora/mandíbula, ângulo gonial°].
 *  As TRÊS larguras são distintas: têmpora (FACE_DIR/ESQ), bizigomático (ZIGOMATICO_DIR/ESQ,
 *  a maçã do rosto — a largura facial máxima) e mandíbula (MANDIBULA_ANGULO_DIR/ESQ, bigonial). */
const ARQUETIPOS: Record<FaceShape, [number, number, number, number]> = {
  oval:       [0.681, 0.800, 1.125, 136.4],
  redondo:    [0.982, 0.864, 1.079, 122.5],
  quadrado:   [0.884, 0.953, 1.000, 109.8],
  triangular: [0.742, 0.699, 1.549, 144.0], // têmpora larga, mandíbula estreita (coração)
  oblongo:    [0.482, 0.867, 1.058, 135.4], // rosto longo
};

// pesos das razões (bizig/altura e mandíbula/bizig dominam a percepção de formato) + temperatura
const W: [number, number, number, number] = [2.4, 2.0, 1.2, 0.015];
const T = 0.18;

export function classifyFaceShape(lms: Landmarks, w: number, h: number): FaceShapeScores {
  const wid = (a: number, b: number) => dist(toPx(lms[a], w, h), toPx(lms[b], w, h));
  const larguraTemple = wid(FACE_DIR, FACE_ESQ);
  const larguraBizig = wid(ZIGOMATICO_DIR, ZIGOMATICO_ESQ); // largura facial máxima (maçã do rosto)
  const larguraBigonial = wid(MANDIBULA_ANGULO_DIR, MANDIBULA_ANGULO_ESQ);
  const alturaFacial = dist(toPx(lms[TRICHION], w, h), toPx(lms[MENTON], w, h));

  // ângulo gonial: no vértice do ângulo mandibular, entre o zigomático homolateral e o mento
  const gonial = angleAt(
    toPx(lms[ZIGOMATICO_DIR], w, h),
    toPx(lms[MANDIBULA_ANGULO_DIR], w, h),
    toPx(lms[MENTON], w, h),
  );

  const razoes = {
    zigAlturaRatio: larguraBizig / (alturaFacial || 1),
    jawZigRatio: larguraBigonial / (larguraBizig || 1),
    templeJawRatio: larguraTemple / (larguraBigonial || 1),
    anguloGonial: gonial,
  };
  const v: [number, number, number, number] = [
    razoes.zigAlturaRatio, razoes.jawZigRatio, razoes.templeJawRatio, razoes.anguloGonial,
  ];

  // distância ponderada a cada arquétipo → softmax invertido (mais perto = maior escore)
  const shapes = Object.keys(ARQUETIPOS) as FaceShape[];
  const d2: Record<FaceShape, number> = {} as Record<FaceShape, number>;
  for (const s of shapes) {
    const a = ARQUETIPOS[s];
    let acc = 0;
    for (let i = 0; i < 4; i++) acc += W[i] * (v[i] - a[i]) ** 2;
    d2[s] = acc;
  }
  let Z = 0;
  const raw: Record<FaceShape, number> = {} as Record<FaceShape, number>;
  for (const s of shapes) { raw[s] = Math.exp(-d2[s] / T); Z += raw[s]; }
  const scores: Record<FaceShape, number> = {} as Record<FaceShape, number>;
  for (const s of shapes) scores[s] = raw[s] / (Z || 1);

  const ordenado = shapes.slice().sort((a, b) => scores[b] - scores[a]);
  const dominante = ordenado[0];
  const pureza = Math.max(0, Math.min(1, scores[dominante] - scores[ordenado[1]]));

  return { dominante, scores, razoes, pureza };
}
