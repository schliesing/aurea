// Pontos de CONTROLE de morph — poucos, estratégicos, ancorados na malha (landmarks do
// MediaPipe), distintos dos sítios de injeção clínicos. Servem para o profissional arrastar e
// remodelar o rosto: cada um fica sobre uma estrutura que, movida, produz melhoria coerente
// (contorno mandibular, mento, base do nariz, cantos e centro da boca, maçãs do rosto).
// Aditivo, 2026-07. Reaproveita ProcedurePointSet/InjectionPoint (anchor "landmark").

import type { ProcedurePointSet } from "./injection-points";
import {
  MANDIBULA_ANGULO_DIR, MANDIBULA_ANGULO_ESQ, POGONIO, MENTON,
  ALAR_DIR, ALAR_ESQ, BOCA_CANTO_DIR, BOCA_CANTO_ESQ,
  LABIO_SUP_CENTRO, LABIO_INF_CENTRO, ZIGOMATICO_DIR, ZIGOMATICO_ESQ,
} from "./face-landmarks";

/** id do conjunto de pontos de controle de morph (usado como activeRegion no modo prévia). */
export const MORPH_CONTROL_ID = "morph-control";

export const MORPH_CONTROL_SET: ProcedurePointSet = {
  id: MORPH_CONTROL_ID,
  procedureId: MORPH_CONTROL_ID, // não é um procedimento clínico — dose não se aplica
  regiaoId: "mandibula",
  chipLabel: "Pontos de controle",
  riskTier: "baixo",
  points: [
    { id: "mc-jaw-dir", label: "Contorno mandibular (dir)", anchor: { kind: "landmark", landmarkIndex: MANDIBULA_ANGULO_DIR } },
    { id: "mc-jaw-esq", label: "Contorno mandibular (esq)", anchor: { kind: "landmark", landmarkIndex: MANDIBULA_ANGULO_ESQ } },
    { id: "mc-pogonio", label: "Projeção do mento", anchor: { kind: "landmark", landmarkIndex: POGONIO } },
    { id: "mc-menton", label: "Base do queixo", anchor: { kind: "landmark", landmarkIndex: MENTON } },
    { id: "mc-alar-dir", label: "Base alar (dir)", anchor: { kind: "landmark", landmarkIndex: ALAR_DIR } },
    { id: "mc-alar-esq", label: "Base alar (esq)", anchor: { kind: "landmark", landmarkIndex: ALAR_ESQ } },
    { id: "mc-boca-dir", label: "Canto da boca (dir)", anchor: { kind: "landmark", landmarkIndex: BOCA_CANTO_DIR } },
    { id: "mc-boca-esq", label: "Canto da boca (esq)", anchor: { kind: "landmark", landmarkIndex: BOCA_CANTO_ESQ } },
    { id: "mc-labio-sup", label: "Lábio superior", anchor: { kind: "landmark", landmarkIndex: LABIO_SUP_CENTRO } },
    { id: "mc-labio-inf", label: "Lábio inferior", anchor: { kind: "landmark", landmarkIndex: LABIO_INF_CENTRO } },
    { id: "mc-zig-dir", label: "Maçã do rosto (dir)", anchor: { kind: "landmark", landmarkIndex: ZIGOMATICO_DIR } },
    { id: "mc-zig-esq", label: "Maçã do rosto (esq)", anchor: { kind: "landmark", landmarkIndex: ZIGOMATICO_ESQ } },
  ],
};
