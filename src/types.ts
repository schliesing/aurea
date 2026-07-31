// Tipos compartilhados do engine e da UI. Mantidos sem dependência de DOM
// para que o engine seja testável em Node (vitest).

/** Landmark normalizado [0..1] em x/y (origem canto superior-esquerdo da imagem).
 *  z é RATIOMÉTRICO (profundidade relativa ao centro do rosto) — nunca milímetro absoluto. */
export interface Landmark {
  x: number;
  y: number;
  z: number;
}

export type Landmarks = Landmark[]; // tamanho 478 (468 face + 10 íris)

export interface Blendshape {
  name: string;
  score: number; // 0..1
}

export type ViewKind = "frontal" | "perfil-direito" | "perfil-esquerdo";

export type SexoBiologico = "f" | "m" | "outro";

export type Etnia =
  | "caucasian"
  | "east_asian"
  | "african"
  | "mena"
  | "south_asian"
  | "latino"
  | "nao_informado";

/** Pose estimada a partir da matriz de transformação 4x4 do MediaPipe. */
export interface PoseEstimate {
  yaw: number; // graus (+ = rosto virado para a esquerda da imagem)
  pitch: number; // graus
  roll: number; // graus
  /** false quando o ângulo extrapola o que o MediaPipe mede com segurança. */
  confiavel: boolean;
  aviso?: string;
}

/** Saída crua de uma detecção (uma face). */
export interface DetectResult {
  landmarks: Landmarks;
  blendshapes: Blendshape[];
  matrix: number[]; // 16 floats, column-major (pode ser vazio se indisponível)
  pose: PoseEstimate;
  imageWidth: number;
  imageHeight: number;
}

/** Calibração de escala px→mm via referência anatômica estável. */
export interface ScaleInfo {
  mmPerPx: number;
  interCanthalPx: number;
  refMm: number;
  refLabel: string;
  confiancaMm?: number; // 0..1 — fração da medida preservada dada a pose (aditivo)
  avisoMm?: string; // aviso quando a pose degrada a precisão em mm (aditivo)
}

export type MetricStatus = "ideal" | "atencao" | "fora";

export interface TercosResult {
  t1Px: number; // superior: trichion(topo testa) → glabela
  t2Px: number; // médio: glabela → subnasal
  t3Px: number; // inferior: subnasal → mento
  ratio1: number; // t1/t2 (ideal ~1)
  ratio2: number; // t2/t3 (ideal ~1)
  status: MetricStatus;
  nota: string;
}

export interface QuintosResult {
  largurasPx: [number, number, number, number, number]; // 5 quintos, da direita p/ esquerda da face
  larguraFacePx: number;
  larguraOlhoMediaPx: number;
  ratioFifth: number; // larguraFace / (5 * larguraOlhoMedia) — ideal ~1
  ratioAlar: number; // largura alar / intercantal interna — ideal ~1
  status: MetricStatus;
  /** procedência da faixa usada (varia por sexo/etnia na base alar). */
  fonte?: Fonte;
  nota: string;
}

export interface ParSimetria {
  nome: string;
  desvioPct: number; // % da largura facial (resíduo HORIZONTAL — perpendicular ao eixo)
  cantingPct?: number; // % da largura facial (resíduo VERTICAL — ao longo do eixo; aditivo)
}

export interface SimetriaResult {
  globalPct: number; // assimetria média HORIZONTAL (% largura facial) — inalterado
  cantingPct?: number; // assimetria média VERTICAL/canting (% largura facial) — aditivo
  combinedPct?: number; // assimetria média 2D (hypot horizontal+vertical) — aditivo
  desvioMentoMm: number; // desvio lateral do mento em relação ao eixo médio
  pares: ParSimetria[];
  status: MetricStatus; // status do resíduo HORIZONTAL (globalPct) — inalterado
  statusCombinado?: MetricStatus; // status do resíduo 2D (combinedPct) — aditivo
  nota: string; // derivada de `status` — inalterada
  notaCombinada?: string; // aviso do componente vertical, só quando aplicável — aditivo
}

/** Conjunto de métricas geométricas frontais (calculado 1× por foto, cacheado). */
export interface FacialMetrics {
  scale: ScaleInfo;
  tercos: TercosResult;
  quintos: QuintosResult;
  simetria: SimetriaResult;
}

// ===== Perfil (ajuste manual de pontos + ângulos cefalométricos) =====

/** Pontos cefalométricos colocados/ajustados MANUALMENTE sobre a foto de perfil,
 *  porque o MediaPipe falha em perfil real. Coordenadas normalizadas [0..1]. */
export type ProfilePointId =
  | "trichion"
  | "glabela"
  | "nasion"
  | "pronasale"
  | "columela"
  | "subnasale"
  | "alar" // crista alar (junção ala-face) — para a razão de Goode
  | "labioSup"
  | "labioInf"
  | "sulcoMento"
  | "pogonio"
  | "menton"
  | "cervical"
  | "garganta"; // pescoço anterior (abaixo do ponto cervical) — para o ângulo cervicomental

export interface ProfilePoint {
  id: ProfilePointId;
  x: number;
  y: number;
}

export type ProfileLandmarks = ProfilePoint[];

/** Distância (com direção) de uma medida à sua faixa de referência. NUNCA agregada num
 *  escore único — isso é proibido por design (anti beauty-score). Por métrica, sempre. */
export interface DeltaFaixa {
  dir: "abaixo" | "dentro" | "acima";
  /** magnitude na MESMA unidade da métrica; 0 quando dentro da faixa. */
  mag: number;
}

/** Procedência de uma faixa de referência (auditoria LGPD + exibição). */
export interface Fonte {
  autor: string;
  ano: number;
  populacao?: string;
  /** ressalva honesta quando não há dado populacional específico. */
  nota?: string;
}

export interface AnguloResult {
  id: string;
  nome: string;
  valor: number;
  unidade: "°" | "";
  idealMin: number;
  idealMax: number;
  status: MetricStatus;
  /** desvio da faixa de referência (direção + magnitude), por métrica. */
  delta?: DeltaFaixa;
  /** procedência da faixa usada (autor/ano/população). */
  fonte?: Fonte;
  /** pontos necessários que ainda faltam (se incompleto). */
  faltam?: ProfilePointId[];
  nota: string;
}

export interface ELineResult {
  /** distância (normalizada) do lábio à linha pronasale→pogônio. + = à frente. */
  labioSup: number;
  labioInf: number;
  nota: string;
  disponivel: boolean;
}

export interface AngulosPerfilResult {
  angulos: AnguloResult[];
  eline: ELineResult;
  completo: boolean;
}

// ===== Editor Liquify / Warp =====

// "girar" (twirl) removido em 2026-07-06: nenhum procedimento de harmonização precisa de giro.
// O TIPO "twirl" em GeometricEdit é mantido só p/ compatibilidade de sessões antigas salvas.
// "esticar" (2026-07-06, POC): pincel direcional que estica a pele atravessando a ruga.
export type EditTool = "mover" | "ponto" | "inflar" | "reduzir" | "suavizar" | "esticar" | "abrandar";

/** Uma deformação GEOMÉTRICA aplicada (desloca a malha). Coordenadas/raio normalizados
 *  [0..1] no espaço da imagem. */
export interface GeometricEdit {
  id: string;
  // "stretch" (esticar): usa dx/dy como o push, mas com falloff ANISOTRÓPICO (ver field.ts) —
  // a direção da ruga é assumida perpendicular ao arraste.
  // "meshdrag" (2026-07-06): arrasto de ponto PROPAGADO PELA MALHA por distância geodésica —
  // a feição inteira acompanha, fundida com as margens (ver meshdrag.ts). Substitui o push
  // local no arrasto de pontos do editor; push continua existindo (setas, simulação automática).
  // "restore" (pincel Abrandar): ATENUA o deslocamento acumulado até aqui na pilha (estilo
  // Reconstruct do Photoshop) — usa `scale` como força 0..1; nunca desloca por si.
  type: "push" | "inflate" | "twirl" | "stretch" | "meshdrag" | "restore";
  cx: number;
  cy: number;
  dx?: number; // push / stretch / meshdrag
  dy?: number;
  scale?: number; // inflate (+cresce / −reduz) · restore (força 0..1)
  angle?: number; // twirl (rad)
  radius: number;
  /** meshdrag: landmark-âncora de onde a propagação geodésica parte. */
  anchorIndex?: number;
  /** região clínica mais próxima (rótulo) — para o readout de procedimento na F4. */
  regiao?: string;
  /** id da região clínica — usado pela máscara de gating (regionGate). */
  regiaoId?: string;
  /** id de grupo de um TRAÇO contínuo do pincel (vários dabs de um mesmo gesto) —
   *  undo/redo tratam o traço inteiro como uma ação só (comportamento Photoshop). */
  group?: string;
}

/** Um traço do pincel de suavizar — opera em PIXEL (textura), não na malha; é ortogonal
 *  ao warp geométrico. Nunca desloca landmarks, nunca entra no plano de dose/procedimentos. */
export interface SmoothStroke {
  id: string;
  type: "smooth";
  /** pontos do traço, normalizados [0..1] no espaço da imagem (x/largura, y/altura). */
  path: Array<{ x: number; y: number }>;
  /** raio do pincel, normalizado [0..1] da LARGURA da imagem (mesma convenção de `radius`). */
  radiusNorm: number;
  /** intensidade 0..1, já clampada ao teto de plausibilidade (ver engine/warp/beauty.ts). */
  intensity: number;
  /** id de grupo (traço principal + espelhado desfazem juntos). */
  group?: string;
}

/** Uma edição do editor — geométrica (desloca a malha) ou de suavização (pixel/textura).
 *  Convivem na MESMA pilha de undo/redo (ver store/editor.ts) para que Ctrl+Z desfaça a
 *  última ação de qualquer tipo. */
export type WarpEdit = GeometricEdit | SmoothStroke;
