// Deriva as 7 métricas HARMÔNICAS frontais (harmonic-norms.MetricaHarmonica) a partir dos
// landmarks já detectados. Aditivo, puro, 2026-07. Alimenta o wizard e os vetores de alinhamento
// (Modo 1) e realce (Modo 2). Nenhuma medida é inventada: se um landmark essencial faltar, a
// métrica correspondente é omitida do resultado (Partial).

import type { Landmarks } from "../../types";
import { toPx, dist } from "./vec";
import type { MetricaHarmonica } from "../../data/harmonic-norms";
import {
  OLHO_DIR_CANTO_EXT, OLHO_DIR_CANTO_INT, OLHO_ESQ_CANTO_INT, OLHO_ESQ_CANTO_EXT,
  ALAR_DIR, ALAR_ESQ, BOCA_CANTO_DIR, BOCA_CANTO_ESQ,
  LABIO_SUP_CENTRO, LABIO_INF_CENTRO,
  FACE_DIR, FACE_ESQ, ZIGOMATICO_DIR, ZIGOMATICO_ESQ,
  MANDIBULA_ANGULO_DIR, MANDIBULA_ANGULO_ESQ, TRICHION, MENTON,
} from "../../data/face-landmarks";

export function medidasHarmonicas(
  lms: Landmarks, w: number, h: number,
): Partial<Record<MetricaHarmonica, number>> {
  const d = (a: number, b: number) => dist(toPx(lms[a], w, h), toPx(lms[b], w, h));
  const out: Partial<Record<MetricaHarmonica, number>> = {};

  const olhoDir = d(OLHO_DIR_CANTO_EXT, OLHO_DIR_CANTO_INT);
  const olhoEsq = d(OLHO_ESQ_CANTO_INT, OLHO_ESQ_CANTO_EXT);
  const olhoMedia = (olhoDir + olhoEsq) / 2;
  const intercantal = d(OLHO_DIR_CANTO_INT, OLHO_ESQ_CANTO_INT);
  const larguraFace = d(FACE_DIR, FACE_ESQ);
  const alar = d(ALAR_DIR, ALAR_ESQ);
  const boca = d(BOCA_CANTO_DIR, BOCA_CANTO_ESQ);
  const vermelhaoAltura = d(LABIO_SUP_CENTRO, LABIO_INF_CENTRO);
  const bizig = d(ZIGOMATICO_DIR, ZIGOMATICO_ESQ);
  const bigonial = d(MANDIBULA_ANGULO_DIR, MANDIBULA_ANGULO_ESQ);
  const alturaFacial = d(TRICHION, MENTON);

  // distância intercantal / largura de um olho (ideal ~1: "regra dos cinco olhos")
  if (olhoMedia > 0) out.intercantalRatio = intercantal / olhoMedia;
  // largura do olho / (largura facial / 5) (ideal ~1)
  if (larguraFace > 0 && olhoMedia > 0) out.olhoLarguraRatio = olhoMedia / (larguraFace / 5);
  // largura alar / intercantal interna (ideal ~1)
  if (intercantal > 0) out.narizLarguraRatio = alar / intercantal;
  // largura da boca / largura alar (ideal ~1.5)
  if (alar > 0) out.bocaLarguraRatio = boca / alar;
  // altura do vermelhão / largura da boca
  if (boca > 0) out.bocaAlturaRatio = vermelhaoAltura / boca;
  // afilamento mandibular = bigonial / bizigomático
  if (bizig > 0) out.mandibulaAfil = bigonial / bizig;
  // projeção do mento (proxy frontal): altura mento→boca inferior relativa ao terço inferior.
  // Aproximação honesta — a projeção "real" é medida no perfil; aqui é um índice frontal de
  // comprimento do mento. Marcado como proxy.
  const bocaInfY = toPx(lms[LABIO_INF_CENTRO], w, h).y;
  const mentonY = toPx(lms[MENTON], w, h).y;
  const tercoInferior = alturaFacial / 3;
  if (tercoInferior > 0) out.mentoProjRatio = ((mentonY - bocaInfY) / tercoInferior) / 0.5;

  return out;
}
