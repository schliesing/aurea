import { describe, it, expect } from "vitest";
import type { Landmarks, SmoothStroke, WarpEdit } from "../src/types";
import { falloff, displacementAt, applyFieldToLandmarks, regionGate } from "../src/engine/warp/field";
import { regionCentroids, limitAt, clampVec } from "../src/engine/warp/clamps";
import { jacobianDet, minJacobian, safeEdit, isSafe, J_MIN } from "../src/engine/warp/jacobian";
import { dosePlanFromEdits, editMagnitude } from "../src/engine/warp/plan";
import { clampSmoothParams, SMOOTH_MAX_RADIUS_NORM, SMOOTH_MAX_INTENSITY } from "../src/engine/warp/beauty";
import { LANDMARKS_MULHER } from "../src/data/landmarks-mulher";
import { PROCEDURE_CATALOG } from "../src/data/procedure-catalog";

const lms: Landmarks = LANDMARKS_MULHER.map(([x, y]) => ({ x: x / 100, y: y / 100, z: 0 }));
const enabledDefault = Object.fromEntries(PROCEDURE_CATALOG.map((p) => [p.id, p.enabledDefault]));

describe("falloff cosseno", () => {
  it("vale 1 no centro e 0 na borda do raio", () => {
    expect(falloff(0, 0.2)).toBeCloseTo(1, 5);
    expect(falloff(0.2, 0.2)).toBeCloseTo(0, 5);
    expect(falloff(0.1, 0.2)).toBeCloseTo(0.5, 5);
  });
});

describe("campo de deformação", () => {
  const push: WarpEdit = { id: "1", type: "push", cx: 0.5, cy: 0.5, dx: 0.1, dy: 0, radius: 0.2 };

  it("push desloca o centro pelo delta e zera fora do raio", () => {
    expect(displacementAt([push], 0.5, 0.5).dx).toBeCloseTo(0.1, 5);
    expect(displacementAt([push], 0.8, 0.5).dx).toBeCloseTo(0, 5); // d=0.3 > raio
  });

  it("inflate empurra os pontos radialmente para fora", () => {
    const inflate: WarpEdit = { id: "2", type: "inflate", cx: 0.5, cy: 0.5, scale: 0.3, radius: 0.3 };
    const d = displacementAt([inflate], 0.6, 0.5); // à direita do centro → empurra +x
    expect(d.dx).toBeGreaterThan(0);
  });

  it("applyFieldToLandmarks move o ponto no centro e preserva os distantes", () => {
    const center: Landmarks = [{ x: 0.5, y: 0.5, z: 0 }, { x: 0.95, y: 0.95, z: 0 }];
    const out = applyFieldToLandmarks(center, [push]);
    expect(out[0].x).toBeCloseTo(0.6, 5);
    expect(out[1].x).toBeCloseTo(0.95, 5); // longe → intacto
  });
});

describe("limites por região", () => {
  const cents = regionCentroids(lms);

  it("retorna um limite finito e plausível e o nome da região", () => {
    const l = limitAt(0.5, 0.58, cents); // perto dos lábios
    expect(l.maxNorm).toBeGreaterThan(0);
    expect(l.maxNorm).toBeLessThanOrEqual(0.1);
    expect(typeof l.regiao).toBe("string");
    expect(l.regiao.length).toBeGreaterThan(0);
  });

  it("olho tem limite menor que o mento", () => {
    const olho = limitAt(lms[33].x, lms[33].y, cents);
    const mento = limitAt(lms[152].x, lms[152].y, cents);
    expect(olho.maxNorm).toBeLessThan(mento.maxNorm);
  });

  it("clampVec limita a magnitude", () => {
    const c = clampVec(0.1, 0, 0.05);
    expect(Math.hypot(c.dx, c.dy)).toBeCloseTo(0.05, 5);
  });
});

describe("máscara por região (gating)", () => {
  const cents = [
    { id: "labios", x: 0.5, y: 0.6 },
    { id: "mento", x: 0.5, y: 0.8 },
  ];
  const edit: WarpEdit = { id: "g", type: "push", cx: 0.5, cy: 0.6, dx: 0.05, dy: 0, radius: 0.3, regiaoId: "labios" };

  it("sem centroides → comportamento idêntico (gating desligado)", () => {
    const a = displacementAt([edit], 0.5, 0.75);
    const b = displacementAt([edit], 0.5, 0.75, undefined);
    expect(a.dx).toBeCloseTo(b.dx, 9);
  });

  it("o gating REDUZ o deslocamento ao cruzar para a região vizinha", () => {
    const semGate = displacementAt([edit], 0.5, 0.78).dx; // perto do mento (vizinha)
    const comGate = displacementAt([edit], 0.5, 0.78, cents).dx;
    expect(comGate).toBeLessThan(semGate);
    expect(comGate).toBeGreaterThanOrEqual(0);
  });

  it("regionGate ~1 no centro da própria região e ~0 dentro da vizinha", () => {
    expect(regionGate(0.5, 0.6, "labios", cents)).toBeGreaterThan(0.9);
    expect(regionGate(0.5, 0.8, "labios", cents)).toBeLessThan(0.1);
  });

  it("edição SEM regiaoId ignora o gating mesmo com centroides", () => {
    const semId: WarpEdit = { id: "n", type: "push", cx: 0.5, cy: 0.6, dx: 0.05, dy: 0, radius: 0.3 };
    const a = displacementAt([semId], 0.5, 0.78).dx;
    const b = displacementAt([semId], 0.5, 0.78, cents).dx;
    expect(a).toBeCloseTo(b, 9);
  });
});

describe("anti-dobra de malha (jacobiano)", () => {
  it("campo nulo → determinante 1 (sem deformação)", () => {
    expect(jacobianDet([], 0.5, 0.5)).toBeCloseTo(1, 3);
  });

  it("push suave mantém o determinante positivo e perto de 1", () => {
    const suave: WarpEdit = { id: "s", type: "push", cx: 0.5, cy: 0.5, dx: 0.01, dy: 0, radius: 0.25 };
    expect(minJacobian([suave])).toBeGreaterThan(J_MIN);
    expect(isSafe([suave])).toBe(true);
  });

  it("push exagerado num raio pequeno DOBRA a malha (det ≤ 0)", () => {
    const exagero: WarpEdit = { id: "x", type: "push", cx: 0.5, cy: 0.5, dx: 0.25, dy: 0, radius: 0.12 };
    expect(minJacobian([exagero])).toBeLessThan(0); // sem guarda, inverte
  });

  it("safeEdit reduz o exagero até a malha não dobrar mais", () => {
    const exagero: WarpEdit = { id: "x", type: "push", cx: 0.5, cy: 0.5, dx: 0.25, dy: 0, radius: 0.12 };
    const seguro = safeEdit([], exagero);
    expect(isSafe([seguro])).toBe(true);
    expect(Math.abs(seguro.dx!)).toBeLessThan(Math.abs(exagero.dx!)); // foi reduzido
  });

  it("safeEdit não toca uma edição que já é segura", () => {
    const ok: WarpEdit = { id: "ok", type: "push", cx: 0.5, cy: 0.5, dx: 0.012, dy: 0, radius: 0.3 };
    expect(safeEdit([], ok).dx).toBeCloseTo(ok.dx!, 6);
  });

  it("considera o EMPILHAMENTO: commits sucessivos no mesmo ponto seguem seguros", () => {
    // simula o fluxo real: cada edição é passada por safeEdit no commit, sobre as anteriores.
    const raw: WarpEdit[] = [0, 1, 2].map((i) => ({
      id: `s${i}`, type: "push", cx: 0.5, cy: 0.5, dx: 0.05, dy: 0, radius: 0.12,
    }));
    const committed: WarpEdit[] = [];
    for (const e of raw) committed.push(safeEdit(committed, e));
    expect(isSafe(committed)).toBe(true); // empilhar 3 pushes no mesmo ponto não dobra
  });
});

describe("dosePlanFromEdits — janela de toxina de 90 dias (priorBtxU)", () => {
  const centroids = regionCentroids(lms);
  const glabela = centroids.find((c) => c.id === "glabela")!;
  const edit: WarpEdit = { id: "btx1", type: "push", cx: glabela.x, cy: glabela.y, dx: 0.02, dy: 0, radius: 0.03 };

  it("priorBtxU não muda os totais desta sessão, só os avisos", () => {
    const semPrior = dosePlanFromEdits([edit], lms, enabledDefault);
    const comPrior = dosePlanFromEdits([edit], lms, enabledDefault, 390);
    expect(semPrior.totals.btxU).toBeGreaterThan(0);
    expect(comPrior.totals.btxU).toBe(semPrior.totals.btxU);
  });

  it("sem prior, dentro do teto → sem aviso; com prior alto, estoura os 400U/90d → avisa", () => {
    const semPrior = dosePlanFromEdits([edit], lms, enabledDefault);
    expect(semPrior.avisos).toHaveLength(0);
    const comPrior = dosePlanFromEdits([edit], lms, enabledDefault, 390);
    expect(comPrior.avisos.some((w) => /90 dias/.test(w))).toBe(true);
  });
});

describe("pincel de suavizar — traço de pixel é um no-op geométrico", () => {
  const stroke: SmoothStroke = {
    id: "sm1",
    type: "smooth",
    path: [{ x: 0.5, y: 0.5 }, { x: 0.52, y: 0.5 }],
    radiusNorm: 0.08,
    intensity: 0.5,
  };

  it("displacementAt ignora entradas smooth — desloca 0", () => {
    const d = displacementAt([stroke], 0.5, 0.5);
    expect(d.dx).toBe(0);
    expect(d.dy).toBe(0);
  });

  it("um traço smooth misturado com edits geométricos não muda o campo", () => {
    const push: WarpEdit = { id: "p1", type: "push", cx: 0.5, cy: 0.5, dx: 0.05, dy: 0, radius: 0.2 };
    const semSmooth = displacementAt([push], 0.5, 0.5);
    const comSmooth = displacementAt([push, stroke], 0.5, 0.5);
    expect(comSmooth.dx).toBeCloseTo(semSmooth.dx, 9);
    expect(comSmooth.dy).toBeCloseTo(semSmooth.dy, 9);
  });

  it("jacobianDet/minJacobian não são afetados por entradas smooth (det=1, sem dobra)", () => {
    expect(jacobianDet([stroke], 0.5, 0.5)).toBeCloseTo(1, 5);
    expect(minJacobian([stroke])).toBe(1); // sem edição geométrica → sem risco de dobra
    expect(isSafe([stroke])).toBe(true);
  });

  it("safeEdit passa um traço smooth intacto (não tem magnitude geométrica pra reduzir)", () => {
    expect(safeEdit([], stroke)).toEqual(stroke);
  });

  it("editMagnitude de um traço smooth é 0 (não participa do readout de deslocamento)", () => {
    expect(editMagnitude(stroke)).toBe(0);
  });

  it("dosePlanFromEdits ignora traços smooth — não é procedimento nem dose", () => {
    const plano = dosePlanFromEdits([stroke], lms, enabledDefault);
    expect(plano.itens).toHaveLength(0);
    expect(plano.totals).toEqual({ ahMl: 0, btxU: 0 });
  });
});

describe("clampSmoothParams — teto de plausibilidade (nunca 100% liso)", () => {
  it("clampa o raio ao teto mesmo se pedirem mais", () => {
    const p = clampSmoothParams(999, 1, 1000);
    expect(p.radiusPx).toBeCloseTo(SMOOTH_MAX_RADIUS_NORM * 1000, 5);
  });

  it("clampa a intensidade ao teto (nunca 100%)", () => {
    const p = clampSmoothParams(0.05, 5, 1000);
    expect(p.intensity).toBeLessThanOrEqual(SMOOTH_MAX_INTENSITY);
  });

  it("raio menor → blur proporcionalmente menor (nunca constante)", () => {
    const pequeno = clampSmoothParams(0.02, 0.5, 1000);
    const grande = clampSmoothParams(SMOOTH_MAX_RADIUS_NORM, 0.5, 1000);
    expect(pequeno.blurPx).toBeLessThan(grande.blurPx);
  });

  it("nunca produz raio/blur negativos mesmo com entrada negativa", () => {
    const p = clampSmoothParams(-1, -1, 1000);
    expect(p.radiusPx).toBeGreaterThan(0);
    expect(p.intensity).toBeGreaterThanOrEqual(0);
  });
});
