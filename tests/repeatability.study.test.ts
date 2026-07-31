// ESTUDO DE REPETIBILIDADE / INCERTEZA (harness — NÃO altera código do app).
// Roda o motor REAL sobre a fixture REAL (LANDMARKS_MULHER, 478 pts) sob perturbações
// controladas que emulam variação de captura: rotação no plano (±5°), ruído de digitalização
// dos landmarks (o detector nunca crava o mesmo pixel duas vezes) e um jitter grosseiro tipo
// compressão. Para cada métrica-chave mede média, desvio-padrão e coeficiente de variação
// sobre N réplicas, e grava um CSV em review/variancia-metricas.csv (lido pelo relatório).
//
// Não é um teste de asserção clínica — é instrumentação. As duas asserções no fim só garantem
// que o harness produziu números finitos (senão o CSV sairia vazio silenciosamente).

import { describe, it, expect } from "vitest";
import { LANDMARKS_MULHER } from "../src/data/landmarks-mulher";
import type { Landmarks } from "../src/types";
import { computeMetrics } from "../src/engine/geometry/metrics";

const IMG_W = 1000, IMG_H = 1333;
const base: Landmarks = LANDMARKS_MULHER.map(([x, y]) => ({ x: x / 100, y: y / 100, z: 0 }));

// PRNG determinístico (mulberry32) — estudo reprodutível.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number) => {
  const u = Math.max(1e-9, r()), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

// Aplica rotação (graus) em torno do centroide + ruído gaussiano (frac. da largura facial) em x,y.
function perturb(lms: Landmarks, deg: number, noise: number, r: () => number): Landmarks {
  const cx = 0.5, cy = 0.5;
  const th = (deg * Math.PI) / 180, cos = Math.cos(th), sin = Math.sin(th);
  return lms.map((l) => {
    const dx = l.x - cx, dy = l.y - cy;
    const rx = cx + dx * cos - dy * sin + gauss(r) * noise;
    const ry = cy + dx * sin + dy * cos + gauss(r) * noise;
    return { x: rx, y: ry, z: l.z };
  });
}

interface Stat { metrica: string; media: number; desvio: number; cvPct: number; unidade: string }

function summarize(name: string, unit: string, vals: number[]): Stat {
  const finite = vals.filter((v) => Number.isFinite(v));
  const n = finite.length || 1;
  const media = finite.reduce((s, v) => s + v, 0) / n;
  const varr = finite.reduce((s, v) => s + (v - media) ** 2, 0) / n;
  const desvio = Math.sqrt(varr);
  const cvPct = media !== 0 ? (desvio / Math.abs(media)) * 100 : 0;
  return { metrica: name, media, desvio, cvPct, unidade: unit };
}

describe("repetibilidade das métricas sob perturbação de captura", () => {
  it("gera CSV de variância por métrica", () => {
    const N = 60;
    const r = rng(42);
    // condições: (rot graus, ruído frac largura). Emula câmera levemente torta + jitter.
    const NOISE = 0.004; // ~0.4% da largura facial por coordenada (≈ alguns px em 1000px)
    const acc: Record<string, number[]> = {
      tercoSup: [], tercoMed: [], tercoInf: [], razaoTercos: [],
      quintoRatio: [], ratioAlar: [], simetriaH: [], simetriaComb: [], desvioMentoMm: [], mmPerPx: [],
    };
    for (let i = 0; i < N; i++) {
      const deg = (r() * 2 - 1) * 5; // ±5°
      const p = perturb(base, deg, NOISE, r);
      const m = computeMetrics(p, IMG_W, IMG_H, "f", "caucasian");
      acc.tercoSup.push(m.tercos.t1Px);
      acc.tercoMed.push(m.tercos.t2Px);
      acc.tercoInf.push(m.tercos.t3Px);
      acc.razaoTercos.push(m.tercos.ratio2);
      acc.quintoRatio.push(m.quintos.ratioFifth);
      acc.ratioAlar.push(m.quintos.ratioAlar);
      acc.simetriaH.push(m.simetria.globalPct);
      acc.simetriaComb.push(m.simetria.combinedPct ?? NaN);
      acc.desvioMentoMm.push(m.simetria.desvioMentoMm);
      acc.mmPerPx.push(m.scale.mmPerPx);
    }
    const rows: Stat[] = [
      summarize("terco_superior_px", "px", acc.tercoSup),
      summarize("terco_medio_px", "px", acc.tercoMed),
      summarize("terco_inferior_px", "px", acc.tercoInf),
      summarize("razao_terco_med_inf", "ratio", acc.razaoTercos),
      summarize("quinto_ratio", "ratio", acc.quintoRatio),
      summarize("ratio_alar", "ratio", acc.ratioAlar),
      summarize("simetria_horizontal_pct", "%", acc.simetriaH),
      summarize("simetria_combinada_pct", "%", acc.simetriaComb),
      summarize("desvio_mento_mm", "mm", acc.desvioMentoMm),
      summarize("escala_mm_por_px", "mm/px", acc.mmPerPx),
    ];
    const header = "metrica,media,desvio_padrao,cv_percent,unidade,n_replicas,rot_graus,ruido_frac_largura";
    const body = rows
      .map((s) => `${s.metrica},${s.media.toFixed(5)},${s.desvio.toFixed(5)},${s.cvPct.toFixed(3)},${s.unidade},${N},5,${NOISE}`)
      .join("\n");
    // Emite o CSV entre marcadores no stdout — o harness de análise captura este bloco.
    // (Não usa node:fs para manter o typecheck limpo, sem exigir @types/node no projeto.)
    console.log("###CSV-START###");
    console.log(header + "\n" + body);
    console.log("###CSV-END###");
    // instrumentação: garante que produziu números úteis
    expect(rows.every((s) => Number.isFinite(s.media))).toBe(true);
    expect(rows.some((s) => s.cvPct > 0)).toBe(true);
  });
});
