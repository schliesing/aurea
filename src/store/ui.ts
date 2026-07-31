// Estado de UI (zustand): toggles de overlay, zoom sincronizado entre os dois
// visualizadores, larguras redimensionáveis dos painéis e scan. Tema é sempre claro
// (app de saúde/estética não usa dark mode).

import { create } from "zustand";

export type ActiveView = "frontal" | "perfil";

// painéis laterais recolhíveis (recolhe pra borda, deixa só uma seta p/ voltar) — persistido
const LAYOUT_KEY = "aurea:layout";
function loadLayout(): { railCollapsed?: boolean; regionsCollapsed?: boolean } {
  if (typeof localStorage === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? "{}");
  } catch {
    return {};
  }
}
function saveLayout(railCollapsed: boolean, regionsCollapsed: boolean) {
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify({ railCollapsed, regionsCollapsed }));
    } catch {
      /* ignora */
    }
  }
}
const savedLayout = loadLayout();

// Preferência de tela pós-análise: modo essencial (achados prioritários) vs. bancada avançada.
// Default TRUE (essencial é o padrão — decisão da Fase 2). Persistido por profissional.
const ESSENCIAL_KEY = "aurea:essencial";
function loadEssencial(): boolean {
  if (typeof localStorage === "undefined") return true;
  try {
    const v = localStorage.getItem(ESSENCIAL_KEY);
    return v === null ? true : v === "1";
  } catch {
    return true;
  }
}

interface UiState {
  presentationMode: boolean;
  /** Vista mostrada no palco único grande (frontal é a prioridade). */
  activeView: ActiveView;
  // overlays
  showMesh: boolean;
  showTesselation: boolean;
  showThirds: boolean;
  showFifths: boolean;
  showLabels: boolean;
  /** heatmap de "estresse" da malha no editor (plausibilidade geométrica, não qualidade do rosto). */
  showStress: boolean;
  /** heatmap de curvatura (ressalto convexo vs. sulco côncavo) via geometria diferencial pura. */
  showCurvature: boolean;
  /** bandas de referência (terços/quintos ideais) como FAIXA sombreada, não linha-alvo. */
  showBands: boolean;
  meshOpacity: number; // 0..1, multiplicador global sobre o LOD
  // viewport sincronizado
  zoom: number; // 0.5..6
  panX: number; // px na tela
  panY: number;
  // animação de scan (1x por foto)
  scanning: boolean;
  // edição manual de pontos no perfil
  profileEditing: boolean;
  // modal de configuração de procedimentos
  settingsOpen: boolean;
  // modal de fichas/histórico de pacientes
  historyOpen: boolean;
  // modal de administração (gestão de profissionais + segurança)
  adminOpen: boolean;
  // modal de perfil da clínica (marca os laudos) — também usado no onboarding
  perfilOpen: boolean;
  // modal de análise automática (relatório região por região vs. faixas de referência)
  analiseAutoOpen: boolean;
  wizardOpen: boolean;
  /** modal do checklist clínico (gate antes de emitir o laudo). */
  checklistOpen: boolean;
  /** tela padrão pós-análise: essencial (achados prioritários) vs. bancada avançada. */
  essencialMode: boolean;
  // painéis laterais recolhidos?
  railCollapsed: boolean;
  regionsCollapsed: boolean;
  // modo FOCO (edição imersiva): tela cheia real + painéis recolhidos pras tiras laterais,
  // MAS as ferramentas de edição continuam. Distinto do presentationMode (que esconde as
  // ferramentas, para o paciente só assistir).
  focusMode: boolean;
  // internos: estado dos painéis ANTES de entrar no foco, para restaurar ao sair.
  _prevRail?: boolean;
  _prevRegions?: boolean;

  toggleProfileEditing: () => void;
  setActiveView: (v: ActiveView) => void;
  setSettingsOpen: (v: boolean) => void;
  setHistoryOpen: (v: boolean) => void;
  setAdminOpen: (v: boolean) => void;
  setPerfilOpen: (v: boolean) => void;
  setAnaliseAutoOpen: (v: boolean) => void;
  setWizardOpen: (v: boolean) => void;
  setChecklistOpen: (v: boolean) => void;
  setEssencialMode: (v: boolean) => void;
  setFocusMode: (v: boolean) => void;
  setRailCollapsed: (v: boolean) => void;
  setRegionsCollapsed: (v: boolean) => void;
  togglePresentation: () => void;
  set: (patch: Partial<UiState>) => void;
  setZoom: (z: number) => void;
  resetViewport: () => void;
  startScan: () => void;
  endScan: () => void;
}

export const useUi = create<UiState>((set) => ({
  presentationMode: false,
  activeView: "frontal",
  showMesh: true,
  showTesselation: true,
  showThirds: true,
  showFifths: true,
  showLabels: true,
  showStress: false,
  showCurvature: false,
  showBands: false,
  meshOpacity: 1,
  zoom: 1,
  panX: 0,
  panY: 0,
  scanning: false,
  profileEditing: false,
  settingsOpen: false,
  historyOpen: false,
  adminOpen: false,
  perfilOpen: false,
  analiseAutoOpen: false,
  wizardOpen: false,
  checklistOpen: false,
  essencialMode: loadEssencial(),
  focusMode: false,
  railCollapsed: savedLayout.railCollapsed ?? false,
  regionsCollapsed: savedLayout.regionsCollapsed ?? false,

  toggleProfileEditing: () => set((s) => ({ profileEditing: !s.profileEditing })),
  setActiveView: (v) => set({ activeView: v }),
  setSettingsOpen: (v) => set({ settingsOpen: v }),
  setHistoryOpen: (v) => set({ historyOpen: v }),
  setAdminOpen: (v) => set({ adminOpen: v }),
  setPerfilOpen: (v) => set({ perfilOpen: v }),
  setAnaliseAutoOpen: (v) => set({ analiseAutoOpen: v }),
  setWizardOpen: (v) => set({ wizardOpen: v }),
  setChecklistOpen: (v) => set({ checklistOpen: v }),
  setEssencialMode: (v) => {
    if (typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(ESSENCIAL_KEY, v ? "1" : "0");
      } catch {
        /* ignora cota/privado */
      }
    }
    set({ essencialMode: v });
  },
  setFocusMode: (v) =>
    set((s) => {
      if (v === s.focusMode) return {};
      // tela cheia real (mesma família do toggleTheme, que também toca no document). É
      // chamado a partir do clique no botão → dentro do gesto do usuário, requisito da API.
      if (typeof document !== "undefined") {
        try {
          const el = document.documentElement;
          if (v && !document.fullscreenElement && el.requestFullscreen) {
            el.requestFullscreen().catch(() => {});
          } else if (!v && document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
          }
        } catch {
          /* fullscreen indisponível — segue só com o layout imersivo (painéis recolhidos) */
        }
      }
      return v
        ? {
            focusMode: true,
            _prevRail: s.railCollapsed,
            _prevRegions: s.regionsCollapsed,
            railCollapsed: true,
            regionsCollapsed: true,
          }
        : {
            focusMode: false,
            railCollapsed: s._prevRail ?? false,
            regionsCollapsed: s._prevRegions ?? false,
          };
    }),
  setRailCollapsed: (v) =>
    set((s) => {
      saveLayout(v, s.regionsCollapsed);
      return { railCollapsed: v };
    }),
  setRegionsCollapsed: (v) =>
    set((s) => {
      saveLayout(s.railCollapsed, v);
      return { regionsCollapsed: v };
    }),

  togglePresentation: () => set((s) => ({ presentationMode: !s.presentationMode })),
  set: (patch) => set(patch),
  setZoom: (z) => set({ zoom: Math.min(6, Math.max(0.5, z)) }),
  resetViewport: () => set({ zoom: 1, panX: 0, panY: 0 }),
  startScan: () => set({ scanning: true }),
  endScan: () => set({ scanning: false }),
}));
