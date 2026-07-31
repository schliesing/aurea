import { describe, it, expect } from "vitest";
import { planoRealce } from "../src/engine/suggest/enhancement";
import { planoHarmonizacao } from "../src/engine/suggest/alignment";
import { faixaHarmonica } from "../src/data/harmonic-norms";

const P = ["outro", "nao_informado", "oval"] as const;

describe("Modo 2 — planoRealce (além do padrão, com salvaguardas)", () => {
  it("intensidade 0 coincide EXATAMENTE com o Modo 1 (continuidade)", () => {
    const medidas = { bocaLarguraRatio: 1.35, mentoProjRatio: 0.85, narizLarguraRatio: 1.2, mandibulaAfil: 0.7 };
    const m1 = planoHarmonizacao(medidas, ...P);
    const m2 = planoRealce(medidas, ...P, 0);
    for (const c1 of m1.correcoes) {
      const c2 = m2.correcoes.find((c) => c.metrica === c1.metrica)!;
      expect(c2.alvo).toBeCloseTo(c1.alvo, 9); // alvo idêntico ao Modo 1
    }
  });

  it("intensidade>0 empurra ALÉM da faixa nas métricas com direção de realce", () => {
    const f = faixaHarmonica("bocaAlturaRatio", { sexo: "outro", etnia: "nao_informado", formato: "oval" });
    const plano = planoRealce({ bocaAlturaRatio: f.media }, ...P, 1);
    const c = plano.correcoes[0];
    expect(c.alvo).toBeGreaterThan(f.max); // ultrapassa a borda harmônica (realce)
    expect(c.intensidadeRealce).toBe(1);
  });

  it("o realce satura no teto de plausibilidade (não vai ao infinito)", () => {
    const f = faixaHarmonica("mentoProjRatio", { sexo: "outro", etnia: "nao_informado", formato: "oval" });
    const teto = f.max + 1.5 * f.sigma; // TETO_SIGMA.mentoProjRatio = 1.5
    const plano = planoRealce({ mentoProjRatio: f.media }, ...P, 1);
    const c = plano.correcoes[0];
    expect(c.alvo).toBeLessThanOrEqual(teto + 1e-9);
    expect(c.tetoPlausibilidade).toBeCloseTo(teto, 9);
    expect(c.saturou).toBe(true);
  });

  it("métrica SEM direção de realce comporta-se como Modo 1 mesmo com intensidade alta", () => {
    // intercantalRatio e mandibulaAfil têm DIRECAO_REALCE = 0
    const medidas = { intercantalRatio: 1.0, mandibulaAfil: 0.82 };
    const m1 = planoHarmonizacao(medidas, ...P);
    const m2 = planoRealce(medidas, ...P, 1);
    for (const c1 of m1.correcoes) {
      const c2 = m2.correcoes.find((c) => c.metrica === c1.metrica)!;
      expect(c2.alvo).toBeCloseTo(c1.alvo, 9);
      expect(c2.intensidadeRealce).toBe(0);
    }
  });

  it("realce é monotônico na intensidade (mais intensidade ⇒ mais afastamento)", () => {
    const medidas = { bocaLarguraRatio: 1.45 };
    const alvos = [0, 0.25, 0.5, 0.75, 1].map(
      (i) => planoRealce(medidas, ...P, i).correcoes[0].alvo,
    );
    for (let k = 1; k < alvos.length; k++) expect(alvos[k]).toBeGreaterThanOrEqual(alvos[k - 1]);
  });

  it("saída continua por métrica/região, sem escore global de beleza", () => {
    const plano = planoRealce({ bocaLarguraRatio: 1.4, mentoProjRatio: 0.9 }, ...P, 0.6);
    expect(plano.correcoes.every((c) => typeof c.regiao === "string")).toBe(true);
    expect((plano as unknown as Record<string, unknown>).score).toBeUndefined();
    expect((plano as unknown as Record<string, unknown>).beleza).toBeUndefined();
  });

  it("intensidade fora de [0,1] é saturada (robustez)", () => {
    const alto = planoRealce({ bocaAlturaRatio: 0.33 }, ...P, 5);
    const baixo = planoRealce({ bocaAlturaRatio: 0.33 }, ...P, -3);
    expect(alto.intensidade).toBe(1);
    expect(baixo.intensidade).toBe(0);
  });
});
