import { describe, it, expect } from "vitest";
import type { Landmarks } from "../src/types";
import { interpolateZ } from "../src/engine/warp/depth";
import { LANDMARKS_MULHER } from "../src/data/landmarks-mulher";

// A fixture LANDMARKS_MULHER só tem (x,y) (extraída antes de o app usar z). Para testar a
// interpolação com uma nuvem de pontos realista (mesmo x,y da foto real), sintetizamos um
// z plausível: maçã do rosto/nariz mais "pra frente" (z mais negativo, convenção MediaPipe:
// menor = mais perto da câmera), sulcos/cantos mais "pra trás". Isso é só fixture de teste —
// não altera o app (que usa o z real vindo do MediaPipe em runtime).
const lms: Landmarks = LANDMARKS_MULHER.map(([xPct, yPct], i) => {
  const x = xPct / 100;
  const y = yPct / 100;
  const dxCenter = x - 0.5;
  const dyCenter = y - 0.5;
  const distFromCenter = Math.hypot(dxCenter, dyCenter);
  // relevo sintético suave: mais perto do centro do rosto → mais "saliente" (z mais negativo)
  const z = -0.05 * (1 - distFromCenter) + 0.001 * (i % 7);
  return { x, y, z };
});

describe("interpolateZ (IDW sobre z do MediaPipe)", () => {
  it("interpolar exatamente na posição de um landmark devolve ~o z dele", () => {
    const idx = 10;
    const target = lms[idx];
    const z = interpolateZ(lms, target.x, target.y);
    expect(z).toBeCloseTo(target.z, 3);
  });

  it("interpolar longe da nuvem de pontos devolve algo finito (não NaN/infinito)", () => {
    const z = interpolateZ(lms, 5, 5);
    expect(Number.isFinite(z)).toBe(true);
    expect(Number.isNaN(z)).toBe(false);
  });

  it("é contínua: pontos próximos devolvem z próximos", () => {
    const a = interpolateZ(lms, 0.5, 0.5);
    const b = interpolateZ(lms, 0.501, 0.501);
    expect(Math.abs(a - b)).toBeLessThan(0.01);
  });

  it("lista vazia de landmarks devolve 0 (sem NaN)", () => {
    expect(interpolateZ([], 0.5, 0.5)).toBe(0);
  });

  it("k maior que o número de landmarks disponíveis não quebra", () => {
    const poucos: Landmarks = [
      { x: 0.4, y: 0.4, z: -0.02 },
      { x: 0.6, y: 0.6, z: 0.02 },
    ];
    const z = interpolateZ(poucos, 0.5, 0.5, 8);
    expect(Number.isFinite(z)).toBe(true);
  });

  it("respeita a ordenação relativa: ponto perto de uma região saliente fica mais negativo que perto de uma região recuada", () => {
    const centro = interpolateZ(lms, 0.5, 0.5); // perto do centro do rosto (mais saliente)
    const borda = interpolateZ(lms, 0.5, 0.98); // perto da borda inferior (mais recuado)
    expect(centro).toBeLessThan(borda);
  });
});
