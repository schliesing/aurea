// Cliente do microserviço de PERFIL automático (3DDFA-V2 / detector de landmarks de perfil
// no servidor). Quando o MediaPipe falha no perfil real (yaw alto), este serviço estima
// pose + pontos cefalométricos para PRÉ-PREENCHER o editor manual — o profissional só
// ajusta. Degrada com elegância: se o serviço/modelo não estiver disponível, devolve
// `available:false` e o fluxo manual continua valendo.

import type { ProfilePointId } from "../types";

// URL configurável (nginx → microserviço). Default: rota same-origin /profile-api.
const BASE = (import.meta.env.VITE_PROFILE3DDFA_URL as string | undefined) ?? "/profile-api";

export interface ProfileDetectResult {
  available: boolean;
  reason?: string;
  source?: string;
  pose?: { yaw: number; pitch: number; roll: number };
  points?: Partial<Record<ProfilePointId, { x: number; y: number }>>;
}

/** Detecta perfil a partir de um dataURL/base64 da foto. Nunca lança — devolve available:false. */
export async function detectProfile(imageBase64: string, signal?: AbortSignal): Promise<ProfileDetectResult> {
  try {
    const res = await fetch(`${BASE}/profile`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64 }),
      signal,
    });
    if (!res.ok) return { available: false, reason: `serviço indisponível (${res.status})` };
    const data = (await res.json()) as ProfileDetectResult;
    return data;
  } catch (e) {
    return { available: false, reason: e instanceof Error ? e.message : "sem conexão com o serviço de perfil" };
  }
}

/** Confere se o serviço está no ar e com modelo carregado (para mostrar/ocultar o botão). */
export async function profileServiceHealth(signal?: AbortSignal): Promise<{ up: boolean; modelLoaded: boolean }> {
  try {
    const res = await fetch(`${BASE}/health`, { signal });
    if (!res.ok) return { up: false, modelLoaded: false };
    const d = (await res.json()) as { status?: string; model_loaded?: boolean };
    return { up: d.status === "ok", modelLoaded: !!d.model_loaded };
  } catch {
    return { up: false, modelLoaded: false };
  }
}
