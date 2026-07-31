// Testes do arrasto propagado pela malha (meshdrag) e do pincel Abrandar (restore) —
// as duas respostas à auditoria de 2026-07-06 ("ponto cria calombo" / "falta restaurar").

import { describe, expect, it, beforeAll } from "vitest";
import { LANDMARKS_MULHER } from "../src/data/landmarks-mulher";
import { registerMeshContext, meshdragWeightAt, nearestLandmarkIndex } from "../src/engine/warp/meshdrag";
import { displacementAt } from "../src/engine/warp/field";
import { gestoDaEdicao, agenteCompativelComGesto, planFromEdits } from "../src/engine/suggest/engine";
import type { GeometricEdit, Landmarks } from "../src/types";

// fixture vem em [xPct, yPct] — normaliza pro formato do engine (mesma conversão dos
// demais testes do repo)
const LMS: Landmarks = LANDMARKS_MULHER.map(([x, y]) => ({ x: x / 100, y: y / 100, z: 0 }));

// âncora de teste: landmark 152 (mento, linha média) — existe na fixture real
const MENTO = 152;

beforeAll(() => {
  registerMeshContext(LMS);
});

describe("meshdrag — propagação geodésica", () => {
  it("peso é ~1 na âncora e decai monotonicamente com a distância", () => {
    const a = LMS[MENTO];
    const w0 = meshdragWeightAt(MENTO, 0.12, a.x, a.y);
    expect(w0).toBeGreaterThan(0.85); // bilinear do grid ≈ 1 na âncora
    const wPerto = meshdragWeightAt(MENTO, 0.12, a.x + 0.03, a.y);
    const wLonge = meshdragWeightAt(MENTO, 0.12, a.x + 0.09, a.y);
    expect(wPerto).toBeGreaterThan(wLonge);
    expect(wPerto).toBeLessThan(w0 + 0.05);
  });

  it("vizinho CONECTADO a ~10mm recebe a maior parte do movimento (fim do 'bico')", () => {
    // com raio de conjunto anatômico (0.12), um ponto a 0.033 norm (~10mm) da âncora
    // precisa acompanhar com peso alto — era ~0.26 no push local com raio de pincel.
    const a = LMS[MENTO];
    const w = meshdragWeightAt(MENTO, 0.12, a.x + 0.033, a.y - 0.01);
    expect(w).toBeGreaterThan(0.55);
  });

  it("fundo da foto (longe do rosto) não acompanha o arrasto", () => {
    expect(meshdragWeightAt(MENTO, 0.16, 0.02, 0.02)).toBeLessThan(0.02);
    expect(meshdragWeightAt(MENTO, 0.16, 0.98, 0.95)).toBeLessThan(0.02);
  });

  it("displacementAt aplica o meshdrag (dx/dy escalados pelo peso)", () => {
    const a = LMS[MENTO];
    const e: GeometricEdit = {
      id: "m1",
      type: "meshdrag",
      anchorIndex: MENTO,
      cx: a.x,
      cy: a.y,
      dx: 0.02,
      dy: 0,
      radius: 0.12,
    };
    const centro = displacementAt([e], a.x, a.y);
    expect(centro.dx).toBeGreaterThan(0.016);
    const longe = displacementAt([e], 0.03, 0.03);
    expect(Math.abs(longe.dx)).toBeLessThan(0.001);
  });

  it("nearestLandmarkIndex acha a âncora de um ponto livre", () => {
    const a = LMS[MENTO];
    expect(nearestLandmarkIndex(LMS, a.x + 0.001, a.y - 0.001)).toBe(MENTO);
  });
});

describe("restore (Abrandar) — atenuação sequencial", () => {
  it("atenua o deslocamento acumulado ANTES dele na pilha", () => {
    const push: GeometricEdit = { id: "p", type: "push", cx: 0.5, cy: 0.5, dx: 0.02, dy: 0, radius: 0.06 };
    const restore: GeometricEdit = { id: "r", type: "restore", cx: 0.5, cy: 0.5, scale: 0.8, radius: 0.06 };
    const sem = displacementAt([push], 0.5, 0.5);
    const com = displacementAt([push, restore], 0.5, 0.5);
    expect(com.dx).toBeCloseTo(sem.dx * 0.2, 4); // 1 − 0.8×falloff(0)=0.2 no centro
  });

  it("NÃO afeta edições posteriores (semântica Photoshop Reconstruct)", () => {
    const restore: GeometricEdit = { id: "r", type: "restore", cx: 0.5, cy: 0.5, scale: 1, radius: 0.06 };
    const push: GeometricEdit = { id: "p", type: "push", cx: 0.5, cy: 0.5, dx: 0.02, dy: 0, radius: 0.06 };
    const d = displacementAt([restore, push], 0.5, 0.5);
    expect(d.dx).toBeCloseTo(0.02, 4);
  });

  it("fora do raio do Abrandar, nada muda", () => {
    const push: GeometricEdit = { id: "p", type: "push", cx: 0.3, cy: 0.3, dx: 0.015, dy: 0, radius: 0.08 };
    const restore: GeometricEdit = { id: "r", type: "restore", cx: 0.7, cy: 0.7, scale: 1, radius: 0.05 };
    const sem = displacementAt([push], 0.3, 0.3);
    const com = displacementAt([push, restore], 0.3, 0.3);
    expect(com.dx).toBeCloseTo(sem.dx, 6);
  });
});

describe("semântica gesto ↔ agente (dose)", () => {
  it("inflar(+) é VOLUME → só ml; reduzir(−) é REDUÇÃO → só U", () => {
    expect(gestoDaEdicao({ type: "inflate", scale: 0.2 })).toBe("volume");
    expect(gestoDaEdicao({ type: "inflate", scale: -0.2 })).toBe("reducao");
    expect(gestoDaEdicao({ type: "push" })).toBe("neutro");
    expect(agenteCompativelComGesto("ml", "volume")).toBe(true);
    expect(agenteCompativelComGesto("U", "volume")).toBe(false);
    expect(agenteCompativelComGesto("U", "reducao")).toBe(true);
    expect(agenteCompativelComGesto("ml", "reducao")).toBe(false);
  });

  it("Inflar na glabela NÃO soma toxina ao plano (bug da auditoria)", () => {
    const enabled: Record<string, boolean> = { "btx-glabela": true };
    const comVolume = planFromEdits(
      [{ regiaoId: "glabela", mag: 0.01, maxNorm: 0.025, gesto: "volume" }],
      enabled,
    );
    expect(comVolume.filter((p) => p.unidade === "U")).toHaveLength(0);
    const comReducao = planFromEdits(
      [{ regiaoId: "glabela", mag: 0.01, maxNorm: 0.025, gesto: "reducao" }],
      enabled,
    );
    expect(comReducao.some((p) => p.unidade === "U")).toBe(true);
  });
});
