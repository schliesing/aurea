import { describe, it, expect } from "vitest";
import { assessConsistency } from "../src/lib/capture-consistency";
import type { FacialMetrics } from "../src/types";

// Builder mínimo: só os campos que o motor de consistência lê importam; o resto é preenchido
// com valores plausíveis para satisfazer o tipo FacialMetrics.
function mk(p: {
  ratio2?: number;
  ratioFifth?: number;
  ratioAlar?: number;
  globalPct?: number;
  combinedPct?: number | undefined;
  desvioMentoMm?: number;
}): FacialMetrics {
  return {
    scale: { mmPerPx: 0.1, interCanthalPx: 320, refMm: 32, refLabel: "intercantal interna" },
    tercos: { t1Px: 100, t2Px: 100, t3Px: 100, ratio1: 1, ratio2: p.ratio2 ?? 1, status: "ideal", nota: "" },
    quintos: {
      largurasPx: [1, 1, 1, 1, 1],
      larguraFacePx: 5,
      larguraOlhoMediaPx: 1,
      ratioFifth: p.ratioFifth ?? 1,
      ratioAlar: p.ratioAlar ?? 1,
      status: "ideal",
      nota: "",
    },
    simetria: {
      globalPct: p.globalPct ?? 0,
      combinedPct: "combinedPct" in p ? p.combinedPct : 0,
      desvioMentoMm: p.desvioMentoMm ?? 0,
      pares: [],
      status: "ideal",
      nota: "",
    },
  };
}

describe("assessConsistency (repetição de capturas — Fase 1)", () => {
  it("com menos de 2 capturas não estima consistência e pede repetir", () => {
    const zero = assessConsistency([]);
    expect(zero.nCapturas).toBe(0);
    expect(zero.indiceRepresentativa).toBe(-1);
    expect(zero.recomendaRepetir).toBe(false);

    const uma = assessConsistency([mk({})]);
    expect(uma.metricas).toHaveLength(0);
    expect(uma.indiceRepresentativa).toBe(0);
    expect(uma.resumo).toMatch(/repita/i);
  });

  it("capturas idênticas → tudo consistente, desvio e amplitude zero, não recomenda repetir", () => {
    const m = mk({ ratio2: 1.02, ratioFifth: 0.98, ratioAlar: 1.0, globalPct: 0.5, desvioMentoMm: 0.3 });
    const r = assessConsistency([m, m, m]);
    expect(r.nCapturas).toBe(3);
    expect(r.nivelGeral).toBe("consistente");
    expect(r.recomendaRepetir).toBe(false);
    for (const met of r.metricas) {
      expect(met.desvio).toBeCloseTo(0, 6);
      expect(met.amplitude).toBeCloseTo(0, 6);
      expect(met.nivel).toBe("consistente");
    }
  });

  it("uma proporção (razão alar) oscilando muito entre fotos vira instável e pede repetir", () => {
    const r = assessConsistency([
      mk({ ratioAlar: 1.0 }),
      mk({ ratioAlar: 1.0 }),
      mk({ ratioAlar: 1.5 }), // +50%
    ]);
    const alar = r.metricas.find((m) => m.key === "ratioAlar")!;
    expect(alar.cvPct).not.toBeNull();
    expect(alar.cvPct!).toBeGreaterThan(12);
    expect(alar.nivel).toBe("instavel");
    expect(r.nivelGeral).toBe("instavel");
    expect(r.recomendaRepetir).toBe(true);
    expect(r.resumo).toMatch(/Razão alar/);
  });

  it("assimetria (deslocamento ~0) é julgada por AMPLITUDE, não por CV que explodiria", () => {
    const r = assessConsistency([
      mk({ desvioMentoMm: 0.1 }),
      mk({ desvioMentoMm: 0.2 }),
      mk({ desvioMentoMm: 3.0 }), // amplitude 2.9mm > limiar instável (2mm)
    ]);
    const mento = r.metricas.find((m) => m.key === "desvioMentoMm")!;
    expect(mento.cvPct).toBeNull(); // deslocamento não usa CV
    expect(mento.amplitude).toBeCloseTo(2.9, 6);
    expect(mento.nivel).toBe("instavel");
    expect(r.recomendaRepetir).toBe(true);
  });

  it("escolhe a captura representativa central e ignora o outlier", () => {
    // duas capturas ~1.0 e uma outlier 2.0: a representativa deve ser uma das centrais (0 ou 1)
    const r = assessConsistency([
      mk({ ratioAlar: 1.0 }),
      mk({ ratioAlar: 1.01 }),
      mk({ ratioAlar: 2.0 }),
    ]);
    expect(r.indiceRepresentativa).not.toBe(2);
    expect([0, 1]).toContain(r.indiceRepresentativa);
  });

  it("proporção estável dentro de 6% fica consistente; entre 6 e 12% fica moderada", () => {
    const consistente = assessConsistency([mk({ ratioFifth: 1.0 }), mk({ ratioFifth: 1.02 })]);
    expect(consistente.metricas.find((m) => m.key === "quintoRatio")!.nivel).toBe("consistente");

    // ~9% de CV amostral entre 1.00 e 1.13
    const moderada = assessConsistency([mk({ ratioFifth: 1.0 }), mk({ ratioFifth: 1.13 })]);
    const met = moderada.metricas.find((m) => m.key === "quintoRatio")!;
    expect(met.nivel).toBe("moderada");
  });

  it("métrica ausente em alguma captura é ignorada (não quebra nem entra no resultado)", () => {
    const r = assessConsistency([
      mk({ combinedPct: 0.5, ratioAlar: 1.0 }),
      mk({ combinedPct: undefined, ratioAlar: 1.0 }), // sem simetria combinada
    ]);
    expect(r.metricas.find((m) => m.key === "simetriaComb")).toBeUndefined();
    expect(r.metricas.find((m) => m.key === "ratioAlar")).toBeDefined();
  });

  it("expõe a mediana como média robusta sugerida", () => {
    const r = assessConsistency([mk({ ratioAlar: 1.0 }), mk({ ratioAlar: 1.2 }), mk({ ratioAlar: 5.0 })]);
    const alar = r.metricas.find((m) => m.key === "ratioAlar")!;
    expect(alar.mediana).toBeCloseTo(1.2, 6); // resistente ao outlier 5.0
    expect(alar.media).toBeGreaterThan(2); // média aritmética é puxada pelo outlier
  });
});
