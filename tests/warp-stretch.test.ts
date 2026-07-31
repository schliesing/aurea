// Pincel "Esticar" (POC 2026-07-06): warp de malha com falloff ANISOTRÓPICO. A dobra (ruga)
// é assumida perpendicular ao arraste; a influência é ELONGADA ao longo da ruga e ESTREITA na
// direção do arraste, então puxar atravessando a dobra "estica o pano" ao longo da linha dela.

import { describe, it, expect } from "vitest";
import { displacementAt } from "../src/engine/warp/field";
import type { WarpEdit } from "../src/types";

/** Um gesto de esticar centrado em (0.5,0.5), arrastando +x (a ruga é assumida vertical, y). */
function stretch(dx: number, dy: number, radius = 0.1): WarpEdit {
  return { id: "s1", type: "stretch", cx: 0.5, cy: 0.5, dx, dy, radius };
}

describe("pincel Esticar (falloff anisotrópico)", () => {
  it("no centro, desloca na MESMA direção do arraste", () => {
    const d = displacementAt([stretch(0.03, 0)], 0.5, 0.5);
    expect(d.dx).toBeGreaterThan(0);
    expect(Math.abs(d.dy)).toBeLessThan(1e-9);
    expect(d.dx).toBeCloseTo(0.03, 6); // falloff = 1 no centro
  });

  it("sem arraste (mag≈0) não produz efeito", () => {
    const d = displacementAt([stretch(0, 0)], 0.5, 0.6);
    expect(d.dx).toBe(0);
    expect(d.dy).toBe(0);
  });

  it("ELONGA ao longo da ruga: um ponto além do raio (na direção da ruga) ainda é afetado", () => {
    // arraste em +x → ruga em y. Ponto 0.12 acima (raio base 0.1) — circular já teria zerado.
    const d = displacementAt([stretch(0.03, 0)], 0.5, 0.62);
    expect(d.dx).toBeGreaterThan(0);
  });

  it("é ESTREITO na direção do arraste: mesma distância ao longo do arraste morre", () => {
    // ponto 0.12 na direção do arraste (x) — fora do eixo curto (~0.055) → sem efeito.
    const d = displacementAt([stretch(0.03, 0)], 0.62, 0.5);
    expect(Math.hypot(d.dx, d.dy)).toBe(0);
  });

  it("influência ao longo da ruga >> influência na direção do arraste (anisotropia)", () => {
    const aoLongoDaRuga = displacementAt([stretch(0.03, 0)], 0.5, 0.58); // perpendicular ao arraste
    const naDirecaoDoArraste = displacementAt([stretch(0.03, 0)], 0.58, 0.5); // ao longo do arraste
    expect(aoLongoDaRuga.dx).toBeGreaterThan(naDirecaoDoArraste.dx);
  });

  it("zera bem além do eixo longo", () => {
    const d = displacementAt([stretch(0.03, 0)], 0.5, 0.75); // 0.25 na direção da ruga
    expect(Math.hypot(d.dx, d.dy)).toBe(0);
  });
});
