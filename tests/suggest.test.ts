import { describe, it, expect } from "vitest";
import type { Landmarks } from "../src/types";
import { LANDMARKS_MULHER } from "../src/data/landmarks-mulher";
import { computeMetrics } from "../src/engine/geometry/metrics";
import { computeFidelity } from "../src/engine/suggest/fidelity";
import {
  suggestForRegion,
  hypothesesFromMetrics,
  planFromEdits,
  doseTotals,
  doseWarnings,
  toxinaNaJanela,
} from "../src/engine/suggest/engine";
import { PROCEDURE_CATALOG, DOSE_CAP, CONTRAINDICACOES } from "../src/data/procedure-catalog";

const DIA = 24 * 60 * 60 * 1000;

const enabledDefault = Object.fromEntries(PROCEDURE_CATALOG.map((p) => [p.id, p.enabledDefault]));
const lms: Landmarks = LANDMARKS_MULHER.map(([x, y]) => ({ x: x / 100, y: y / 100, z: 0 }));

describe("fidedignidade", () => {
  it("deslocamento pequeno → teto (85)", () => {
    expect(computeFidelity(0.02, 0.07).valor).toBe(85);
  });
  it("perto do limite → cai", () => {
    expect(computeFidelity(0.066, 0.07).valor).toBeLessThan(85);
  });
  it("acima do limite → BLOCKED", () => {
    expect(computeFidelity(0.09, 0.07).tier).toBe("BLOCKED");
  });
  it("nunca passa de 85", () => {
    expect(computeFidelity(0.0001, 0.07).valor).toBeLessThanOrEqual(85);
  });
});

describe("suggestForRegion", () => {
  it("mento habilitado → sugere preenchimento de mento com material em ml", () => {
    const s = suggestForRegion("mento", 0.04, 0.07, 5, "Mento (queixo)", enabledDefault);
    const ah = s.find((x) => x.id === "ah-mento");
    expect(ah).toBeTruthy();
    expect(ah!.materialTexto).toMatch(/ml/);
    expect(ah!.fidelidade).toBeGreaterThan(0);
  });
  it("não sugere o que está desligado (cirúrgico off por padrão)", () => {
    const s = suggestForRegion("mento", 0.04, 0.07, 5, "Mento (queixo)", enabledDefault);
    expect(s.find((x) => x.id === "cir-mento")).toBeFalsy();
  });
  it("região sem nada habilitado → vazio", () => {
    const allOff: Record<string, boolean> = {};
    expect(suggestForRegion("mento", 0.04, 0.07, 5, "Mento", allOff)).toHaveLength(0);
  });
  it("sugestão de toxina vem com as contraindicações do agente (ex.: gestação)", () => {
    const s = suggestForRegion("glabela", 0.02, 0.03, 3, "Glabela", enabledDefault);
    const btx = s.find((x) => x.id === "btx-glabela");
    expect(btx).toBeTruthy();
    expect(btx!.contraindicacoes).toEqual(CONTRAINDICACOES["Toxina botulínica"]);
    expect(btx!.contraindicacoes.some((c) => /[Gg]esta/.test(c))).toBe(true);
  });
});

describe("hypothesesFromMetrics", () => {
  it("rosto com terços fora gera hipóteses dos procedimentos habilitados", () => {
    const m = computeMetrics(lms, 1000, 1333, "f");
    expect(m.tercos.status).not.toBe("ideal"); // a fixture tem ratio1 0.48
    const hips = hypothesesFromMetrics(m, null, enabledDefault);
    expect(hips.length).toBeGreaterThan(0);
    expect(hips[0].confianca).toBeGreaterThan(0);
  });
  it("nada habilitado → sem hipóteses", () => {
    const m = computeMetrics(lms, 1000, 1333, "f");
    expect(hypothesesFromMetrics(m, null, {})).toHaveLength(0);
  });
  it("hipóteses também vêm com as contraindicações do agente preenchidas", () => {
    const m = computeMetrics(lms, 1000, 1333, "f");
    const hips = hypothesesFromMetrics(m, null, enabledDefault);
    expect(hips.length).toBeGreaterThan(0);
    for (const h of hips) {
      expect(h.contraindicacoes).toEqual(CONTRAINDICACOES[h.agente as keyof typeof CONTRAINDICACOES]);
    }
  });
});

describe("teto de dose somada", () => {
  it("soma o AH (ml) das regiões editadas e dobra os procedimentos por lado", () => {
    // malar é porLado (típico 1.5 ml → 3 ml total no máximo); mento até 3 ml
    const plan = planFromEdits(
      [
        { regiaoId: "mento", mag: 0.07, maxNorm: 0.07 }, // ratio 1 → max 3 ml
        { regiaoId: "malar", mag: 0.045, maxNorm: 0.045 }, // ratio 1 → 2 ml * 2 lados = 4 ml
      ],
      enabledDefault,
    );
    const t = doseTotals(plan);
    expect(t.ahMl).toBeCloseTo(7, 1); // 3 + 4
  });

  it("dispara aviso quando o AH somado passa do teto da sessão", () => {
    const plan = planFromEdits(
      [
        { regiaoId: "mento", mag: 0.07, maxNorm: 0.07 },
        { regiaoId: "malar", mag: 0.045, maxNorm: 0.045 },
        { regiaoId: "labios", mag: 0.04, maxNorm: 0.04 },
      ],
      enabledDefault,
    );
    const t = doseTotals(plan);
    expect(t.ahMl).toBeGreaterThan(DOSE_CAP.ah_ml_sessao);
    expect(doseWarnings(t).some((w) => /ml\/sessão/.test(w))).toBe(true);
  });

  it("plano dentro do teto → sem avisos", () => {
    const plan = planFromEdits([{ regiaoId: "labios", mag: 0.02, maxNorm: 0.04 }], enabledDefault);
    expect(doseWarnings(doseTotals(plan))).toHaveLength(0);
  });

  it("janela móvel: soma só a toxina dos últimos 90 dias", () => {
    const agora = 100 * DIA;
    const sess = [
      { criadoEm: agora - 10 * DIA, btxU: 50 }, // dentro
      { criadoEm: agora - 95 * DIA, btxU: 80 }, // fora da janela
    ];
    expect(toxinaNaJanela(sess, agora, 90)).toBe(50);
  });

  it("doseWarnings soma a toxina já aplicada na janela ao avaliar o teto de 90 dias", () => {
    const t = { ahMl: 0, btxU: 60 };
    expect(doseWarnings(t, 0)).toHaveLength(0); // 60 < 400
    expect(doseWarnings(t, 360).some((w) => /90 dias/.test(w))).toBe(true); // 360+60 > 400
  });

  it("dedup: editar a mesma região duas vezes não soma dois produtos", () => {
    const um = planFromEdits([{ regiaoId: "mento", mag: 0.07, maxNorm: 0.07 }], enabledDefault);
    const dois = planFromEdits(
      [
        { regiaoId: "mento", mag: 0.07, maxNorm: 0.07 },
        { regiaoId: "mento", mag: 0.05, maxNorm: 0.07 },
      ],
      enabledDefault,
    );
    expect(doseTotals(dois).ahMl).toBeCloseTo(doseTotals(um).ahMl, 3); // mantém a maior, não soma
  });
});
