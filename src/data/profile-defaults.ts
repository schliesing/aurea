// Pontos cefalométricos de perfil: rótulos + posições iniciais aproximadas (perfil
// direito, rosto apontando para a esquerda da imagem). O profissional ARRASTA cada um
// para o ponto anatômico correto sobre a foto. Ordem = de cima para baixo.

import type { ProfileLandmarks, ProfilePointId } from "../types";

export const PROFILE_LABELS: Record<ProfilePointId, string> = {
  trichion: "Tricótion",
  glabela: "Glabela",
  nasion: "Násio (raiz nasal)",
  pronasale: "Ponta do nariz",
  columela: "Columela",
  subnasale: "Subnasal",
  alar: "Crista alar",
  labioSup: "Lábio superior",
  labioInf: "Lábio inferior",
  sulcoMento: "Sulco mentolabial",
  pogonio: "Pogônio",
  menton: "Mento",
  cervical: "Ponto cervical",
  garganta: "Garganta (pescoço)",
};

export const DEFAULT_PROFILE_POINTS: ProfileLandmarks = [
  { id: "trichion", x: 0.52, y: 0.1 },
  { id: "glabela", x: 0.47, y: 0.24 },
  { id: "nasion", x: 0.44, y: 0.31 },
  { id: "pronasale", x: 0.34, y: 0.43 },
  { id: "columela", x: 0.4, y: 0.47 },
  { id: "subnasale", x: 0.43, y: 0.49 },
  { id: "alar", x: 0.46, y: 0.5 },
  { id: "labioSup", x: 0.42, y: 0.56 },
  { id: "labioInf", x: 0.43, y: 0.61 },
  { id: "sulcoMento", x: 0.46, y: 0.67 },
  { id: "pogonio", x: 0.47, y: 0.74 },
  { id: "menton", x: 0.49, y: 0.81 },
  { id: "cervical", x: 0.6, y: 0.88 },
  { id: "garganta", x: 0.55, y: 0.96 },
];
