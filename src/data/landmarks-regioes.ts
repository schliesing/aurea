// Região clínica → índices de landmark representativos (centro/âncoras da área).
// Usado para: realce de área no hover, âncoras do editor liquify, e o motor de sugestão.
// Starter — expandido nas fases de editor/sugestão. Índices validados em `face-landmarks.ts`.

export type RegiaoId =
  | "testa"
  | "glabela"
  | "temporas"
  | "periorbital"
  | "malar"
  | "nasal-dorso"
  | "nasal-ponta"
  | "nasolabial"
  | "labios"
  | "mandibula"
  | "mento"
  | "masseter";

export interface RegiaoFacial {
  id: RegiaoId;
  nome: string;
  /** índices da malha que ancoram/representam a região. */
  indices: number[];
  /** lado anatômico, quando aplicável. */
  bilateral: boolean;
  /**
   * Split verificado dos índices por lado anatômico (x<0.5=direito, x>0.5=esquerdo,
   * ver convenção em face-landmarks.ts linha 5-6). Preenchido apenas nas regiões
   * bilaterais, usado por `regionCentroids` para evitar colapsar os dois lados na
   * mesma média (o que gerava centroide na linha média e classificação errada).
   */
  lados?: { direita: number[]; esquerda: number[] };
}

export const REGIOES: Record<RegiaoId, RegiaoFacial> = {
  testa: { id: "testa", nome: "Testa", indices: [10, 151, 9, 107, 336, 67, 297], bilateral: false },
  glabela: { id: "glabela", nome: "Glabela", indices: [9, 8, 168, 55, 285], bilateral: false },
  temporas: {
    id: "temporas",
    nome: "Têmporas",
    indices: [234, 454, 127, 356],
    bilateral: true,
    lados: { direita: [234, 127], esquerda: [454, 356] },
  },
  periorbital: {
    id: "periorbital",
    nome: "Periorbital (pés de galinha / olheira)",
    indices: [33, 133, 263, 362, 130, 359, 23, 253],
    bilateral: true,
    lados: { direita: [33, 133, 130, 23], esquerda: [263, 362, 359, 253] },
  },
  malar: {
    id: "malar",
    nome: "Malar (maçãs do rosto)",
    indices: [116, 345, 50, 280, 187, 411],
    bilateral: true,
    lados: { direita: [116, 50, 187], esquerda: [345, 280, 411] },
  },
  "nasal-dorso": { id: "nasal-dorso", nome: "Dorso nasal", indices: [168, 6, 197, 195], bilateral: false },
  "nasal-ponta": { id: "nasal-ponta", nome: "Ponta nasal", indices: [1, 2, 129, 358, 64, 294], bilateral: false },
  nasolabial: {
    id: "nasolabial",
    nome: "Sulco nasolabial",
    indices: [129, 358, 205, 425, 36, 266],
    bilateral: true,
    lados: { direita: [129, 205, 36], esquerda: [358, 425, 266] },
  },
  labios: { id: "labios", nome: "Lábios", indices: [0, 17, 13, 14, 61, 291], bilateral: false },
  mandibula: {
    id: "mandibula",
    nome: "Linha da mandíbula",
    indices: [172, 397, 136, 365, 150, 379],
    bilateral: true,
    lados: { direita: [172, 136, 150], esquerda: [397, 365, 379] },
  },
  mento: { id: "mento", nome: "Mento (queixo)", indices: [152, 199, 175, 18], bilateral: false },
  masseter: {
    id: "masseter",
    nome: "Masseter",
    indices: [172, 397, 215, 435],
    bilateral: true,
    lados: { direita: [172, 215], esquerda: [397, 435] },
  },
};
