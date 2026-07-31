// Testa o módulo de realismo do preview (aditivo, opt-in). Garantia central: com os parâmetros
// "desligados" (aspect=1, amount=0) o resultado é IDÊNTICO ao caminho atual — sem regressão.

import { describe, it, expect } from "vitest";
import { anisotropicFalloff, depthShadeFactor, isIsotropic } from "../src/engine/warp/field-realism";
import { falloff } from "../src/engine/warp/field";

describe("falloff anisotrópico (opt-in)", () => {
  it("aspect=1 é IDÊNTICO ao falloff circular de field.ts (não-regressão)", () => {
    const R = 0.2;
    for (const [dx, dy] of [[0, 0], [0.05, 0], [0, 0.1], [0.1, 0.1], [0.19, 0.05]]) {
      const aniso = anisotropicFalloff(dx, dy, R, 1, 0, 1); // aspect=1
      const circ = falloff(Math.hypot(dx, dy), R);
      expect(aniso).toBeCloseTo(circ, 12);
    }
  });

  it("alonga a influência ao longo do eixo longo (aspect>1)", () => {
    const R = 0.2, ux = 1, uy = 0, aspect = 3;
    // ponto a 0.15 ao LONGO do eixo x: sob anisotropia pesa MAIS que o circular
    const along = anisotropicFalloff(0.15, 0, R, ux, uy, aspect);
    const alongCirc = falloff(0.15, R);
    expect(along).toBeGreaterThan(alongCirc);
    // ponto a 0.15 PERPENDICULAR (em y): peso == circular (o eixo curto não muda)
    const perp = anisotropicFalloff(0, 0.15, R, ux, uy, aspect);
    expect(perp).toBeCloseTo(falloff(0.15, R), 12);
  });

  it("isIsotropic detecta o caso que colapsa no default", () => {
    expect(isIsotropic(1, 1, 0)).toBe(true);
    expect(isIsotropic(1.0000001, 1, 0)).toBe(true);
    expect(isIsotropic(3, 0, 0)).toBe(true); // eixo degenerado
    expect(isIsotropic(3, 1, 0)).toBe(false);
  });
});

describe("shading por profundidade (opt-in)", () => {
  it("amount=0 → fator EXATAMENTE 1 (sem shading, default intocado)", () => {
    for (const [gx, gy] of [[0, 0], [0.3, -0.2], [-0.5, 0.5]]) {
      expect(depthShadeFactor(gx, gy, 0)).toBe(1);
    }
  });

  it("gradiente virado para a luz clareia (>1); virado para longe escurece (<1)", () => {
    // luz em (-0.4,-0.6): gradiente na mesma direção → clareia
    const claro = depthShadeFactor(-0.4, -0.6, 0.3);
    const escuro = depthShadeFactor(0.4, 0.6, 0.3);
    expect(claro).toBeGreaterThan(1);
    expect(escuro).toBeLessThan(1);
    expect(claro - 1).toBeCloseTo(1 - escuro, 6); // simétrico
  });

  it("fator fica limitado (nunca explode nem inverte)", () => {
    const f = depthShadeFactor(999, 999, 0.4);
    expect(f).toBeGreaterThan(0.5);
    expect(f).toBeLessThanOrEqual(1.4 + 1e-9);
  });
});
