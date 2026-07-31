// Terços faciais (vertical). Ideal clássico: três terços iguais.
//  superior  = trichion (topo da testa) → glabela
//  médio     = glabela → subnasal
//  inferior  = subnasal → mento
// Medimos a componente VERTICAL (eixo Y em px) — robusto a leve inclinação se o rosto
// estiver razoavelmente reto (o gate de pose já barra perfil/inclinação forte).

import type { Landmarks, TercosResult } from "../../types";
import { TRICHION, GLABELA, SUBNASALE, MENTON } from "../../data/face-landmarks";
import { toPx } from "./vec";

// Terços ~iguais, mas com variação interindividual ampla (Powell & Humphreys, Farkas):
// faixa de referência mais larga para não rotular rosto normal como "fora".
const IDEAL_MIN = 0.9;
const IDEAL_MAX = 1.11;

export function computeTercos(lms: Landmarks, w: number, h: number): TercosResult {
  const trichion = toPx(lms[TRICHION], w, h);
  const glabela = toPx(lms[GLABELA], w, h);
  const subnasal = toPx(lms[SUBNASALE], w, h);
  const menton = toPx(lms[MENTON], w, h);

  const t1Px = Math.abs(glabela.y - trichion.y);
  const t2Px = Math.abs(subnasal.y - glabela.y);
  const t3Px = Math.abs(menton.y - subnasal.y);

  const ratio1 = t2Px > 0 ? t1Px / t2Px : NaN;
  const ratio2 = t3Px > 0 ? t2Px / t3Px : NaN;

  const dentro = (r: number) => r >= IDEAL_MIN && r <= IDEAL_MAX;
  const atencao = (r: number) => r >= 0.8 && r <= 1.25;
  let status: TercosResult["status"] = "ideal";
  if (!dentro(ratio1) || !dentro(ratio2)) status = "atencao";
  if (!atencao(ratio1) || !atencao(ratio2)) status = "fora";

  const maior = ratio2 > 1 ? "médio" : "inferior";
  let nota =
    status === "ideal"
      ? "Terços dentro da faixa de referência (~1:1:1)."
      : `Variação entre os terços (terço ${ratio1 < 0.9 || ratio2 > 1.11 ? maior : "superior"} relativamente ${ratio2 > 1.11 ? "maior" : "menor"}).`;

  // Ressalva honesta: a linha do cabelo (tricótion real) não é detectada automaticamente.
  // O ponto usado é o topo da malha facial, que costuma SUBESTIMAR o terço superior.
  if (ratio1 < 0.7) {
    nota +=
      " Obs.: o terço superior pode estar subestimado — a linha do cabelo não é detectada; ajuste o ponto do tricótion manualmente se necessário.";
  }

  return { t1Px, t2Px, t3Px, ratio1, ratio2, status, nota };
}
