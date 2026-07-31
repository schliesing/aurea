import { describe, it, expect } from "vitest";
import { prioritizeFindings } from "../src/lib/priority-findings";
import type { AnaliseAutomatica, ItemMetrica, RegiaoAnatomica, SecaoRegiao } from "../src/engine/suggest/autoanalise";
import type { CaptureConsistency } from "../src/lib/capture-consistency";

function item(metrica: string, status: ItemMetrica["status"], extra?: Partial<ItemMetrica>): ItemMetrica {
  return { metrica, valorTexto: "1.00", faixaTexto: "0.90–1.11", status, leitura: `${metrica} ${status}`, ...extra };
}

function sec(regiao: RegiaoAnatomica, itens: ItemMetrica[]): SecaoRegiao {
  return { regiao, label: regiao, itens, sugestoes: [] };
}

function analise(regioes: SecaoRegiao[]): AnaliseAutomatica {
  const resumo = { dentro: 0, atencao: 0, fora: 0, total: 0 };
  for (const s of regioes)
    for (const it of s.itens) {
      if (it.requerPerfil) continue;
      resumo[it.status] += 1;
      resumo.total += 1;
    }
  return { regioes, planoSugerido: [], resumoFaixas: resumo };
}

describe("prioritizeFindings (modo essencial — Fase 2)", () => {
  it("só 'fora' e 'atenção' viram achados; 'dentro' e 'requer perfil' são ignorados", () => {
    const a = analise([
      sec("testa", [item("Terço sup", "dentro"), item("Ângulo X", "fora", { requerPerfil: true })]),
      sec("mento", [item("Terço inf", "fora")]),
    ]);
    const r = prioritizeFindings(a);
    expect(r.achados).toHaveLength(1);
    expect(r.achados[0].metrica).toBe("Terço inf");
    expect(r.achados[0].status).toBe("fora");
  });

  it("ordena 'fora' antes de 'atenção', preservando a ordem anatômica dentro de cada grupo", () => {
    const a = analise([
      sec("testa", [item("A", "atencao")]),
      sec("nariz", [item("B", "fora")]),
      sec("malar", [item("C", "atencao")]),
      sec("mento", [item("D", "fora")]),
    ]);
    const r = prioritizeFindings(a);
    // fora primeiro (B, D na ordem anatômica), depois atenção (A, C na ordem anatômica)
    expect(r.achados.map((f) => f.metrica)).toEqual(["B", "D", "A", "C"]);
  });

  it("limita a quantidade e reporta o total real de relevantes", () => {
    const itens = ["a", "b", "c", "d", "e", "f", "g"].map((n) => item(n, "fora"));
    const r = prioritizeFindings(analise([sec("testa", itens)]), { limite: 3 });
    expect(r.achados).toHaveLength(3);
    expect(r.totalRelevantes).toBe(7);
  });

  it("com consistência instável, a ação vira 'repetir captura' e sinaliza capturaInstavel", () => {
    const consistencia = { recomendaRepetir: true } as CaptureConsistency;
    const r = prioritizeFindings(analise([sec("mento", [item("Terço inf", "fora")])]), { consistencia });
    expect(r.capturaInstavel).toBe(true);
    expect(r.achados[0].acao).toMatch(/repita a captura/i);
  });

  it("com captura estável, a ação é a orientação clínica padrão (não 'repetir')", () => {
    const consistencia = { recomendaRepetir: false } as CaptureConsistency;
    const r = prioritizeFindings(analise([sec("mento", [item("Terço inf", "fora")])]), { consistencia });
    expect(r.capturaInstavel).toBe(false);
    expect(r.achados[0].acao).not.toMatch(/repita/i);
    expect(r.achados[0].acao).toMatch(/avaliar/i);
  });

  it("repassa o resumo factual das faixas (contagem, não escore)", () => {
    const a = analise([sec("testa", [item("A", "dentro"), item("B", "fora"), item("C", "atencao")])]);
    const r = prioritizeFindings(a);
    expect(r.resumo).toEqual({ dentro: 1, atencao: 1, fora: 1, total: 3 });
  });
});
