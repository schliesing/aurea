// Realismo do preview estético (aditivo, OPT-IN — 2026-07).
//
// `field.ts` permanece INTOCADO: seu falloff cosseno circular e o displacementAt continuam
// sendo o caminho padrão e o comportamento default é bit-a-bit o de hoje. Este módulo só
// ACRESCENTA duas capacidades que o editor pode ligar por flag:
//
//   (1) falloff ANISOTRÓPICO — um raio de influência elíptico (mais longo numa direção que na
//       outra). O contorno de mandíbula, o dorso nasal e o sulco nasolabial são feições
//       ALONGADAS; um pincel circular ou infla uma bola ou não cobre a linha toda. Um falloff
//       alongado na direção da feição produz um "antes→depois" mais anatômico.
//   (2) SHADING por profundidade — quando o volume sobe (inflar), a face real também muda de
//       LUZ (realça/some sombra). Um fator de brilho derivado do gradiente de profundidade dá
//       ao preview um volume percebido, em vez de só esticar pixels. É um multiplicador de
//       brilho por ponto, consumido pelo shader do WarpCanvas; não desloca a malha nem entra
//       no plano de dose.
//
// Nada aqui lê pixel nem altera clamps/jacobiano/dose — é ortogonal, igual à camada de beleza.

import { falloff } from "./field";

/** Falloff anisotrópico: mesma curva cosseno de field.ts, mas medindo a distância numa métrica
 *  elíptica. `ux,uy` = direção (unitária) do eixo LONGO; `aspect` ≥ 1 = quanto o eixo longo é
 *  mais permissivo que o curto (aspect=1 recai EXATAMENTE no falloff circular de field.ts).
 *  `dx,dy` = vetor do centro da edição ao ponto (em UV). */
export function anisotropicFalloff(
  dx: number,
  dy: number,
  radius: number,
  ux: number,
  uy: number,
  aspect: number,
): number {
  if (radius <= 0) return 0;
  const a = Math.max(1, aspect);
  const len = Math.hypot(ux, uy) || 1;
  const nx = ux / len, ny = uy / len;
  // componentes ao longo (par) e perpendicular (perp) ao eixo longo
  const par = dx * nx + dy * ny;
  const perp = dx * -ny + dy * nx;
  // encolhe a coordenada ao longo do eixo longo por `aspect` → elipse
  const dEff = Math.hypot(par / a, perp);
  return falloff(dEff, radius);
}

/** Se aspect≈1 (ou eixo degenerado), anisotropicFalloff == falloff circular — garante que o
 *  caminho opt-in colapsa no default. Exposto p/ o editor decidir quando ligar a anisotropia. */
export function isIsotropic(aspect: number, ux: number, uy: number): boolean {
  return Math.abs(aspect - 1) < 1e-6 || Math.hypot(ux, uy) < 1e-9;
}

/**
 * Fator de brilho (multiplicador ~[1-amount, 1+amount]) para o SHADING acoplado à profundidade.
 * Aproxima a iluminação Lambert de uma luz frontal-superior: superfícies cuja normal aponta
 * para a luz clareiam; as que viram para longe escurecem. Usa o gradiente do height-field
 * (fornecido) como proxy da inclinação da superfície. `gx,gy` = gradiente de profundidade no
 * ponto; `amount` (0..~0.4) = intensidade do efeito (0 → sem shading, retorna 1 exatamente).
 * Determinístico e sem estado. O preview fica mais volumétrico sem tocar na geometria.
 */
export function depthShadeFactor(gx: number, gy: number, amount: number): number {
  if (amount <= 0) return 1;
  const a = Math.max(0, Math.min(0.4, amount));
  // luz vinda de cima-frente-esquerda: direção (−0.4, −0.6) no plano do gradiente
  const lx = -0.4, ly = -0.6;
  const ln = Math.hypot(lx, ly) || 1;
  // "declive" na direção da luz — normalizado por um gradiente de referência suave
  const slope = (gx * (lx / ln) + gy * (ly / ln));
  const ref = 0.15; // gradiente típico de uma feição facial (relativo)
  const shade = Math.max(-1, Math.min(1, slope / ref));
  return 1 + a * shade;
}
