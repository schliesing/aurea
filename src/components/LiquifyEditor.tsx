// Editor Liquify orientado a PROCEDIMENTOS. Reescrito 2026-07-06 (auditoria de design +
// engenharia, feedback do Rafa):
//  - O PALCO NUNCA MUDA DE TAMANHO: o painel de leitura é uma coluna FIXA à direita,
//    presente desde o primeiro frame (antes, aparecia sob o palco e ENCOLHIA o rosto no
//    exato momento em que a edição começava).
//  - NADA flutua sobre o rosto: dicas viram linha de status na barra (auto-some); o balão
//    sobre a testa e o badge no palco morreram.
//  - Toolbar em UMA linha: ferramentas + pincel em MM REAIS + Procedimentos ▾ + Avançado ▾.
//  - Arrastar ponto = "meshdrag": propagação GEODÉSICA pela malha facial (o rosto acompanha
//    unido, fundido com as margens — fim do calombo local).
//  - Pincel "Abrandar": atenua gradualmente a simulação (Reconstruct do Photoshop).
//  - "Esticar" agora também ATENUA a sombra da dobra (fotométrico), não só desloca pixels.

import { useEffect, useMemo, useRef, useState } from "react";
import type { EditTool, GeometricEdit, SmoothStroke } from "../types";
import { useSession } from "../store/session";
import { useEditor, nextEditId, type FreePoint } from "../store/editor";
import { useSettings } from "../store/settings";
import { useUi } from "../store/ui";
import { makeProjector, faceCropRect } from "../lib/viewport-fit";
import { mirrorSmoothStroke, distanciaMediaAoEixo, shouldMirrorSmoothing } from "../engine/warp/mirror-smooth";
import { MORPH_CONTROL_SET, MORPH_CONTROL_ID } from "../data/morph-control-points";
import { applyFieldToLandmarks, displacementAt, STRETCH_SHORT } from "../engine/warp/field";
import { regionCentroids, limitAt, clampVec } from "../engine/warp/clamps";
import { safeEdit } from "../engine/warp/jacobian";
import { registerMeshContext, nearestLandmarkIndex } from "../engine/warp/meshdrag";
import { midlineAxis } from "../engine/geometry/simetria";
import { reflectAcrossAxis, signedDistToLine, type Pt2 } from "../engine/geometry/vec";
import { computeMetrics } from "../engine/geometry/metrics";
import { suggestForRegion, hypothesesFromMetrics, gestoDaEdicao } from "../engine/suggest/engine";
import { dosePlanFromEdits, editMagnitude } from "../engine/warp/plan";
import { rebuildBeautyLayer, applySmoothDabLive, SMOOTH_MAX_RADIUS_NORM } from "../engine/warp/beauty";
import {
  INJECTION_POINT_SETS,
  resolveAnchor,
  pointSetsForProcedure,
  type ProcedurePointSet,
} from "../data/injection-points";
import { DOSE_CAP } from "../data/procedure-catalog";
import { WarpCanvas } from "./WarpCanvas";
import { StressOverlay } from "./StressOverlay";
import { CurvatureOverlay } from "./CurvatureOverlay";
import { AgeNotice } from "./AgeNotice";

/** Espelha uma edição GEOMÉTRICA sobre o eixo médio (px), para a trava de simetria
 *  bilateral. Reflete o CENTRO e, nos tipos direcionais, também a DIREÇÃO; no twirl
 *  inverte o sentido (quiralidade). Suavização nunca passa por aqui (não é espelhada). */
function mirrorEdit(e: GeometricEdit, axis: { a: Pt2; b: Pt2 }, w: number, h: number, id: string): GeometricEdit {
  const cPx = { x: e.cx * w, y: e.cy * h };
  const rc = reflectAcrossAxis(cPx, axis.a, axis.b);
  const cx = rc.x / w;
  const cy = rc.y / h;
  if (e.type === "push" || e.type === "stretch" || e.type === "meshdrag") {
    const endPx = { x: (e.cx + (e.dx ?? 0)) * w, y: (e.cy + (e.dy ?? 0)) * h };
    const re = reflectAcrossAxis(endPx, axis.a, axis.b);
    return { ...e, id, cx, cy, dx: (re.x - rc.x) / w, dy: (re.y - rc.y) / h };
  }
  if (e.type === "twirl") return { ...e, id, cx, cy, angle: -(e.angle ?? 0) };
  return { ...e, id, cx, cy };
}

/** Deslocamento máximo (normalizado pela largura da imagem) de um gesto de "Esticar". */
const STRETCH_MAX_NORM = 0.055;

/** Raio de propagação GEODÉSICA do arrasto, por conjunto anatômico (normalizado pela
 *  largura da imagem; ~0.30 norm = 91 mm num rosto real). Feições longas (mandíbula)
 *  propagam longe — a curva inteira acompanha; feições delicadas (periorbital) ficam locais. */
const MESH_DRAG_RADIUS: Record<string, number> = {
  "ah-jaw": 0.16,
  "fios-mandibula": 0.16,
  "ah-mento-lateral": 0.12,
  "ah-mento-central": 0.12,
  "ah-malar": 0.13,
  "bio-face": 0.13,
  "ah-temporas": 0.1,
  "btx-frontal": 0.11,
  "btx-masseter": 0.1,
  "btx-glabela": 0.06,
  "btx-pesgalinha": 0.05,
  "ah-tear": 0.05,
  "ah-labios": 0.055,
  "ah-rino": 0.05,
  "ah-nasolabial": 0.07,
  [MORPH_CONTROL_ID]: 0.16,
};
const MESH_DRAG_DEFAULT = 0.1;

/** Dica curta por ferramenta — vira linha de status NA BARRA (nunca sobre o rosto) e
 *  auto-some. */
const TOOL_HINTS: Record<EditTool, string> = {
  mover: "Arraste um ponto — a região acompanha unida. Setas = ajuste fino (Shift = micro).",
  ponto: "Clique no rosto para adicionar um ponto livre; clique-direito remove.",
  inflar: "Pressione e arraste sobre a região — o efeito acumula no traço.",
  reduzir: "Pressione e arraste sobre a região — o efeito acumula no traço.",
  suavizar: "Pinte a área — olhos, lábios e sobrancelhas ficam protegidos.",
  esticar: "Posicione sobre a ruga e puxe ATRAVESSANDO a dobra — a pele estica e a sombra do vinco atenua.",
  abrandar: "Pinte para reduzir gradualmente a simulação na área (restauração parcial).",
};

const TOOL_LABELS: Record<EditTool, string> = {
  mover: "Mover",
  ponto: "+ Ponto",
  inflar: "Inflar",
  reduzir: "Reduzir",
  suavizar: "Suavizar",
  esticar: "Esticar",
  abrandar: "Abrandar",
};

export function LiquifyEditor() {
  const detect = useSession((s) => s.frontal.detect);
  const metricsBase = useSession((s) => s.frontal.metrics);
  const paciente = useSession((s) => s.paciente);
  const imageUrl = useSession((s) => s.frontal.imageUrl);
  const priorBtxU = useSession((s) => s.priorBtxU);
  const modo = useSession((s) => s.modo);
  const mirrorSuavizacao = useSession((s) => s.mirrorSuavizacao);
  const {
    tool,
    brushRadius,
    intensity,
    edits,
    compare,
    activeRegions,
    addEdit,
    undo,
    redoLast,
    clear,
    setCompare,
    toggleRegion,
    setActiveRegions,
    mirror,
    regionLock,
    depth3d,
    setMirror,
    setRegionLock,
    setDepth3d,
    freePoints,
    addFreePoint,
    removeFreePoint,
    clearFreePoints,
  } = useEditor();
  const enabled = useSettings((s) => s.enabled);
  const showStress = useUi((s) => s.showStress);
  const showCurvature = useUi((s) => s.showCurvature);
  const focusMode = useUi((s) => s.focusMode);
  const setFocusMode = useUi((s) => s.setFocusMode);

  const stageRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [draft, setDraft] = useState<GeometricEdit | null>(null);
  // id: índice de landmark (number) OU id de ponto livre (string)
  const dragOrigin = useRef<{ ox: number; oy: number; id: number | string } | null>(null);
  // zoom/pan do PALCO de edição (independente da análise)
  const [view, setView] = useState({ zoom: 1, panX: 0, panY: 0 });
  const panStart = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const movedRef = useRef(false); // houve pan? então o clique NÃO aplica ferramenta (evita o "salto")
  const [selectedIdx, setSelectedIdx] = useState<number | string | null>(null);
  // popover aberto na toolbar (Procedimentos / Avançado) — um por vez
  const [pop, setPop] = useState<null | "procs" | "avancado">(null);
  // linha de status (dica da ferramenta) — some sozinha
  const [statusHint, setStatusHint] = useState<string | null>(null);

  // camada de beleza (pincel de suavizar): cópia ORIGINAL intocada (fonte de leitura do blur)
  // + canvas de TRABALHO (fonte da textura no WarpCanvas).
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const beautyCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [beautyVersion, setBeautyVersion] = useState(0);
  const smoothPathRef = useRef<Array<{ x: number; y: number }>>([]);
  const liveSmoothTs = useRef(0);
  // pincéis (inflar/reduzir/abrandar) em modo ARRASTE: grupo do traço atual + último dab
  const brushGroup = useRef<string | null>(null);
  const lastDab = useRef<{ x: number; y: number } | null>(null);
  // anel do pincel seguindo o mouse (px do palco)
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);

  // contexto da propagação geodésica (meshdrag) — 1× por detecção, ANTES de qualquer
  // displacementAt deste render (useMemo roda durante o render, antes dos filhos).
  useMemo(() => {
    if (detect) registerMeshContext(detect.landmarks);
  }, [detect]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setStage({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, [detect, img]);

  useEffect(() => {
    if (!imageUrl) return;
    const image = new Image();
    image.onload = () => {
      const original = document.createElement("canvas");
      original.width = image.naturalWidth;
      original.height = image.naturalHeight;
      original.getContext("2d")?.drawImage(image, 0, 0);
      originalCanvasRef.current = original;

      const work = document.createElement("canvas");
      work.width = image.naturalWidth;
      work.height = image.naturalHeight;
      work.getContext("2d")?.drawImage(image, 0, 0);
      beautyCanvasRef.current = work;

      setImg(image);
      setBeautyVersion((v) => v + 1);
    };
    image.src = imageUrl;
  }, [imageUrl]);

  useEffect(() => setView({ zoom: 1, panX: 0, panY: 0 }), [imageUrl]);
  useEffect(() => clearFreePoints(), [imageUrl, clearFreePoints]);

  // dica da ferramenta na LINHA DE STATUS da barra (fora do rosto) — some em 6s
  useEffect(() => {
    setStatusHint(TOOL_HINTS[tool] ?? null);
    const t = setTimeout(() => setStatusHint(null), 6000);
    return () => clearTimeout(t);
  }, [tool]);

  // zoom por roda/pinça DENTRO do palco
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const factor = ev.deltaY < 0 ? 1.12 : 1 / 1.12;
      setView((v) => ({ ...v, zoom: Math.min(6, Math.max(0.5, v.zoom * factor)) }));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [detect, img]);

  // Previsão: liga por padrão os conjuntos de pontos dos procedimentos indicados pela análise.
  useEffect(() => {
    if (!detect || activeRegions.length > 0) return;
    const hips = hypothesesFromMetrics(metricsBase, null, enabled);
    const setIds = [
      ...new Set(hips.flatMap((h) => pointSetsForProcedure(h.id).map((s) => s.id))),
    ];
    setActiveRegions(setIds.length ? setIds : INJECTION_POINT_SETS.slice(0, 2).map((s) => s.id));
  }, [detect, metricsBase, enabled, activeRegions.length, setActiveRegions]);

  const centroids = useMemo(() => (detect ? regionCentroids(detect.landmarks) : []), [detect]);
  const gateCentroids = useMemo(() => (regionLock ? centroids : undefined), [regionLock, centroids]);
  const axisPx = useMemo(
    () => (detect ? midlineAxis(detect.landmarks, detect.imageWidth, detect.imageHeight) : null),
    [detect],
  );
  // anti-dobra: o rascunho em arraste é reduzido para não inverter a malha (preview = commit).
  const safeDraft = useMemo(() => (draft ? safeEdit(edits, draft) : null), [edits, draft]);
  const allEdits = useMemo(() => (safeDraft ? [...edits, safeDraft] : edits), [edits, safeDraft]);
  const warped = useMemo(
    () => (detect ? applyFieldToLandmarks(detect.landmarks, allEdits, gateCentroids) : null),
    [detect, allEdits, gateCentroids],
  );
  const metricsWarp = useMemo(
    () =>
      warped && detect
        ? computeMetrics(warped, detect.imageWidth, detect.imageHeight, paciente.sexo, paciente.etnia)
        : null,
    [warped, detect, paciente.sexo, paciente.etnia],
  );

  const dose = useMemo(
    () =>
      detect
        ? dosePlanFromEdits(edits, detect.landmarks, enabled, priorBtxU)
        : { itens: [], totals: { ahMl: 0, btxU: 0 }, avisos: [] },
    [edits, detect, enabled, priorBtxU],
  );

  const smoothStrokes = useMemo(
    () => edits.filter((e): e is SmoothStroke => e.type === "smooth"),
    [edits],
  );
  useEffect(() => {
    const work = beautyCanvasRef.current;
    const original = originalCanvasRef.current;
    if (!work || !original || !detect) return;
    rebuildBeautyLayer(work, original, smoothStrokes, detect.imageWidth, detect.imageHeight, detect.landmarks);
    setBeautyVersion((v) => v + 1);
  }, [smoothStrokes, detect]);

  if (!detect || !img) {
    return <div className="editor-empty">Carregue a foto frontal para usar o editor.</div>;
  }

  const crop = faceCropRect(detect.landmarks);
  const proj = makeProjector({
    stageW: stage.w,
    stageH: stage.h,
    imgW: detect.imageWidth,
    imgH: detect.imageHeight,
    zoom: view.zoom,
    panX: view.panX,
    panY: view.panY,
    crop,
  });
  const mmPerPx = metricsBase?.scale.mmPerPx || 0.3; // fallback conservador se a escala faltar
  // mm por unidade NORMALIZADA de largura — converte o pincel para milímetros REAIS
  const mmPerNorm = mmPerPx * detect.imageWidth;
  const brushMm = brushRadius * mmPerNorm;
  const setBrushMm = (mm: number) =>
    useEditor.getState().setBrush(Math.min(40, Math.max(2, mm)) / mmPerNorm);

  // pontos visíveis = dos procedimentos LIGADOS (com o raio de propagação do conjunto)
  const activeSets = [...INJECTION_POINT_SETS, MORPH_CONTROL_SET].filter((s) => activeRegions.includes(s.id));
  const pontos: Array<{ key: string; idx: number; label: string; meshRadius: number }> = [];
  const pontosComputados: Array<{ id: string; label: string; x0: number; y0: number; meshRadius: number }> = [];
  for (const s of activeSets) {
    const meshRadius = MESH_DRAG_RADIUS[s.id] ?? MESH_DRAG_DEFAULT;
    for (const p of s.points) {
      const key = `${s.id}:${p.id}`;
      if (p.anchor.kind === "landmark") {
        pontos.push({ key, idx: p.anchor.landmarkIndex, label: p.label, meshRadius });
      } else {
        const r = resolveAnchor(p.anchor, detect.landmarks, mmPerPx, detect.imageWidth, detect.imageHeight);
        if (r) pontosComputados.push({ id: key, label: p.label, x0: r.x0, y0: r.y0, meshRadius });
      }
    }
  }

  const onToggleSet = (s: ProcedurePointSet) => {
    const siblingIds = pointSetsForProcedure(s.procedureId)
      .filter((o) => o.id !== s.id)
      .map((o) => o.id);
    if (!activeRegions.includes(s.id) && siblingIds.length > 0) {
      setActiveRegions([...activeRegions.filter((id) => !siblingIds.includes(id)), s.id]);
    } else {
      toggleRegion(s.id);
    }
  };

  const localXY = (e: { clientX: number; clientY: number }) => {
    const rect = stageRef.current!.getBoundingClientRect();
    return proj.unproject(e.clientX - rect.left, e.clientY - rect.top);
  };

  const isBrushTool = tool === "inflar" || tool === "reduzir" || tool === "abrandar";
  const pxPerNorm = proj.project(1, 0).x - proj.project(0, 0).x;
  const ringRadiusNorm = tool === "suavizar" ? Math.min(brushRadius, SMOOTH_MAX_RADIUS_NORM) : brushRadius;

  /** Um dab do pincel (clique ou passo do arraste), estilo Photoshop. */
  const applyBrushDab = (x: number, y: number, group: string) => {
    const lim = limitAt(x, y, centroids);
    const base = {
      id: nextEditId(),
      cx: x,
      cy: y,
      radius: brushRadius,
      regiao: lim.regiao,
      regiaoId: lim.regiaoId ?? undefined,
      group,
    };
    const edit: GeometricEdit =
      tool === "inflar"
        ? { ...base, type: "inflate", scale: intensity * 0.3 }
        : tool === "reduzir"
          ? { ...base, type: "inflate", scale: -intensity * 0.3 }
          : { ...base, type: "restore", scale: Math.min(1, intensity * 0.45) };
    commitWithMirror(safeEdit(useEditor.getState().edits, edit));
  };

  const applyLiveSmoothDab = (x: number, y: number) => {
    const work = beautyCanvasRef.current;
    const original = originalCanvasRef.current;
    if (!work || !original) return;
    applySmoothDabLive(work, original, x, y, brushRadius, intensity, detect.imageWidth, detect.imageHeight, detect.landmarks);
    const now = performance.now();
    if (now - liveSmoothTs.current > 90) {
      liveSmoothTs.current = now;
      setBeautyVersion((v) => v + 1);
    }
  };

  // arrasto de PONTO = meshdrag (propagação geodésica): o rosto acompanha unido.
  const onPointDown = (idx: number, meshRadius: number) => (e: React.PointerEvent) => {
    if (tool !== "mover") return;
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const o = detect.landmarks[idx];
    dragOrigin.current = { ox: o.x, oy: o.y, id: idx };
    setDraft({ id: nextEditId(), type: "meshdrag", anchorIndex: idx, cx: o.x, cy: o.y, dx: 0, dy: 0, radius: meshRadius });
  };

  const onFreePointDown = (fp: FreePoint) => (e: React.PointerEvent) => {
    if (tool !== "mover" && tool !== "ponto") return;
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragOrigin.current = { ox: fp.x0, oy: fp.y0, id: fp.id };
    setDraft({
      id: nextEditId(),
      type: "meshdrag",
      anchorIndex: nearestLandmarkIndex(detect.landmarks, fp.x0, fp.y0),
      cx: fp.x0,
      cy: fp.y0,
      dx: 0,
      dy: 0,
      radius: MESH_DRAG_DEFAULT,
    });
  };

  const onComputedPointDown =
    (cp: { id: string; x0: number; y0: number; meshRadius: number }) => (e: React.PointerEvent) => {
      if (tool !== "mover") return;
      e.stopPropagation();
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
      dragOrigin.current = { ox: cp.x0, oy: cp.y0, id: cp.id };
      setDraft({
        id: nextEditId(),
        type: "meshdrag",
        anchorIndex: nearestLandmarkIndex(detect.landmarks, cp.x0, cp.y0),
        cx: cp.x0,
        cy: cp.y0,
        dx: 0,
        dy: 0,
        radius: cp.meshRadius,
      });
    };

  const onStagePointerDown = (e: React.PointerEvent) => {
    setPop(null);
    if (tool === "suavizar") {
      const p = localXY(e);
      smoothPathRef.current = [p];
      applyLiveSmoothDab(p.x, p.y);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }
    if (tool === "esticar") {
      const p = localXY(e);
      dragOrigin.current = { ox: p.x, oy: p.y, id: "stretch" };
      setDraft({ id: nextEditId(), type: "stretch", cx: p.x, cy: p.y, dx: 0, dy: 0, radius: brushRadius });
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }
    if (isBrushTool) {
      const p = localXY(e);
      const group = `t${nextEditId()}`;
      brushGroup.current = group;
      lastDab.current = p;
      applyBrushDab(p.x, p.y, group);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }
    panStart.current = { x: e.clientX, y: e.clientY, panX: view.panX, panY: view.panY };
    movedRef.current = false;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onMove = (e: React.PointerEvent) => {
    if (isBrushTool || tool === "suavizar" || tool === "esticar") {
      const rect = stageRef.current?.getBoundingClientRect();
      if (rect) setCursor({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    }
    if (smoothPathRef.current.length > 0) {
      const p = localXY(e);
      const last = smoothPathRef.current[smoothPathRef.current.length - 1];
      const minSpacing = brushRadius * 0.4;
      if (Math.hypot(p.x - last.x, p.y - last.y) >= minSpacing) {
        smoothPathRef.current.push(p);
        applyLiveSmoothDab(p.x, p.y);
      }
      return;
    }
    if (brushGroup.current && lastDab.current) {
      const p = localXY(e);
      if (Math.hypot(p.x - lastDab.current.x, p.y - lastDab.current.y) >= brushRadius * 0.5) {
        lastDab.current = p;
        applyBrushDab(p.x, p.y, brushGroup.current);
      }
      return;
    }
    if (dragOrigin.current) {
      const { ox, oy } = dragOrigin.current;
      const { x, y } = localXY(e);
      if (dragOrigin.current.id === "stretch") {
        const { dx, dy } = clampVec(x - ox, y - oy, STRETCH_MAX_NORM);
        setDraft((d) => (d ? { ...d, dx, dy, radius: brushRadius } : d));
        return;
      }
      const lim = limitAt(ox, oy, centroids);
      const { dx, dy } = clampVec(x - ox, y - oy, lim.maxNorm);
      setDraft((d) => (d ? { ...d, dx, dy, regiao: lim.regiao, regiaoId: lim.regiaoId ?? undefined } : d));
      return;
    }
    if (panStart.current) {
      const ps = panStart.current;
      const ddx = e.clientX - ps.x;
      const ddy = e.clientY - ps.y;
      if (Math.abs(ddx) > 3 || Math.abs(ddy) > 3) {
        movedRef.current = true;
        setView((v) => ({ ...v, panX: ps.panX + ddx, panY: ps.panY + ddy }));
      }
    }
  };

  // grava a edição (já anti-dobra) e, com a trava de simetria, a espelhada contralateral.
  const commitWithMirror = (principal: GeometricEdit) => {
    addEdit(principal);
    if (!mirror || !axisPx || !detect) return;
    const W = detect.imageWidth;
    const H = detect.imageHeight;
    const cPx = { x: principal.cx * W, y: principal.cy * H };
    if (Math.abs(signedDistToLine(cPx, axisPx.a, axisPx.b)) < 6) return;
    const raw = mirrorEdit(principal, axisPx, W, H, nextEditId());
    // meshdrag espelhado precisa da ÂNCORA contralateral (o landmark homólogo mais próximo
    // do centro refletido) — a propagação geodésica parte de lá.
    if (raw.type === "meshdrag") raw.anchorIndex = nearestLandmarkIndex(detect.landmarks, raw.cx, raw.cy);
    const lim = limitAt(raw.cx, raw.cy, centroids);
    const mir = { ...raw, regiao: lim.regiao, regiaoId: lim.regiaoId ?? undefined };
    addEdit(safeEdit(useEditor.getState().edits, mir));
  };

  const onUp = () => {
    if (brushGroup.current) {
      brushGroup.current = null;
      lastDab.current = null;
      setDraft(null);
      panStart.current = null;
      return;
    }
    if (dragOrigin.current?.id === "stretch") {
      if (safeDraft && editMagnitude(safeDraft) > 0.001) {
        const g = `st${nextEditId()}`;
        const st = { ...safeDraft, group: g };
        commitWithMirror(st);
        // ATENUAÇÃO FOTOMÉTRICA DO VALE: esticar a pele de verdade ABRE a dobra e a sombra
        // some — warp puro só deslocaria a sombra. Suaviza AO LONGO da linha da ruga
        // (perpendicular ao arraste), proporcional ao estiramento, no MESMO grupo (1 undo).
        const ex = st.dx ?? 0;
        const ey = st.dy ?? 0;
        const mag = Math.hypot(ex, ey);
        if (mag > 1e-6) {
          const wx = -ey / mag;
          const wy = ex / mag;
          const span = st.radius * 1.05;
          const path = [-1, -0.5, 0, 0.5, 1].map((t) => ({ x: st.cx + wx * span * t, y: st.cy + wy * span * t }));
          addEdit({
            id: nextEditId(),
            type: "smooth",
            path,
            radiusNorm: st.radius * STRETCH_SHORT * 0.85,
            intensity: Math.min(0.6, 0.25 + (mag / STRETCH_MAX_NORM) * 0.35),
            group: g,
          });
        }
      }
      setDraft(null);
      dragOrigin.current = null;
      panStart.current = null;
      return;
    }
    if (smoothPathRef.current.length > 0) {
      const path = smoothPathRef.current;
      smoothPathRef.current = [];
      const g = `s${nextEditId()}`;
      const stroke: SmoothStroke = { id: nextEditId(), type: "smooth", path, radiusNorm: brushRadius, intensity, group: g };
      addEdit(stroke);
      if (mirror && shouldMirrorSmoothing(modo, mirrorSuavizacao) && axisPx && detect) {
        const W = detect.imageWidth;
        const H = detect.imageHeight;
        if (distanciaMediaAoEixo(stroke, axisPx, W, H) >= 6) {
          addEdit({ ...mirrorSmoothStroke(stroke, axisPx, W, H, nextEditId()), group: g });
        }
      }
    } else if (dragOrigin.current) {
      const moveu = !!safeDraft && (Math.abs(safeDraft.dx ?? 0) > 0.001 || Math.abs(safeDraft.dy ?? 0) > 0.001);
      if (moveu) commitWithMirror(safeDraft!);
      setSelectedIdx(dragOrigin.current.id);
      stageRef.current?.focus();
    }
    setDraft(null);
    dragOrigin.current = null;
    panStart.current = null;
  };

  const onStageClick = (e: React.MouseEvent) => {
    if (movedRef.current) {
      movedRef.current = false;
      return;
    }
    if (tool === "mover") {
      setSelectedIdx(null);
      return;
    }
    if (tool === "ponto") {
      const { x, y } = localXY(e);
      const id = addFreePoint(x, y);
      setSelectedIdx(id);
      stageRef.current?.focus();
      return;
    }
  };

  // ajuste fino do ponto selecionado por setas (Shift = passo menor) + [ ] p/ o pincel.
  const NUDGE_MAP: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  };
  const onStageKey = (e: React.KeyboardEvent) => {
    // [ e ] ajustam o pincel em mm (padrão Photoshop), com qualquer ferramenta
    if (e.key === "[" || e.key === "]") {
      e.preventDefault();
      setBrushMm(brushMm + (e.key === "]" ? 1 : -1));
      return;
    }
    if (selectedIdx == null || (tool !== "mover" && tool !== "ponto")) return;
    const dir = NUDGE_MAP[e.key];
    if (!dir) return;
    let ox: number;
    let oy: number;
    let anchorIdx: number;
    let meshRadius = MESH_DRAG_DEFAULT;
    if (typeof selectedIdx === "number") {
      const o = detect.landmarks[selectedIdx];
      ox = o.x;
      oy = o.y;
      anchorIdx = selectedIdx;
      meshRadius = pontos.find((p) => p.idx === selectedIdx)?.meshRadius ?? MESH_DRAG_DEFAULT;
    } else {
      const fp = freePoints.find((f) => f.id === selectedIdx);
      const cp = fp ?? pontosComputados.find((c) => c.id === selectedIdx);
      if (!cp) return;
      ox = cp.x0;
      oy = cp.y0;
      anchorIdx = nearestLandmarkIndex(detect.landmarks, ox, oy);
      const comp = pontosComputados.find((c) => c.id === selectedIdx);
      if (comp) meshRadius = comp.meshRadius;
    }
    e.preventDefault();
    const step = e.shiftKey ? 0.0004 : 0.0014;
    const lim = limitAt(ox, oy, centroids);
    const { dx, dy } = clampVec(dir[0] * step, dir[1] * step, lim.maxNorm);
    const edit: GeometricEdit = {
      id: nextEditId(),
      type: "meshdrag",
      anchorIndex: anchorIdx,
      cx: ox,
      cy: oy,
      dx,
      dy,
      radius: meshRadius,
      regiao: lim.regiao,
      regiaoId: lim.regiaoId ?? undefined,
    };
    commitWithMirror(safeEdit(edits, edit));
  };

  // readout + sugestão da última edição GEOMÉTRICA (suavização/abrandar não têm região)
  const lastGeo =
    [...allEdits].reverse().find((e): e is GeometricEdit => e.type !== "smooth" && e.type !== "restore") ?? null;
  const lastMag = lastGeo ? editMagnitude(lastGeo) : 0;
  const lastDispMm = lastMag * detect.imageWidth * mmPerPx;
  const lim = lastGeo ? limitAt(lastGeo.cx, lastGeo.cy, centroids) : null;
  const suggestions =
    lastGeo && lim
      ? suggestForRegion(lim.regiaoId, lastMag, lim.maxNorm, lastDispMm, lim.regiao, enabled, 1, gestoDaEdicao(lastGeo))
      : [];
  const atenuada = !!draft && !!safeDraft && editMagnitude(safeDraft) < editMagnitude(draft) - 1e-4;
  const deltaTerco = metricsBase && metricsWarp ? metricsWarp.tercos.ratio2 - metricsBase.tercos.ratio2 : 0;
  const activeCount = activeRegions.filter((id) => id !== MORPH_CONTROL_ID).length;

  return (
    <div className="liquify">
      {pop && <div className="pop-backdrop" onClick={() => setPop(null)} />}

      <div className="editor-side">
        <div className="liquify-tools">
          <div className="tool-seg">
            {(["mover", "ponto", "inflar", "reduzir", "suavizar", "esticar", "abrandar"] as const).map((t) => (
              <button
                key={t}
                className={`tool ${tool === t ? "on" : ""}`}
                title={TOOL_HINTS[t]}
                onClick={() => useEditor.getState().setTool(t)}
              >
                {TOOL_LABELS[t]}
              </button>
            ))}
          </div>
          <label className="mini-range" title="Tamanho do pincel em milímetros reais ([ e ] no teclado)">
            Pincel
            <input type="range" min={2} max={40} step={1} value={Math.round(brushMm)} onChange={(e) => setBrushMm(+e.target.value)} />
            <span className="mini-range-val">{Math.round(brushMm)} mm</span>
          </label>
          <label className="mini-range">
            Intens.
            <input type="range" min={0.05} max={1} step={0.05} value={intensity} onChange={(e) => useEditor.getState().setIntensity(+e.target.value)} />
          </label>
          <div className="tool-seg">
            <button className="tool" onClick={undo} disabled={edits.length === 0} title="Desfazer (traço inteiro)">↶</button>
            <button className="tool" onClick={redoLast} title="Refazer">↷</button>
            <button className="tool" onClick={clear} disabled={edits.length === 0}>Limpar</button>
          </div>

          <div className="pop-wrap">
            <button className={`tool ${pop === "procs" ? "on" : ""}`} onClick={() => setPop(pop === "procs" ? null : "procs")}>
              Procedimentos ({activeCount}) ▾
            </button>
            {pop === "procs" && (
              <div className="tool-pop">
                <span className="tool-pop-cap">Pontos por procedimento</span>
                {INJECTION_POINT_SETS.filter((s) => enabled[s.procedureId]).map((s) => (
                  <button
                    key={s.id}
                    className={`proc-chip risco-${s.riskTier} ${activeRegions.includes(s.id) ? "on" : ""}`}
                    onClick={() => onToggleSet(s)}
                    title={s.riskTier === "alto" ? "Zona de alto risco vascular — cautela redobrada" : undefined}
                  >
                    {s.chipLabel}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pop-wrap">
            <button className={`tool ${pop === "avancado" ? "on" : ""}`} onClick={() => setPop(pop === "avancado" ? null : "avancado")}>
              Avançado ▾
            </button>
            {pop === "avancado" && (
              <div className="tool-pop">
                <button className={`tool ${mirror ? "on" : ""}`} onClick={() => setMirror(!mirror)} title="Espelha a edição no lado oposto (trava de simetria)">⇋ Espelho bilateral</button>
                <button className={`tool ${regionLock ? "on" : ""}`} onClick={() => setRegionLock(!regionLock)} title="Impede o warp de vazar para feições vizinhas">⊞ Travar região</button>
                <button className={`tool ${depth3d ? "on" : ""}`} onClick={() => setDepth3d(!depth3d)} title="Relevo do rosto no preview (brilho médio preservado)">◐ Relevo 3D</button>
                <button className={`tool ${showStress ? "on" : ""}`} onClick={() => useUi.getState().set({ showStress: !showStress })} title="Mapa técnico: onde a simulação está muito esticada">▦ Estresse (técnico)</button>
                <button className={`tool ${showCurvature ? "on" : ""}`} onClick={() => useUi.getState().set({ showCurvature: !showCurvature })} title="Mapa técnico: curvatura da superfície (âmbar = ressalto, azul = sulco)">◑ Curvatura (técnico)</button>
              </div>
            )}
          </div>

          {statusHint && <span className="editor-status">{statusHint}</span>}
        </div>
      </div>

      <div
        ref={stageRef}
        className={`liquify-stage tool-${tool}`}
        tabIndex={0}
        onPointerDown={onStagePointerDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={() => setCursor(null)}
        onClick={onStageClick}
        onKeyDown={onStageKey}
      >
        <WarpCanvas
          image={img}
          edits={edits}
          draft={safeDraft}
          compare={compare}
          stageW={stage.w}
          stageH={stage.h}
          crop={crop}
          centroids={gateCentroids}
          zoom={view.zoom}
          panX={view.panX}
          panY={view.panY}
          textureSource={(compare === 0 ? originalCanvasRef.current : beautyCanvasRef.current) ?? undefined}
          beautyVersion={beautyVersion}
          landmarks={detect.landmarks}
          depth3d={depth3d}
        />

        {(isBrushTool || tool === "suavizar" || tool === "esticar") && cursor && pxPerNorm > 0 && (
          <div
            className={`brush-ring ${tool === "suavizar" || tool === "abrandar" ? "soft" : ""}`}
            style={{
              left: cursor.x,
              top: cursor.y,
              width: ringRadiusNorm * pxPerNorm * 2,
              height: ringRadiusNorm * pxPerNorm * 2,
            }}
            aria-hidden
          />
        )}

        {showStress && (
          <StressOverlay
            imgW={detect.imageWidth}
            imgH={detect.imageHeight}
            stageW={stage.w}
            stageH={stage.h}
            edits={allEdits}
            crop={crop}
            zoom={view.zoom}
            panX={view.panX}
            panY={view.panY}
          />
        )}

        {showCurvature && (
          <CurvatureOverlay
            landmarks={detect.landmarks}
            imgW={detect.imageWidth}
            imgH={detect.imageHeight}
            stageW={stage.w}
            stageH={stage.h}
            crop={crop}
            zoom={view.zoom}
            panX={view.panX}
            panY={view.panY}
          />
        )}

        <div
          className="liq-zoom"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          <button className="lz-btn" title="Reduzir zoom" onClick={() => setView((v) => ({ ...v, zoom: Math.max(0.5, v.zoom / 1.2) }))}>−</button>
          <span className="lz-val">{Math.round(view.zoom * 100)}%</span>
          <button className="lz-btn" title="Ampliar zoom" onClick={() => setView((v) => ({ ...v, zoom: Math.min(6, v.zoom * 1.2) }))}>+</button>
          <button className="lz-btn" title="Ajustar à tela" onClick={() => setView({ zoom: 1, panX: 0, panY: 0 })}>⟳</button>
          <button
            className={`lz-btn ${focusMode ? "on" : ""}`}
            title={focusMode ? "Sair da tela cheia (ESC)" : "Expandir — foco no rosto (tela cheia)"}
            onClick={() => setFocusMode(!focusMode)}
          >
            ⤢
          </button>
        </div>
        <AgeNotice compact />

        {tool === "mover" &&
          warped &&
          pontos.map(({ key, idx, label, meshRadius }) => {
            const p = proj.project(warped[idx].x, warped[idx].y);
            return (
              <button
                key={key}
                className={`liq-point ${idx === selectedIdx ? "sel" : ""}`}
                style={{ left: p.x, top: p.y }}
                title={label}
                onPointerDown={onPointDown(idx, meshRadius)}
                onClick={(e) => e.stopPropagation()}
              >
                <span className="lp-dot" />
              </button>
            );
          })}

        {tool === "mover" &&
          pontosComputados.map((cp) => {
            const { dx, dy } = displacementAt(allEdits, cp.x0, cp.y0, gateCentroids);
            const p = proj.project(cp.x0 + dx, cp.y0 + dy);
            return (
              <button
                key={cp.id}
                className={`liq-point liq-point-computed ${cp.id === selectedIdx ? "sel" : ""}`}
                style={{ left: p.x, top: p.y }}
                title={cp.label}
                onPointerDown={onComputedPointDown(cp)}
                onClick={(e) => e.stopPropagation()}
              >
                <span className="lp-dot" />
              </button>
            );
          })}

        {(tool === "mover" || tool === "ponto") &&
          freePoints.map((fp) => {
            const { dx, dy } = displacementAt(allEdits, fp.x0, fp.y0, gateCentroids);
            const p = proj.project(fp.x0 + dx, fp.y0 + dy);
            return (
              <button
                key={fp.id}
                className={`liq-point liq-point-free ${fp.id === selectedIdx ? "sel" : ""}`}
                style={{ left: p.x, top: p.y }}
                title="Ponto livre — clique-direito remove"
                onPointerDown={onFreePointDown(fp)}
                onClick={(e) => e.stopPropagation()}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  removeFreePoint(fp.id);
                  if (selectedIdx === fp.id) setSelectedIdx(null);
                }}
              >
                <span className="lp-dot lp-dot-free" />
              </button>
            );
          })}

        {/* modo foco: o paciente vê o rosto + UM controle — o comparador, grande, embaixo */}
        {focusMode && (
          <div className="focus-compare" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            <span className={compare === 0 ? "on" : ""}>Antes</span>
            <input type="range" min={0} max={100} value={compare} onChange={(e) => setCompare(+e.target.value)} />
            <span className={compare === 100 ? "on" : ""}>Depois</span>
          </div>
        )}
      </div>

      {/* painel do PROFISSIONAL: coluna FIXA à direita, presente desde o primeiro frame —
          o palco nunca muda de tamanho quando a edição começa (era a queixa nº 1). */}
      <div className="liq-side">
        <label className="compare">
          <span className="cmp-cap">Comparar simulação</span>
          <div className="cmp-row">
            <span className={compare === 0 ? "on" : ""}>Antes</span>
            <input type="range" min={0} max={100} value={compare} onChange={(e) => setCompare(+e.target.value)} />
            <span className={compare === 100 ? "on" : ""}>Depois</span>
          </div>
        </label>

        {selectedIdx != null && (
          <div className="liq-selhint">
            Ponto selecionado — mova com <b>← ↑ → ↓</b> <small>(Shift = micro)</small>
          </div>
        )}

        <div className="liq-readout">
          {lastGeo ? (
            <>
              <span className="ro-line">
                <b>{lim?.regiao ?? "—"}</b> · {lastDispMm.toFixed(1)} mm
              </span>
              {suggestions[0] && (
                <>
                  <span className="ro-line">
                    <b>{suggestions[0].nome}</b>
                    {suggestions[0].materialTexto ? ` · ${suggestions[0].materialTexto}` : ""}
                    <span className={`fid-badge ${suggestions[0].tier.toLowerCase()}`}>
                      {suggestions[0].tier === "HYPOTHESIS" ? "hipótese" : `${suggestions[0].fidelidade}%`}
                    </span>
                  </span>
                  {suggestions[0].contraindicacoes.length > 0 && (
                    <details className="contraind-details">
                      <summary>⚠ Contraindicações ({suggestions[0].contraindicacoes.length})</summary>
                      <p>{suggestions[0].contraindicacoes.join(", ")}</p>
                    </details>
                  )}
                </>
              )}
              {Math.abs(deltaTerco) >= 0.01 && metricsBase && metricsWarp && (
                <span className="liq-delta ro-line">
                  terço inf. {metricsBase.tercos.ratio2.toFixed(2)}→{metricsWarp.tercos.ratio2.toFixed(2)}
                </span>
              )}
              {atenuada && (
                <span className="ro-line ro-soft" title="A simulação foi limitada para manter o resultado plausível (anti-dobra).">
                  limite de plausibilidade atingido
                </span>
              )}
            </>
          ) : pontos.length === 0 && pontosComputados.length === 0 && tool === "mover" ? (
            <span className="liq-hint">Ative um procedimento em “Procedimentos ▾” para mostrar os pontos.</span>
          ) : (
            <span className="liq-hint">Arraste um ponto para simular.</span>
          )}
        </div>

        {(dose.totals.ahMl > 0 || dose.totals.btxU > 0) && (
          <div className={`dose-line ${dose.avisos.length ? "over" : ""}`} title={dose.avisos.join("\n")}>
            <span className="dose-cap">Dose somada do plano:</span>
            {dose.totals.ahMl > 0 && <span className="dose-pill">AH {dose.totals.ahMl.toFixed(1)} ml</span>}
            {dose.totals.btxU > 0 && (
              <span className="dose-pill">
                Toxina {priorBtxU > 0 ? `${priorBtxU}+${dose.totals.btxU}=${priorBtxU + dose.totals.btxU}` : dose.totals.btxU} U
                {priorBtxU > 0 ? ` (janela 90d / ${DOSE_CAP.btx_u_90d} U)` : ""}
              </span>
            )}
            {dose.avisos.length > 0 && <span className="dose-warn">⚠ acima do teto de segurança</span>}
          </div>
        )}
      </div>
    </div>
  );
}
