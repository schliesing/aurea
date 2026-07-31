// Estimativa de pose da cabeça (yaw/pitch/roll) + gate de confiabilidade.
// Primário: ângulos de Euler da matriz de transformação 4x4 do MediaPipe.
// Fallback: heurística por assimetria de landmarks (quando a matriz vem vazia).
// O MediaPipe NÃO retorna landmarks em perfil real (>~60° yaw) — esse caso é tratado
// a montante (sem DetectResult → editor manual de pontos).

import type { Landmarks, PoseEstimate } from "../../types";
import { FACE_DIR, FACE_ESQ, PRONASALE } from "../../data/face-landmarks";

const RAD2DEG = 180 / Math.PI;

function eulerFromMatrix(m: number[]): { yaw: number; pitch: number; roll: number } | null {
  if (m.length !== 16) return null;
  const allZero = m.every((v) => v === 0);
  if (allZero) return null;
  // column-major → rotação 3x3 (r[lin][col])
  const r00 = m[0],
    r10 = m[1],
    r20 = m[2];
  const r21 = m[6],
    r22 = m[10];
  const pitch = Math.atan2(r21, r22) * RAD2DEG;
  const yaw = Math.atan2(-r20, Math.hypot(r21, r22)) * RAD2DEG;
  const roll = Math.atan2(r10, r00) * RAD2DEG;
  return { yaw, pitch, roll };
}

function yawFromLandmarks(lms: Landmarks): number {
  const noseX = lms[PRONASALE].x;
  const dirX = lms[FACE_DIR].x;
  const esqX = lms[FACE_ESQ].x;
  const meiaDir = Math.abs(noseX - dirX);
  const meiaEsq = Math.abs(esqX - noseX);
  const soma = meiaDir + meiaEsq;
  if (soma === 0) return 0;
  // assimetria [-1..1] → ~graus. Positivo = rosto virado p/ a esquerda da imagem.
  const asym = (meiaEsq - meiaDir) / soma;
  return asym * 90;
}

export function estimatePose(lms: Landmarks, matrix: number[]): PoseEstimate {
  const fromMatrix = eulerFromMatrix(matrix);
  const yaw = fromMatrix ? fromMatrix.yaw : yawFromLandmarks(lms);
  const pitch = fromMatrix ? fromMatrix.pitch : 0;
  const roll = fromMatrix ? fromMatrix.roll : 0;

  const absYaw = Math.abs(yaw);
  let confiavel = true;
  let aviso: string | undefined;
  if (absYaw > 45) {
    confiavel = false;
    aviso =
      "Rotação acentuada do rosto — landmarks pouco confiáveis. Reposicione para frontal ou ajuste os pontos manualmente.";
  } else if (absYaw > 25) {
    aviso = "Leve rotação detectada; ângulos do perfil podem variar. Prefira foto frontal reta.";
  } else if (Math.abs(roll) > 12) {
    aviso = "Cabeça inclinada (roll). Considere realinhar a foto para medidas mais precisas.";
  }

  return { yaw, pitch, roll, confiavel, aviso };
}
