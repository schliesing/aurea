// Checklist clínico (Fase 2 da auditoria, item 2.3): um passo curto de segurança ANTES de emitir
// o laudo. Não é diagnóstico — é uma trava de conduta responsável (anamnese, alergias, gestação,
// anticoagulantes, procedimentos prévios, triagem de expectativas/TDC e confirmação de consentimento).
// Os itens CRÍTICOS precisam estar confirmados para liberar o laudo; os demais são recomendados.
// Motor puro (sem DOM) — testável em Node.

export interface ChecklistClinico {
  anamnese: boolean;
  alergias: boolean;
  gestacao: boolean;
  anticoagulantes: boolean;
  procedimentosPrevios: boolean;
  triagemTdc: boolean;
  consentimento: boolean;
  observacoes?: string;
}

export interface ChecklistItemDef {
  key: keyof Omit<ChecklistClinico, "observacoes">;
  label: string;
  /** crítico = precisa estar confirmado para emitir o laudo. */
  critico: boolean;
}

export const CHECKLIST_ITENS: readonly ChecklistItemDef[] = [
  { key: "anamnese", label: "Anamnese e histórico de saúde coletados", critico: true },
  { key: "alergias", label: "Alergias e sensibilidades verificadas", critico: true },
  { key: "gestacao", label: "Gestação/amamentação verificada", critico: false },
  { key: "anticoagulantes", label: "Uso de anticoagulantes/medicações verificado", critico: false },
  { key: "procedimentosPrevios", label: "Procedimentos estéticos prévios verificados", critico: false },
  { key: "triagemTdc", label: "Triagem de expectativas (sinais de TDC) realizada", critico: true },
  { key: "consentimento", label: "Consentimento informado confirmado com o paciente", critico: true },
] as const;

export function checklistVazio(): ChecklistClinico {
  return {
    anamnese: false,
    alergias: false,
    gestacao: false,
    anticoagulantes: false,
    procedimentosPrevios: false,
    triagemTdc: false,
    consentimento: false,
  };
}

/** true quando TODOS os itens críticos estão confirmados — libera emitir o laudo. */
export function checklistCompleto(c: ChecklistClinico): boolean {
  return CHECKLIST_ITENS.filter((i) => i.critico).every((i) => c[i.key] === true);
}

/** itens críticos ainda não confirmados (para orientar o profissional no que falta). */
export function checklistPendencias(c: ChecklistClinico): string[] {
  return CHECKLIST_ITENS.filter((i) => i.critico && c[i.key] !== true).map((i) => i.label);
}
