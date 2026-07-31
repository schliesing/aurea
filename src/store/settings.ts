// Configurações do profissional: quais procedimentos do catálogo ficam habilitados
// (o motor de sugestão só propõe os ligados). Persiste no localStorage (não há PHI
// aqui — só preferências). No backend (F5) isso vira por-profissional.

import { create } from "zustand";
import { PROCEDURE_CATALOG } from "../data/procedure-catalog";

const STORAGE_KEY = "aurea:procedimentos-habilitados";

function loadEnabled(): Record<string, boolean> {
  const base: Record<string, boolean> = {};
  for (const p of PROCEDURE_CATALOG) base[p.id] = p.enabledDefault;
  if (typeof localStorage === "undefined") return base;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as Record<string, boolean>;
    return { ...base, ...saved };
  } catch {
    return base;
  }
}

interface SettingsState {
  enabled: Record<string, boolean>;
  toggle: (id: string) => void;
  setCategoria: (cat: string, on: boolean) => void;
  isEnabled: (id: string) => boolean;
}

function persist(enabled: Record<string, boolean>) {
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(enabled));
    } catch {
      /* ignora cota/privado */
    }
  }
}

export const useSettings = create<SettingsState>((set, get) => ({
  enabled: loadEnabled(),
  toggle: (id) =>
    set((s) => {
      const enabled = { ...s.enabled, [id]: !s.enabled[id] };
      persist(enabled);
      return { enabled };
    }),
  setCategoria: (cat, on) =>
    set((s) => {
      const enabled = { ...s.enabled };
      for (const p of PROCEDURE_CATALOG) if (p.categoria === cat) enabled[p.id] = on;
      persist(enabled);
      return { enabled };
    }),
  isEnabled: (id) => get().enabled[id] ?? false,
}));
