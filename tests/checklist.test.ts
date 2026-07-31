import { describe, it, expect } from "vitest";
import {
  checklistVazio,
  checklistCompleto,
  checklistPendencias,
  CHECKLIST_ITENS,
  type ChecklistClinico,
} from "../src/lib/checklist";

const todosCriticos = (): ChecklistClinico => {
  const c = checklistVazio();
  for (const i of CHECKLIST_ITENS) if (i.critico) c[i.key] = true;
  return c;
};

describe("checklist clínico (Fase 2 — gate do laudo)", () => {
  it("checklist vazio não está completo e lista todas as pendências críticas", () => {
    const c = checklistVazio();
    expect(checklistCompleto(c)).toBe(false);
    expect(checklistPendencias(c).length).toBe(CHECKLIST_ITENS.filter((i) => i.critico).length);
  });

  it("confirmar todos os críticos completa o checklist (mesmo sem os não-críticos)", () => {
    const c = todosCriticos();
    expect(checklistCompleto(c)).toBe(true);
    expect(checklistPendencias(c)).toEqual([]);
  });

  it("falta 1 crítico => incompleto e essa pendência aparece", () => {
    const c = todosCriticos();
    c.consentimento = false;
    expect(checklistCompleto(c)).toBe(false);
    expect(checklistPendencias(c)).toContain("Consentimento informado confirmado com o paciente");
  });

  it("itens não-críticos não bloqueiam o laudo", () => {
    const c = todosCriticos(); // gestacao/anticoagulantes/procedimentosPrevios ficam false
    expect(c.gestacao).toBe(false);
    expect(checklistCompleto(c)).toBe(true);
  });
});
