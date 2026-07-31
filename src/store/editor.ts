// Estado do editor Liquify (zustand): ferramenta ativa, raio/intensidade do pincel,
// pilha de edições (undo/redo) e o comparador antes/depois.

import { create } from "zustand";
import type { EditTool, WarpEdit } from "../types";

let counter = 0;
export const nextEditId = () => `e${++counter}`;
let freePointCounter = 0;

/** Ponto arbitrário (não ligado a um índice de landmark) que o usuário adiciona clicando
 *  no rosto. Só serve de "cabo" pra criar edições de push — a posição original (x0,y0) é
 *  o que fica salvo; a posição ao vivo já-deformada é recalculada via displacementAt. */
export interface FreePoint {
  id: string;
  x0: number; // normalizado [0..1], espaço da imagem
  y0: number;
}

interface EditorState {
  active: boolean;
  tool: EditTool;
  brushRadius: number; // normalizado [0..1]
  intensity: number; // 0..1 (inflar/girar)
  edits: WarpEdit[];
  redo: WarpEdit[];
  compare: number; // 0..100 (% mostrando o "depois")
  /** regiões/procedimentos com pontos LIGADOS (só esses aparecem na foto). */
  activeRegions: string[];
  /** trava de simetria: arrastar um lado espelha no contralateral. */
  mirror: boolean;
  /** máscara por região: o warp não vaza para feições vizinhas. */
  regionLock: boolean;
  /** relevo 3D no preview (shading via z dos landmarks) — camada visual, não geométrica. */
  depth3d: boolean;
  /** pontos livres adicionados pelo usuário (efêmero — não persiste na sessão salva). */
  freePoints: FreePoint[];
  setActive: (v: boolean) => void;
  setMirror: (v: boolean) => void;
  setRegionLock: (v: boolean) => void;
  setDepth3d: (v: boolean) => void;
  toggleRegion: (id: string) => void;
  setActiveRegions: (ids: string[]) => void;
  setTool: (t: EditTool) => void;
  setBrush: (r: number) => void;
  setIntensity: (v: number) => void;
  addEdit: (e: WarpEdit) => void;
  /** Carrega um conjunto inicial de edições (ex.: PASSO 2 — simulação automática) + liga as
   *  regiões correspondentes, em UMA operação. SUBSTITUI (não mescla) e zera o redo. */
  loadEdits: (edits: WarpEdit[], regionIds: string[]) => void;
  undo: () => void;
  redoLast: () => void;
  clear: () => void;
  setCompare: (v: number) => void;
  addFreePoint: (x0: number, y0: number) => string;
  removeFreePoint: (id: string) => void;
  clearFreePoints: () => void;
}

export const useEditor = create<EditorState>((set) => ({
  active: false,
  tool: "mover",
  // 2026-07-06 (feedback do Rafa): default fino. O slider agora opera em MM REAIS no editor
  // (2–40 mm); 0.03 normalizado ≈ 9 mm — ponto de partida de trabalho detalhado.
  brushRadius: 0.03,
  intensity: 0.25,
  edits: [],
  redo: [],
  compare: 100,
  activeRegions: [],
  mirror: false,
  regionLock: true,
  // OFF por padrão (2026-07-03, feedback do Rafa): o shading do relevo deixava faixas de
  // luz "manchando" o rosto que pareciam deformação permanente (persistiam no Antes e após
  // Limpar, pois é camada VISUAL, não edição). Continua disponível no toggle do editor.
  depth3d: false,
  freePoints: [],
  setActive: (v) => set({ active: v }),
  setMirror: (v) => set({ mirror: v }),
  setRegionLock: (v) => set({ regionLock: v }),
  setDepth3d: (v) => set({ depth3d: v }),
  toggleRegion: (id) =>
    set((s) => ({
      activeRegions: s.activeRegions.includes(id)
        ? s.activeRegions.filter((r) => r !== id)
        : [...s.activeRegions, id],
    })),
  setActiveRegions: (ids) => set({ activeRegions: ids }),
  setTool: (t) => set({ tool: t }),
  // piso baixíssimo (0.005 ≈ 1,5 mm reais) p/ pincel de detalhe fino; teto 0.35.
  setBrush: (r) => set({ brushRadius: Math.min(0.35, Math.max(0.005, r)) }),
  setIntensity: (v) => set({ intensity: Math.min(1, Math.max(0.05, v)) }),
  addEdit: (e) => set((s) => ({ edits: [...s.edits, e], redo: [] })),
  loadEdits: (edits, regionIds) => set({ edits, redo: [], activeRegions: regionIds, freePoints: [] }),
  // undo/redo por AÇÃO: edições com o mesmo `group` (dabs de um traço de pincel, ou o par
  // principal+espelho) entram e saem juntas — desfazer um traço de 12 dabs é 1 clique, não 12.
  undo: () =>
    set((s) => {
      if (s.edits.length === 0) return s;
      const g = s.edits[s.edits.length - 1].group;
      let cut = s.edits.length - 1;
      if (g) while (cut > 0 && s.edits[cut - 1].group === g) cut--;
      return { edits: s.edits.slice(0, cut), redo: [...s.redo, ...s.edits.slice(cut)] };
    }),
  redoLast: () =>
    set((s) => {
      if (s.redo.length === 0) return s;
      const g = s.redo[s.redo.length - 1].group;
      let cut = s.redo.length - 1;
      if (g) while (cut > 0 && s.redo[cut - 1].group === g) cut--;
      // o traço foi empilhado no redo na ordem original — volta inteiro, na mesma ordem
      return { edits: [...s.edits, ...s.redo.slice(cut)], redo: s.redo.slice(0, cut) };
    }),
  clear: () => set({ edits: [], redo: [], freePoints: [] }),
  setCompare: (v) => set({ compare: Math.min(100, Math.max(0, v)) }),
  addFreePoint: (x0, y0) => {
    const id = `fp${++freePointCounter}`;
    set((s) => ({ freePoints: [...s.freePoints, { id, x0, y0 }] }));
    return id;
  },
  removeFreePoint: (id) => set((s) => ({ freePoints: s.freePoints.filter((p) => p.id !== id) })),
  clearFreePoints: () => set({ freePoints: [] }),
}));
