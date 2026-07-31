// Telemetria de uso/resultado (Fase 4 — instrumentação p/ validação). Emite eventos AGREGÁVEIS,
// SEM PII: nunca envie nome/foto/dado do paciente — só métricas (duração, contagens, modo,
// resolução, confiança). Best-effort: não bloqueia a UI nem quebra o fluxo se o backend cair.

export type TelemetriaTipo =
  | "sessao_iniciada"
  | "analise_concluida"
  | "laudo_emitido"
  | "apresentacao_aberta"
  | "simulacao_usada"
  | "captura_repetida"
  | "sessao_abandonada";

/** Emite um evento de telemetria. `dados` deve conter só primitivos agregáveis (nada de PII). */
export function track(tipo: TelemetriaTipo, dados?: Record<string, number | string | boolean>): void {
  try {
    void fetch("/api/telemetria", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tipo, dados }),
      keepalive: true, // deixa o envio concluir mesmo durante o unload (medir abandono)
    }).catch(() => undefined);
  } catch {
    /* telemetria nunca atrapalha o uso clínico */
  }
}

// ---- duração da consulta (tempo entre iniciar a análise e emitir o laudo) ----
let sessaoInicioMs = 0;

/** Marca o início de uma consulta (chamado ao entrar na análise). */
export function marcarInicioSessao(): void {
  sessaoInicioMs = Date.now();
}

/** Duração da consulta atual em ms (0 se não houve início registrado). */
export function duracaoSessaoMs(): number {
  return sessaoInicioMs ? Date.now() - sessaoInicioMs : 0;
}
