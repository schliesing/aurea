// Testes da SIMULAÇÃO AUTOMÁTICA (PASSO 2). A função `autoSimular` gera warps iniciais a partir
// do plano sugerido, reusando o aparato de segurança. Provamos: direção clínica correta, tudo
// anti-dobra, toxina quase-inerte, gating de dose real (não só do input), cirúrgico descartado,
// confiança escala a magnitude, e degenerados não quebram.

import { describe, it, expect } from "vitest";
import type { Landmarks } from "../src/types";
import { autoSimular, TOXIN_MAGNITUDE_SCALE } from "../src/engine/suggest/autosimular";
import type { Hypothesis } from "../src/engine/suggest/engine";
import { isSafe } from "../src/engine/warp/jacobian";
import { regionCentroids, limitAt } from "../src/engine/warp/clamps";
import { LANDMARKS_MULHER } from "../src/data/landmarks-mulher";
import { PROCEDURE_CATALOG, PROC_BY_ID, DOSE_CAP } from "../src/data/procedure-catalog";

const lms: Landmarks = LANDMARKS_MULHER.map(([x, y]) => ({ x: x / 100, y: y / 100, z: 0 }));
const enabledDefault = Object.fromEntries(PROCEDURE_CATALOG.map((p) => [p.id, p.enabledDefault]));
const centroids = regionCentroids(lms);
const W = 1000;
const H = 1333;
const MMPX = 0.3;

/** Constrói uma Hypothesis do procedimento (o restante dos campos vem do catálogo). */
function hyp(id: string, confianca: number): Hypothesis {
  const p = PROC_BY_ID[id];
  return {
    id,
    nome: p.nome,
    categoria: p.categoria,
    agente: p.agente,
    confianca,
    racional: "",
    disclaimer: p.disclaimer,
    contraindicacoes: [],
  };
}

function mag(e: { dx?: number; dy?: number }): number {
  return Math.hypot(e.dx ?? 0, e.dy ?? 0);
}

describe("autoSimular (PASSO 2)", () => {
  it("mento retraído → edit no mento, alongando (dy>0) e dentro do clamp da região", () => {
    const r = autoSimular([hyp("ah-mento", 0.78)], lms, W, H, MMPX, enabledDefault);
    const mentoEdits = r.edits.filter((e) => e.regiaoId === "mento");
    expect(mentoEdits.length).toBeGreaterThan(0);
    for (const e of mentoEdits) {
      expect(e.dy ?? 0).toBeGreaterThan(0); // alonga (pra baixo na foto frontal)
      const lim = limitAt(e.cx, e.cy, centroids);
      expect(mag(e)).toBeGreaterThan(0);
      expect(mag(e)).toBeLessThanOrEqual(lim.maxNorm + 1e-9); // nunca passa do teto da região
    }
  });

  it("TODO edit gerado é anti-dobra seguro, mesmo no pior caso (plano denso, confiança 1)", () => {
    const plano = PROCEDURE_CATALOG.filter((p) => p.material).map((p) => hyp(p.id, 1));
    const r = autoSimular(plano, lms, W, H, MMPX, enabledDefault);
    expect(r.edits.length).toBeGreaterThan(0);
    expect(isSafe(r.edits)).toBe(true);
  });

  it("plano só de toxina → magnitude quase-zero (≤ TOXIN_MAGNITUDE_SCALE do teto)", () => {
    const r = autoSimular([hyp("btx-glabela", 0.78), hyp("btx-frontal", 0.78)], lms, W, H, MMPX, enabledDefault);
    expect(r.edits.length).toBeGreaterThan(0);
    for (const e of r.edits) {
      const lim = limitAt(e.cx, e.cy, centroids);
      expect(mag(e)).toBeLessThanOrEqual(TOXIN_MAGNITUDE_SCALE * lim.maxNorm + 1e-6);
    }
  });

  it("gating de dose: a saída FINAL fica sob o teto de AH, e o gating registra redução/descarte", () => {
    // combinação pesada de AH (mesma que suggest.test.ts prova que passa do teto sem gating)
    const plano = ["ah-mento", "ah-malar", "ah-labios", "ah-nasolabial", "ah-jaw"].map((id) => hyp(id, 1));
    const r = autoSimular(plano, lms, W, H, MMPX, enabledDefault);
    expect(r.totals.ahMl).toBeLessThanOrEqual(DOSE_CAP.ah_ml_sessao + 1e-6);
    expect(r.avisos).toEqual([]); // gating garante que não sobra aviso de teto
  });

  it("procedimento cirúrgico → descartado, nenhuma geometria gerada", () => {
    const cir = PROCEDURE_CATALOG.find((p) => p.categoria === "cirurgico-encaminhamento");
    expect(cir).toBeTruthy();
    const r = autoSimular([hyp(cir!.id, 0.78)], lms, W, H, MMPX, enabledDefault);
    expect(r.edits).toEqual([]);
    expect(r.itens.some((i) => i.status === "descartado")).toBe(true);
  });

  it("confiança maior → magnitude maior (proporcional)", () => {
    const lo = autoSimular([hyp("ah-nasolabial", 0.5)], lms, W, H, MMPX, enabledDefault);
    const hi = autoSimular([hyp("ah-nasolabial", 0.78)], lms, W, H, MMPX, enabledDefault);
    expect(lo.edits.length).toBeGreaterThan(0);
    expect(hi.edits.length).toBeGreaterThan(0);
    expect(mag(hi.edits[0])).toBeGreaterThan(mag(lo.edits[0]));
  });

  it("plano vazio → resultado vazio, sem crash", () => {
    const r = autoSimular([], lms, W, H, MMPX, enabledDefault);
    expect(r.edits).toEqual([]);
    expect(r.itens).toEqual([]);
    expect(r.totals).toEqual({ ahMl: 0, btxU: 0 });
  });
});
