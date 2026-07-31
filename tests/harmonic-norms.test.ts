import { describe, it, expect } from "vitest";
import {
  faixaHarmonica, perfilHarmonico, zScoreHarmonico,
  type HarmonicProfile, type MetricaHarmonica,
} from "../src/data/harmonic-norms";

const oval: HarmonicProfile = { sexo: "outro", etnia: "nao_informado", formato: "oval" };

describe("faixaHarmonica — composição de perfil", () => {
  it("perfil oval/neutro recai na BASE (min<media<max, sigma>0)", () => {
    const f = faixaHarmonica("bocaLarguraRatio", oval);
    expect(f.min).toBeLessThan(f.media);
    expect(f.media).toBeLessThan(f.max);
    expect(f.sigma).toBeGreaterThan(0);
    expect(f.media).toBeCloseTo(1.5, 3); // regra clássica boca/nariz ~1.5
  });

  it("formato quadrado ALARGA a tolerância de mandíbula vs oval", () => {
    const q = faixaHarmonica("mandibulaAfil", { ...oval, formato: "quadrado" });
    const o = faixaHarmonica("mandibulaAfil", oval);
    // quadrado tolera bigonial maior → max maior
    expect(q.max).toBeGreaterThan(o.max);
  });

  it("formato triangular reforça projeção do mento vs oval", () => {
    const t = faixaHarmonica("mentoProjRatio", { ...oval, formato: "triangular" });
    const o = faixaHarmonica("mentoProjRatio", oval);
    expect(t.media).toBeGreaterThan(o.media);
  });

  it("etnia só ALARGA a faixa nasal (nunca estreita)", () => {
    const afr = faixaHarmonica("narizLarguraRatio", { ...oval, etnia: "african" });
    const neu = faixaHarmonica("narizLarguraRatio", oval);
    const largAfr = afr.max - afr.min;
    const largNeu = neu.max - neu.min;
    expect(largAfr).toBeGreaterThanOrEqual(largNeu);
    expect(afr.max).toBeGreaterThan(neu.max); // limite superior sobe
  });

  it("dimorfismo: masculino tolera mandíbula mais larga", () => {
    const m = faixaHarmonica("mandibulaAfil", { ...oval, sexo: "m" });
    const o = faixaHarmonica("mandibulaAfil", oval);
    expect(m.media).toBeGreaterThan(o.media);
  });

  it("ordem de composição: etnia aplica-se DEPOIS do formato (não é sobrescrita)", () => {
    // perfil quadrado+african: mandíbula do formato, nariz da etnia — ambos presentes
    const p: HarmonicProfile = { sexo: "outro", etnia: "african", formato: "quadrado" };
    const mand = faixaHarmonica("mandibulaAfil", p);
    const nariz = faixaHarmonica("narizLarguraRatio", p);
    expect(mand.max).toBeGreaterThan(0.9);   // efeito do formato quadrado preservado
    expect(nariz.max).toBeGreaterThan(1.2);  // efeito da etnia preservado
  });
});

describe("perfilHarmonico + zScoreHarmonico", () => {
  it("perfilHarmonico devolve todas as 7 métricas", () => {
    const todas = perfilHarmonico(oval);
    const chaves: MetricaHarmonica[] = [
      "intercantalRatio", "olhoLarguraRatio", "narizLarguraRatio", "bocaLarguraRatio",
      "bocaAlturaRatio", "mentoProjRatio", "mandibulaAfil",
    ];
    for (const k of chaves) expect(todas[k]).toBeDefined();
  });

  it("z-score é 0 na média e ~±1 a um sigma", () => {
    const f = faixaHarmonica("mentoProjRatio", oval);
    expect(zScoreHarmonico(f.media, "mentoProjRatio", oval)).toBeCloseTo(0, 6);
    expect(zScoreHarmonico(f.media + f.sigma, "mentoProjRatio", oval)).toBeCloseTo(1, 6);
  });
});
