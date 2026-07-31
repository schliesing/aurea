import { describe, it, expect } from "vitest";
import { buildPatientSummary } from "../src/lib/patient-summary";
import type { PriorityFinding, PrioritySummary } from "../src/lib/priority-findings";
import type { RegiaoAnatomica } from "../src/engine/suggest/autoanalise";

function finding(regiao: RegiaoAnatomica, status: "fora" | "atencao"): PriorityFinding {
  return {
    regiao,
    regiaoLabel: regiao,
    metrica: "m",
    valorTexto: "1.0",
    faixaTexto: "0.9–1.1",
    status,
    leitura: "…",
    acao: "…",
  };
}

function summary(achados: PriorityFinding[], capturaInstavel = false): PrioritySummary {
  return { achados, totalRelevantes: achados.length, resumo: { dentro: 0, atencao: 0, fora: 0, total: 0 }, capturaInstavel };
}

// palavras que o guardrail do produto PROÍBE na fala com o paciente
const PROIBIDAS = /\b(defeito|corrigir|corrig|problema|feio|feia|anormal|imperfei|deformi)/i;

describe("buildPatientSummary (Modo Apresentação — Fase 3)", () => {
  it("abre com honestidade: é simulação aproximada, não promessa", () => {
    const r = buildPatientSummary(summary([]));
    expect(r.intro).toMatch(/simulação aproximada/i);
    expect(r.intro).toMatch(/não é uma promessa/i);
    expect(r.selo).toMatch(/não é diagnóstico/i);
  });

  it("personaliza a abertura com o primeiro nome quando fornecido", () => {
    const r = buildPatientSummary(summary([]), "Ana");
    expect(r.intro.startsWith("Ana, ")).toBe(true);
  });

  it("sem achados → tudo na faixa, com rodapé tranquilizador e sem pontos", () => {
    const r = buildPatientSummary(summary([]));
    expect(r.tudoNaFaixa).toBe(true);
    expect(r.pontos).toHaveLength(0);
    expect(r.rodape).toMatch(/variação comum/i);
  });

  it("achado 'fora' vira ponto de destaque, em linguagem de convite (não de defeito)", () => {
    const r = buildPatientSummary(summary([finding("mento", "fora")]));
    expect(r.pontos).toHaveLength(1);
    expect(r.pontos[0].destaque).toBe(true);
    expect(r.pontos[0].texto).toMatch(/conversar/i);
  });

  it("achado 'atenção' vira detalhe leve (não destaque)", () => {
    const r = buildPatientSummary(summary([finding("nariz", "atencao")]));
    expect(r.pontos[0].destaque).toBe(false);
  });

  it("deduplica por região: 3 achados do nariz viram 1 fala (o paciente não vê ângulos técnicos)", () => {
    const r = buildPatientSummary(
      summary([finding("nariz", "fora"), finding("nariz", "fora"), finding("nariz", "atencao"), finding("mento", "fora")]),
    );
    expect(r.pontos).toHaveLength(2); // nariz (1) + mento (1)
    expect(r.pontos.filter((p) => p.regiao === "nariz")).toHaveLength(1);
    expect(r.pontos.find((p) => p.regiao === "nariz")!.destaque).toBe(true); // fica com a mais severa
  });

  it("captura instável → orienta repetir a foto na fala de confiança", () => {
    const r = buildPatientSummary(summary([finding("mento", "fora")], true));
    expect(r.confiancaTexto).toMatch(/repetir a foto/i);
  });

  it("GUARDRAIL: nenhum texto exposto ao paciente usa palavra patologizante", () => {
    const r = buildPatientSummary(
      summary([finding("mento", "fora"), finding("nariz", "atencao"), finding("simetria", "fora")]),
      "João",
    );
    const todo = [r.intro, r.confiancaTexto, r.rodape, r.selo, ...r.pontos.map((p) => p.texto)].join(" ");
    expect(todo).not.toMatch(PROIBIDAS);
  });
});
