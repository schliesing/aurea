// Camada de acesso ao backend (mesmo origin, via nginx /api). O backend só persiste/
// audita/criptografa — a visão continua no cliente. Autenticação por cookie de sessão
// HttpOnly (enviado automaticamente, same-origin); uma resposta 401 desloga.

import type { Etnia, FacialMetrics, Landmark, SexoBiologico } from "../types";
import { useAuth, type Prof } from "../store/auth";

const API = "/api";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API + path, {
    ...init,
    credentials: "same-origin", // envia o cookie de sessão HttpOnly (o JWT não vive mais no JS)
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (res.status === 401) {
    useAuth.getState().logout(); // sessão inválida/expirada → volta ao login
    throw new Error("sessão expirada");
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`API ${res.status} ${txt}`);
  }
  return (await res.json()) as T;
}

/** Login real: troca e-mail/nome + senha por um JWT e guarda a sessão. */
export async function login(email: string, senha: string): Promise<Prof> {
  const res = await fetch(`${API}/auth/login`, {
    method: "POST",
    credentials: "same-origin", // recebe o cookie de sessão HttpOnly
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, senha }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `falha no login (${res.status})`);
  }
  const data = (await res.json()) as { user: Prof };
  useAuth.getState().setAuth(data.user); // a sessão vem no cookie; nada de JWT no JS
  return data.user;
}

/** Autocadastro público (SaaS): cria a conta (role "prof"), já sai logado. Exige aceite dos
 * termos. A assinatura começa inativa (status "none") → o front leva à tela de assinar. */
export async function signup(nome: string, email: string, senha: string): Promise<Prof> {
  const res = await fetch(`${API}/auth/signup`, {
    method: "POST",
    credentials: "same-origin", // recebe o cookie de sessão HttpOnly
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nome: nome.trim(), email: email.trim(), senha, aceiteTermos: true }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `falha no cadastro (${res.status})`);
  }
  const data = (await res.json()) as { user: Prof };
  useAuth.getState().setAuth(data.user); // a sessão vem no cookie; nada de JWT no JS
  return data.user;
}

/** object URL (foto em memória) → dataURL base64, para enviar ao backend. */
export async function objectUrlToDataUrl(url: string): Promise<string> {
  const blob = await fetch(url).then((r) => r.blob());
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result as string);
    fr.onerror = () => reject(new Error("falha ao ler imagem"));
    fr.readAsDataURL(blob);
  });
}

export interface FotoPayload {
  vista: string;
  dataUrl: string;
  larguraPx?: number;
  alturaPx?: number;
  yaw?: number;
}

export interface SavePayload {
  paciente: { id?: string; nome: string; sexo: SexoBiologico; etnia: Etnia; dataNascimento?: string };
  consentVersion?: string;
  /** id do consentimento dado nesta sessão — o backend o amarra ao pacienteId no save. */
  consentId?: string;
  escalaMm?: number;
  modelVersion?: string;
  metrics?: FacialMetrics | null;
  landmarks?: unknown;
  edicoes?: unknown;
  sugestoes?: unknown;
  /** snapshot da dose desta sessão — janela móvel de toxina de 90 dias soma os snapshots. */
  doseBtxU?: number;
  doseAhMl?: number;
  fotos: FotoPayload[];
}

export interface PacienteRow {
  id: string;
  numero: number;
  nome: string;
  sexo: string;
  etnia: string;
  sessoes: number;
  criadoEm: string;
}

export interface SessaoRow {
  id: string;
  status: string;
  criadoEm: string;
  metrics: FacialMetrics | null;
  escalaMm: number | null;
}

export const saveSession = (p: SavePayload) =>
  req<{ sessaoId: string; pacienteId: string; deletarFotosEm: string }>("/sessions", {
    method: "POST",
    body: JSON.stringify(p),
  });

/** Finalidades SEPARADAS do consentimento (LGPD). As duas primeiras são a base obrigatória;
 *  as demais são opcionais e nunca vêm pré-aceitas. */
export interface ConsentFinalidades {
  biometrico: boolean;
  naoDiagnostico: boolean;
  armazenamentoFoto?: boolean;
  comparacaoLongitudinal?: boolean;
  laudo?: boolean;
  melhoriaModelo?: boolean;
  pacienteId?: string;
}

export const postConsent = (version: string, finalidades: ConsentFinalidades) =>
  req<{ consentId: string }>("/consent", {
    method: "POST",
    body: JSON.stringify({ version, ...finalidades }),
  }).catch(() => undefined); // best-effort (não bloqueia o uso se o backend cair)

/** Comprovante do consentimento vigente de um paciente (centro de privacidade). */
export interface ConsentComprovante {
  consentido: boolean;
  consent: {
    id: string;
    version: string;
    criadoEm: string;
    finalidades: Required<Omit<ConsentFinalidades, "pacienteId">>;
  } | null;
}
export const getConsent = (pacienteId: string) => req<ConsentComprovante>(`/consent/${pacienteId}`);
export const revogarConsent = (pacienteId: string) =>
  req<{ ok: boolean; revogados: number }>(`/consent/${pacienteId}/revogar`, { method: "POST" });

export const listPacientes = () => req<PacienteRow[]>("/pacientes");
export const listSessoes = (pacienteId: string) => req<SessaoRow[]>(`/pacientes/${pacienteId}/sessoes`);

/** Toxina (U) somada nas sessões dos últimos 90 dias deste paciente (janela móvel). */
export const getToxina90d = (pacienteId: string) => req<{ btxU: number }>(`/pacientes/${pacienteId}/toxina-90d`);
export const getSession = (id: string) =>
  req<{
    id: string;
    paciente: { id: string; nome: string; sexo: SexoBiologico; etnia: Etnia; dataNascimento?: string | null };
    metrics: FacialMetrics | null;
    landmarks: { frontal?: { points: Landmark[]; w: number; h: number } } | null;
    fotos: Array<{ vista: string; dataUrl: string | null }>;
    criadoEm: string;
  }>(`/sessions/${id}`);
export const deleteSession = (id: string) => req<{ ok: boolean }>(`/sessions/${id}`, { method: "DELETE" });

/** LGPD — exclui a ficha inteira do paciente (todas as sessões + fotos). */
export const deletePaciente = (id: string) =>
  req<{ ok: boolean; sessoesRemovidas: number }>(`/pacientes/${id}`, { method: "DELETE" });

/** Portabilidade LGPD — todos os dados do paciente num JSON estruturado (ficha, consentimentos,
 *  sessões e fotos decifradas). Base do botão "Exportar dados" do centro de privacidade. */
export interface PacienteExport {
  geradoEm: string;
  paciente: {
    id: string;
    numero: number;
    nome: string;
    sexo: string;
    etnia: string;
    faixaEtaria?: string | null;
    dataNascimento?: string | null;
    criadoEm: string;
  };
  consentimentos: Array<{
    version: string;
    criadoEm: string;
    revogadoEm: string | null;
    finalidades: Record<string, boolean>;
  }>;
  sessoes: Array<Record<string, unknown>>;
}
export const exportarPaciente = (id: string) => req<PacienteExport>(`/pacientes/${id}/export`);

// ===== Administração (somente papel admin) =====
export type Role = "admin" | "prof" | "view";

export interface ProfAdmin {
  id: string;
  nome: string;
  email: string | null;
  role: Role;
  ativo: boolean;
  mustChangePw: boolean;
  ultimoLogin: string | null;
  criadoEm: string;
  pacientes: number;
  sessoes: number;
}

export interface AuditInfo {
  integridade: { ok: boolean; total: number; brokenAt?: string };
  recentes: Array<{ id: string; seq: number; timestampUtc: string; action: string; dataType: string | null; result: string }>;
  pagina: number;
  porPagina: number;
  total: number;
}

export type AuditAction =
  | "BIOMETRIC_INGESTION"
  | "DATA_ACCESS"
  | "DELETION"
  | "CONSENT_CHANGE"
  | "EXPORT"
  | "SESSION_SAVE"
  | "PURGE"
  | "LOGIN"
  | "LOGIN_FAIL"
  | "PASSWORD_CHANGE"
  | "ADMIN_CREATE_PROF"
  | "ADMIN_UPDATE_PROF"
  | "ADMIN_RESET_PW"
  | "ROLE_CHANGE"
  | "SESSION_ROTATE"
  | "SIGNUP"
  | "BILLING_CHECKOUT"
  | "BILLING_PORTAL"
  | "BILLING_WEBHOOK";

export interface AuditFiltro {
  action?: AuditAction;
  result?: "SUCCESS" | "FAILURE";
  de?: string;
  ate?: string;
  pacienteId?: string;
  pagina?: number;
  porPagina?: number;
}

export const listProfissionais = () => req<ProfAdmin[]>("/admin/profissionais");

export const criarProfissional = (p: { nome: string; email: string; role: Role; senha: string }) =>
  req<ProfAdmin>("/admin/profissionais", { method: "POST", body: JSON.stringify(p) });

export const atualizarProfissional = (id: string, patch: { nome?: string; role?: Role; ativo?: boolean }) =>
  req<ProfAdmin>(`/admin/profissionais/${id}`, { method: "PATCH", body: JSON.stringify(patch) });

export const resetarSenha = (id: string, senha: string) =>
  req<{ ok: boolean }>(`/admin/profissionais/${id}/senha`, { method: "POST", body: JSON.stringify({ senha }) });

export const rotacionarProfissional = (id: string) =>
  req<{ ok: boolean }>(`/admin/profissionais/${id}/rotacionar`, { method: "POST" });

export const rotacionarTodasSessoes = () =>
  req<{ ok: boolean; profissionais: number }>("/admin/rotacionar-sessoes", { method: "POST" });

export const getAuditInfo = (filtro?: AuditFiltro) => {
  const qs = new URLSearchParams();
  if (filtro) {
    for (const [k, v] of Object.entries(filtro)) {
      if (v !== undefined && v !== null && v !== "") qs.set(k, String(v));
    }
  }
  const query = qs.toString();
  return req<AuditInfo>(`/admin/audit${query ? `?${query}` : ""}`);
};

export interface SecurityStatus {
  deployEnv: string;
  credenciaisRotacionadasEm: string | null;
}

export const getSecurityStatus = () => req<SecurityStatus>("/admin/security-status");

// ===== Telemetria de uso/resultado (Fase 4) — admin =====
export interface TelemetriaResumo {
  dias: number;
  total: number;
  porTipo: Record<string, number>;
  tempoMedioConsultaMs: number | null;
  taxaConclusao: number | null;
}
export const getTelemetria = (dias = 30) => req<TelemetriaResumo>(`/admin/telemetria?dias=${dias}`);

/** Relatório de validação (Fase 4): distribuição das métricas por grupo sexo×etnia (viés/cobertura). */
export interface ValidacaoGrupo {
  grupo: string;
  n: number;
  metricas: Record<string, { media: number; desvio: number; n: number }>;
}
export interface ValidacaoRelatorio {
  totalSessoes: number;
  grupos: ValidacaoGrupo[];
}
export const getValidacao = () => req<ValidacaoRelatorio>("/admin/validacao");

/** Troca de senha pelo próprio profissional (encerra a senha provisória). */
export const trocarMinhaSenha = (senhaAtual: string, novaSenha: string) =>
  req<{ ok: boolean }>("/auth/change-password", { method: "POST", body: JSON.stringify({ senhaAtual, novaSenha }) });

// ===== Perfil da clínica (do próprio profissional logado) =====
// Marca os documentos (laudo PDF) com a identidade da clínica. `logoDataUrl` é a marca
// pública da clínica (data URL base64), não dado sensível de paciente. `perfilCompletoEm`
// nulo = perfil nunca preenchido (dispara o onboarding no início da sessão).
export interface PerfilProfissional {
  nomeClinica: string | null;
  cnpj: string | null;
  responsavelTecnico: string | null;
  registroConselho: string | null;
  telefone: string | null;
  endereco: string | null;
  emailContato: string | null;
  logoDataUrl: string | null;
  perfilCompletoEm: string | null;
}

/** Campos editáveis do perfil (o cliente envia; `perfilCompletoEm` é decidido pelo servidor). */
export type PerfilInput = Partial<Omit<PerfilProfissional, "perfilCompletoEm">>;

export const getMeuPerfil = () => req<PerfilProfissional>("/me/perfil");

export const salvarMeuPerfil = (dados: PerfilInput) =>
  req<PerfilProfissional>("/me/perfil", { method: "PUT", body: JSON.stringify(dados) });

// ===== Assinatura Asaas do profissional logado =====
export interface BillingStatus {
  hasBilling: boolean;
  status: string; // none | active | trialing | past_due | canceled | admin ...
  currentPeriodEnd: string | null;
  active: boolean;
}

export const getBillingStatus = () => req<BillingStatus>("/billing/status");

/** Dados do plano (valor/moeda/intervalo/trial) para exibir no portão. plan:null = genérico. */
export interface BillingPlan {
  amount: number;
  annualAmount?: number;
  currency: string;
  interval: string | null;
  annualInterval?: string | null;
  trialDays: number | null;
}
export const getBillingPlan = () => req<{ plan: BillingPlan | null }>("/billing/plan");

/** Devolve o link hospedado do Asaas para o ciclo selecionado. */
export const startCheckout = (cycle: "monthly" | "annual" = "monthly") =>
  req<{ url: string }>("/billing/checkout", { method: "POST", body: JSON.stringify({ cycle }) });

/** Abre o portal de gestão da assinatura (trocar cartão, cancelar) e devolve a URL. */
export const openBillingPortal = () => req<{ url: string }>("/billing/portal", { method: "POST" });
