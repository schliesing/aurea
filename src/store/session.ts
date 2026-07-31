// Estado da sessão de análise (zustand). Mantém, por vista (frontal/perfil), a foto,
// o resultado da detecção MediaPipe e as métricas geométricas (calculadas 1× e cacheadas).
// As fotos vivem só como object URL em memória durante a sessão — nunca em localStorage.

import { create } from "zustand";
import type {
  DetectResult,
  Etnia,
  FacialMetrics,
  ProfileLandmarks,
  ProfilePointId,
  SexoBiologico,
  ViewKind,
} from "../types";
import { detectImage, MODEL_VERSION } from "../engine/mediapipe/landmarker";
import { computeMetrics } from "../engine/geometry/metrics";
import type { ModoOperacao } from "../engine/suggest/alignment";
import { DEFAULT_PROFILE_POINTS } from "../data/profile-defaults";
import { checklistVazio, type ChecklistClinico } from "../lib/checklist";

export type ViewStatus = "vazia" | "detectando" | "pronta" | "sem-rosto" | "erro";

export interface ViewState {
  kind: ViewKind;
  imageUrl?: string;
  imageWidth?: number;
  imageHeight?: number;
  detect: DetectResult | null;
  metrics: FacialMetrics | null;
  status: ViewStatus;
  erro?: string;
}

export interface Paciente {
  nome: string;
  sexo: SexoBiologico;
  etnia: Etnia;
  /** ISO 8601 (YYYY-MM-DD), opcional — habilita o aviso clínico de idade. */
  dataNascimento?: string;
  /** id do paciente no backend — presente após salvar ou reabrir uma ficha. Sem ele, o
   *  save cria um Paciente NOVO a cada vez (em vez de atualizar o existente) e a janela
   *  de toxina de 90 dias não vê histórico real. */
  pacienteId?: string;
}

interface SessionState {
  modelVersion: string;
  paciente: Paciente;
  frontal: ViewState;
  perfil: ViewState;
  /** Métricas de cada captura frontal analisada NESTA sessão (repetições), para medir
   *  consistência (Fase 1). A captura principal exibida é sempre a última; o array guarda
   *  o histórico das repetições para assessConsistency. Zerado ao trocar a foto base. */
  frontalReplicas: FacialMetrics[];
  /** Pontos de perfil colocados manualmente pelo profissional (perfil real). */
  profilePoints: ProfileLandmarks;
  /** MODO de operação escolhido pelo profissional (wizard de dois modos). Default
   *  "harmonizacao" reproduz o comportamento anterior ao wizard. */
  modo: ModoOperacao;
  /** Intensidade do realce (Modo 2), 0..1. Default 0 ⇒ Modo 2 == Modo 1. */
  realceIntensidade: number;
  /** Override da simetria da suavização; undefined ⇒ shouldMirrorSmoothing(modo) decide. */
  mirrorSuavizacao?: boolean;
  setModo: (m: ModoOperacao) => void;
  setRealceIntensidade: (v: number) => void;
  setMirrorSuavizacao: (v: boolean | undefined) => void;
  /** Toxina (U) já aplicada nos últimos 90 dias deste paciente — 0 p/ paciente novo/sem id.
   *  Buscado no backend quando `paciente.pacienteId` muda (ver SessionActions). */
  priorBtxU: number;
  setPriorBtxU: (n: number) => void;
  /** id do consentimento dado nesta sessão (antes do paciente ter id). Enviado no save para o
   *  backend amarrar o consent ao pacienteId. Zerado no reset. */
  consentId?: string;
  setConsentId: (id?: string) => void;
  /** checklist clínico de segurança preenchido antes de emitir o laudo (Fase 2, item 2.3). */
  checklist: ChecklistClinico;
  setChecklist: (patch: Partial<ChecklistClinico>) => void;
  setPaciente: (p: Partial<Paciente>) => void;
  /** Carrega a foto de uma vista e dispara a detecção + cálculo de métricas. */
  analyzeView: (kind: ViewKind, image: HTMLImageElement, objectUrl: string) => Promise<void>;
  /** Analisa uma REPETIÇÃO da vista frontal (mesma pessoa, nova foto) e acumula as métricas
   *  em `frontalReplicas` para comparar consistência — sem trocar a captura principal exibida.
   *  Retorna false quando a foto não teve rosto/métricas frontais (não acumula). */
  addFrontalReplica: (image: HTMLImageElement, objectUrl: string) => Promise<boolean>;
  /** Recomeça a comparação: mantém só a captura frontal principal atual como base. */
  clearFrontalReplicas: () => void;
  setProfilePoint: (id: ProfilePointId, x: number, y: number) => void;
  /** Aplica em lote pontos detectados automaticamente (perfil 3DDFA) — mescla os fornecidos. */
  setProfilePoints: (pts: Partial<Record<ProfilePointId, { x: number; y: number }>>) => void;
  resetProfilePoints: () => void;
  /** Recarrega uma sessão salva no backend (foto dataUrl + landmarks + métricas). */
  loadSavedSession: (data: SavedSession) => void;
  reset: () => void;
}

export interface SavedSession {
  paciente: { id?: string; nome: string; sexo: SexoBiologico; etnia: Etnia; dataNascimento?: string | null };
  metrics: FacialMetrics | null;
  landmarks: { frontal?: { points: DetectResult["landmarks"]; w: number; h: number } } | null;
  fotos: Array<{ vista: string; dataUrl: string | null }>;
}

const emptyView = (kind: ViewKind): ViewState => ({
  kind,
  detect: null,
  metrics: null,
  status: "vazia",
});

export const useSession = create<SessionState>((set, get) => ({
  modelVersion: MODEL_VERSION,
  paciente: { nome: "", sexo: "outro", etnia: "nao_informado" },
  frontal: emptyView("frontal"),
  perfil: emptyView("perfil-direito"),
  frontalReplicas: [],
  profilePoints: DEFAULT_PROFILE_POINTS.map((p) => ({ ...p })),
  priorBtxU: 0,
  checklist: checklistVazio(),
  modo: "harmonizacao",
  realceIntensidade: 0,
  mirrorSuavizacao: undefined,

  setPriorBtxU: (n) => set({ priorBtxU: n }),
  setConsentId: (id) => set({ consentId: id }),
  setChecklist: (patch) => set((s) => ({ checklist: { ...s.checklist, ...patch } })),
  setModo: (m) => set({ modo: m }),
  setRealceIntensidade: (v) => set({ realceIntensidade: Math.max(0, Math.min(1, v)) }),
  setMirrorSuavizacao: (v) => set({ mirrorSuavizacao: v }),
  setPaciente: (p) => set((s) => ({ paciente: { ...s.paciente, ...p } })),

  setProfilePoint: (id, x, y) =>
    set((s) => ({
      profilePoints: s.profilePoints.map((p) =>
        p.id === id ? { ...p, x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) } : p,
      ),
    })),

  setProfilePoints: (pts) =>
    set((s) => ({
      profilePoints: s.profilePoints.map((p) => {
        const np = pts[p.id];
        return np ? { ...p, x: Math.min(1, Math.max(0, np.x)), y: Math.min(1, Math.max(0, np.y)) } : p;
      }),
    })),

  resetProfilePoints: () => set({ profilePoints: DEFAULT_PROFILE_POINTS.map((p) => ({ ...p })) }),

  loadSavedSession: (data) => {
    const f = data.landmarks?.frontal;
    const frontalFoto = data.fotos.find((x) => x.vista === "frontal");
    const perfilFoto = data.fotos.find((x) => x.vista.startsWith("perfil"));
    set((s) => ({
      paciente: {
        ...s.paciente,
        pacienteId: data.paciente.id,
        nome: data.paciente.nome,
        sexo: data.paciente.sexo,
        etnia: data.paciente.etnia,
        dataNascimento: data.paciente.dataNascimento ?? undefined,
      },
      frontal:
        f && frontalFoto?.dataUrl
          ? {
              kind: "frontal",
              imageUrl: frontalFoto.dataUrl,
              imageWidth: f.w,
              imageHeight: f.h,
              detect: {
                landmarks: f.points,
                blendshapes: [],
                matrix: [],
                pose: { yaw: 0, pitch: 0, roll: 0, confiavel: true },
                imageWidth: f.w,
                imageHeight: f.h,
              },
              metrics: data.metrics,
              status: "pronta",
            }
          : emptyView("frontal"),
      perfil: perfilFoto?.dataUrl
        ? { kind: "perfil-direito", imageUrl: perfilFoto.dataUrl, detect: null, metrics: null, status: "sem-rosto" }
        : emptyView("perfil-direito"),
      frontalReplicas: f && frontalFoto?.dataUrl && data.metrics ? [data.metrics] : [],
    }));
  },

  analyzeView: async (kind, image, objectUrl) => {
    const slot = kind === "frontal" ? "frontal" : "perfil";
    set((s) => ({
      [slot]: {
        ...s[slot],
        kind,
        imageUrl: objectUrl,
        imageWidth: image.naturalWidth,
        imageHeight: image.naturalHeight,
        status: "detectando",
        erro: undefined,
      },
    }));

    try {
      const detect = await detectImage(image);
      if (!detect) {
        set((s) => ({
          [slot]: { ...s[slot], detect: null, metrics: null, status: "sem-rosto" },
          ...(kind === "frontal" ? { frontalReplicas: [] } : {}),
        }));
        return;
      }
      const { sexo, etnia } = get().paciente;
      const metrics =
        kind === "frontal"
          ? computeMetrics(detect.landmarks, detect.imageWidth, detect.imageHeight, sexo, etnia, detect.pose)
          : null; // perfil: métricas de perfil entram na F2 (ângulos)
      set((s) => ({
        [slot]: { ...s[slot], detect, metrics, status: "pronta" },
        // trocar a foto frontal base reinicia a comparação de repetições
        ...(kind === "frontal" ? { frontalReplicas: metrics ? [metrics] : [] } : {}),
      }));
    } catch (e) {
      set((s) => ({
        [slot]: { ...s[slot], status: "erro", erro: e instanceof Error ? e.message : String(e) },
      }));
    }
  },

  addFrontalReplica: async (image, _objectUrl) => {
    // não altera a vista principal — só analisa e acumula as métricas para comparação
    const detect = await detectImage(image);
    if (!detect) return false;
    const { sexo, etnia } = get().paciente;
    const metrics = computeMetrics(
      detect.landmarks,
      detect.imageWidth,
      detect.imageHeight,
      sexo,
      etnia,
      detect.pose,
    );
    set((s) => ({ frontalReplicas: [...s.frontalReplicas, metrics] }));
    return true;
  },

  clearFrontalReplicas: () =>
    set((s) => ({ frontalReplicas: s.frontal.metrics ? [s.frontal.metrics] : [] })),

  reset: () =>
    set({
      paciente: { nome: "", sexo: "outro", etnia: "nao_informado" },
      frontal: emptyView("frontal"),
      perfil: emptyView("perfil-direito"),
      frontalReplicas: [],
      profilePoints: DEFAULT_PROFILE_POINTS.map((p) => ({ ...p })),
      priorBtxU: 0,
      consentId: undefined,
      checklist: checklistVazio(),
      modo: "harmonizacao",
      realceIntensidade: 0,
      mirrorSuavizacao: undefined,
    }),
}));
