// Plano de material a partir das edições do editor — helper COMPARTILHADO entre o editor
// (readout ao vivo) e o laudo PDF, para o cálculo de dose somada ser único e consistente.

import type { GeometricEdit, Landmarks, WarpEdit } from "../../types";
import { regionCentroids, limitAt } from "./clamps";
import {
  planFromEdits,
  doseTotals,
  doseWarnings,
  gestoDaEdicao,
  type DoseTotals,
  type PlanItem,
} from "../suggest/engine";

/** Magnitude (normalizada) de uma edição — push, inflar ou girar. Suavização (pixel) não
 *  desloca a malha, então não tem magnitude geométrica — nem entra no plano de dose. */
export function editMagnitude(e: WarpEdit): number {
  if (e.type === "smooth" || e.type === "restore") return 0; // restore só atenua — não desloca
  if (e.type === "push" || e.type === "stretch" || e.type === "meshdrag")
    return Math.hypot(e.dx ?? 0, e.dy ?? 0);
  if (e.type === "inflate") return Math.abs(e.scale ?? 0) * e.radius;
  return Math.abs(e.angle ?? 0) * e.radius * 0.3;
}

export interface DosePlano {
  itens: PlanItem[];
  totals: DoseTotals;
  avisos: string[];
}

/** Plano de dose (itens + totais + avisos) a partir das edições e dos landmarks da foto. */
export function dosePlanFromEdits(
  edits: WarpEdit[],
  landmarks: Landmarks,
  enabled: Record<string, boolean>,
  priorBtxU = 0,
): DosePlano {
  const centroids = regionCentroids(landmarks);
  // suavização não é procedimento/dose; "esticar" (stretch) é deformação manual de pele, não
  // dose de preenchedor; "abrandar" (restore) só atenua — os três ficam fora do plano.
  const geo = edits.filter(
    (e): e is GeometricEdit => e.type !== "smooth" && e.type !== "stretch" && e.type !== "restore",
  );
  const items = geo.map((e) => {
    const l = limitAt(e.cx, e.cy, centroids);
    return {
      regiaoId: l.regiaoId,
      mag: editMagnitude(e),
      maxNorm: l.maxNorm,
      gesto: gestoDaEdicao(e),
    };
  });
  const itens = planFromEdits(items, enabled);
  const totals = doseTotals(itens);
  return { itens, totals, avisos: doseWarnings(totals, priorBtxU) };
}
