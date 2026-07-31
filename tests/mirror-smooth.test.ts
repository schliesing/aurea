import { describe, it, expect } from "vitest";
import {
  mirrorSmoothStroke, distanciaMediaAoEixo, shouldMirrorSmoothing, type AxisPx,
} from "../src/engine/warp/mirror-smooth";
import type { SmoothStroke } from "../src/types";

const W = 1000, H = 1333;
// eixo médio vertical no centro da imagem (x = 500 px), de cima a baixo
const axis: AxisPx = { a: { x: 500, y: 0 }, b: { x: 500, y: 1333 } };

function stroke(path: Array<{ x: number; y: number }>): SmoothStroke {
  return { id: "s1", type: "smooth", path, radiusNorm: 0.08, intensity: 0.5 };
}

describe("mirrorSmoothStroke — reflexão do traço de suavização", () => {
  it("reflete cada ponto sobre o eixo médio (x → 1-x para eixo central)", () => {
    const s = stroke([{ x: 0.30, y: 0.40 }, { x: 0.35, y: 0.55 }]);
    const m = mirrorSmoothStroke(s, axis, W, H, "s2");
    // eixo em x=500px = 0.5 normalizado → reflexão: x' = 1 - x, y inalterado
    expect(m.path[0].x).toBeCloseTo(0.70, 6);
    expect(m.path[0].y).toBeCloseTo(0.40, 6);
    expect(m.path[1].x).toBeCloseTo(0.65, 6);
    expect(m.path[1].y).toBeCloseTo(0.55, 6);
  });

  it("preserva raio e intensidade (mesma proporção estrutural) e o novo id", () => {
    const s = stroke([{ x: 0.3, y: 0.4 }]);
    const m = mirrorSmoothStroke(s, axis, W, H, "s2");
    expect(m.radiusNorm).toBe(s.radiusNorm);
    expect(m.intensity).toBe(s.intensity);
    expect(m.id).toBe("s2");
    expect(m.type).toBe("smooth");
  });

  it("é uma involução: espelhar duas vezes volta ao traço original", () => {
    const s = stroke([{ x: 0.22, y: 0.33 }, { x: 0.41, y: 0.6 }, { x: 0.18, y: 0.72 }]);
    const m = mirrorSmoothStroke(s, axis, W, H, "s2");
    const back = mirrorSmoothStroke(m, axis, W, H, "s3");
    for (let i = 0; i < s.path.length; i++) {
      expect(back.path[i].x).toBeCloseTo(s.path[i].x, 6);
      expect(back.path[i].y).toBeCloseTo(s.path[i].y, 6);
    }
  });

  it("não muta a entrada (pureza)", () => {
    const original = stroke([{ x: 0.3, y: 0.4 }]);
    const snapshot = JSON.stringify(original);
    mirrorSmoothStroke(original, axis, W, H, "s2");
    expect(JSON.stringify(original)).toBe(snapshot);
  });

  it("funciona com eixo INCLINADO (canting): reflexão preserva a distância ao eixo", () => {
    const inclinado: AxisPx = { a: { x: 480, y: 0 }, b: { x: 520, y: 1333 } };
    const s = stroke([{ x: 0.30, y: 0.40 }]);
    const m = mirrorSmoothStroke(s, inclinado, W, H, "s2");
    const d0 = distanciaMediaAoEixo(s, inclinado, W, H);
    const d1 = distanciaMediaAoEixo(m, inclinado, W, H);
    expect(d1).toBeCloseTo(d0, 4); // reflexão é isometria: mesma distância ao eixo
  });
});

describe("distanciaMediaAoEixo", () => {
  it("traço no centro tem distância ~0; traço lateral tem distância >0", () => {
    const centro = stroke([{ x: 0.5, y: 0.5 }]);
    const lateral = stroke([{ x: 0.2, y: 0.5 }]);
    expect(distanciaMediaAoEixo(centro, axis, W, H)).toBeLessThan(1);
    expect(distanciaMediaAoEixo(lateral, axis, W, H)).toBeGreaterThan(100);
  });
});

describe("shouldMirrorSmoothing — dependente do modo", () => {
  it("Modo 1 (harmonização) espelha por padrão; Modo 2 (realce) não", () => {
    expect(shouldMirrorSmoothing("harmonizacao")).toBe(true);
    expect(shouldMirrorSmoothing("realce")).toBe(false);
  });

  it("a escolha explícita do profissional (forcar) sobrepõe o padrão do modo", () => {
    expect(shouldMirrorSmoothing("realce", true)).toBe(true);
    expect(shouldMirrorSmoothing("harmonizacao", false)).toBe(false);
  });
});
