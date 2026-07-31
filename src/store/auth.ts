// Sessão do profissional autenticado. O JWT vive num cookie HttpOnly setado pelo backend —
// FORA do alcance do JS (mitiga roubo de sessão por XSS; antes o token ficava em localStorage,
// legível por qualquer script injetado). O cliente guarda só dados NÃO sensíveis do profissional
// (id/nome/papel) para restaurar a UI no refresh; a autorização real é o cookie, enviado
// automaticamente pelo navegador em toda chamada same-origin.

import { create } from "zustand";
import type { PerfilProfissional } from "../lib/api";

export type Role = "admin" | "prof" | "view";

export interface Prof {
  id: string;
  nome: string;
  role: Role;
  mustChangePw?: boolean; // senha provisória (criada/resetada pelo admin) → forçar troca
}

const USER_KEY = "aurea:user";
const LEGACY_TOKEN_KEY = "aurea:token"; // JWT que ANTES vivia aqui — agora expurgado

/** Sentinela de "sessão ativa". NÃO é o JWT (esse vive no cookie HttpOnly, inacessível ao JS);
 *  só sinaliza à UI que há sessão. Presença de `token` = "logado" para a barreira do App. */
const SESSION_FLAG = "cookie";

function load(): { token: string | null; prof: Prof | null } {
  if (typeof localStorage === "undefined") return { token: null, prof: null };
  try {
    // migração de segurança: apaga qualquer JWT legado deixado em localStorage por versões antigas
    localStorage.removeItem(LEGACY_TOKEN_KEY);
    const raw = localStorage.getItem(USER_KEY);
    const prof = raw ? (JSON.parse(raw) as Prof) : null;
    // otimista: havendo um profissional salvo, assume sessão ativa; a 1ª chamada à API a valida
    // pelo cookie (401 → logout). Evita flash de login ao dar refresh numa sessão válida.
    return { token: prof ? SESSION_FLAG : null, prof };
  } catch {
    return { token: null, prof: null };
  }
}

interface AuthState {
  /** FLAG de sessão (não o JWT — ver SESSION_FLAG). truthy = há sessão ativa. */
  token: string | null;
  prof: Prof | null;
  /** Perfil da clínica do profissional logado (marca o laudo). null = ainda não carregado. */
  perfil: PerfilProfissional | null;
  setAuth: (prof: Prof) => void;
  setPerfil: (perfil: PerfilProfissional | null) => void;
  /** Busca o perfil do backend e guarda no store. Best-effort (não quebra o app se falhar). */
  loadPerfil: () => Promise<PerfilProfissional | null>;
  logout: () => void;
}

const initial = load();

export const useAuth = create<AuthState>((set, get) => ({
  token: initial.token,
  prof: initial.prof,
  perfil: null,
  setAuth: (prof) => {
    if (typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(USER_KEY, JSON.stringify(prof)); // só dados não sensíveis
      } catch {
        /* cota/privado */
      }
    }
    // troca de identidade → invalida o perfil em cache (o do usuário anterior)
    set({ token: SESSION_FLAG, prof, perfil: null });
  },
  setPerfil: (perfil) => set({ perfil }),
  loadPerfil: async () => {
    if (!get().token) return null;
    // import dinâmico: api.ts importa deste store — evita ciclo estático.
    const { getMeuPerfil } = await import("../lib/api");
    try {
      const perfil = await getMeuPerfil();
      set({ perfil });
      return perfil;
    } catch {
      return null; // backend fora do ar / sessão expirada → app segue sem branding
    }
  },
  logout: () => {
    // apaga o cookie de sessão no servidor (best-effort) e limpa o estado local
    void fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => undefined);
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(USER_KEY);
      localStorage.removeItem(LEGACY_TOKEN_KEY);
    }
    set({ token: null, prof: null, perfil: null });
  },
}));

/** Limpa o flag de senha provisória após a troca, sem refazer login. */
export const clearMustChangePw = (): void => {
  const { prof } = useAuth.getState();
  if (prof) useAuth.getState().setAuth({ ...prof, mustChangePw: false });
};
