import { describe, it, expect } from "vitest";
import { idadeAnos } from "../src/lib/age";

describe("idadeAnos", () => {
  it("undefined retorna null", () => {
    expect(idadeAnos(undefined)).toBeNull();
  });

  it("data inválida retorna null", () => {
    expect(idadeAnos("não-é-data")).toBeNull();
  });

  it("calcula idade com aniversário já passado este ano", () => {
    const hoje = new Date(2026, 5, 30); // 30/jun/2026
    expect(idadeAnos("2015-01-01", hoje)).toBe(11);
  });

  it("subtrai 1 quando o aniversário ainda não chegou este ano", () => {
    const hoje = new Date(2026, 5, 30); // 30/jun/2026
    expect(idadeAnos("2015-12-25", hoje)).toBe(10);
  });

  it("é exato no dia do aniversário", () => {
    const hoje = new Date(2026, 5, 30); // 30/jun/2026
    expect(idadeAnos("2008-06-30", hoje)).toBe(18);
  });

  it("é véspera do aniversário (ainda não completou)", () => {
    const hoje = new Date(2026, 5, 29); // 29/jun/2026
    expect(idadeAnos("2008-06-30", hoje)).toBe(17);
  });
});
