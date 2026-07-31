// Ângulos cefalométricos de PERFIL, calculados a partir dos pontos colocados
// manualmente pelo profissional (o MediaPipe não marca perfil real). Ângulos são
// invariantes à escala — não precisam de calibração mm. Cada ângulo declara os pontos
// de que precisa; se faltam, é marcado como incompleto (sem chutar valor).

import type {
  AnguloResult,
  AngulosPerfilResult,
  ELineResult,
  Etnia,
  ProfileLandmarks,
  ProfilePointId,
  SexoBiologico,
} from "../../types";
import { faixaIdeal, type MetricaPerfil } from "../../data/ethnicity-norms";
import { angleAt, deltaFaixa, dist, signedDistToLine, statusFaixa, type Pt2 } from "./vec";

// Desnormaliza X pela proporção da imagem (aspect = w/h) — necessário para ângulos e,
// principalmente, para RAZÕES (Goode): numa foto não-quadrada o eixo x está "comprimido"
// e mediria projeções/ângulos errados. Default aspect=1 (imagem quadrada) preserva o legado.
function indexar(pts: ProfileLandmarks, aspect: number): Partial<Record<ProfilePointId, Pt2>> {
  const map: Partial<Record<ProfilePointId, Pt2>> = {};
  for (const p of pts) map[p.id] = { x: p.x * aspect, y: p.y };
  return map;
}

function faltantes(
  map: Partial<Record<ProfilePointId, Pt2>>,
  ids: ProfilePointId[],
): ProfilePointId[] {
  return ids.filter((id) => !map[id]);
}

function angleBetweenLines(a: Pt2, b: Pt2, c: Pt2, d: Pt2): number {
  const v1x = b.x - a.x;
  const v1y = b.y - a.y;
  const v2x = d.x - c.x;
  const v2y = d.y - c.y;
  const dot = v1x * v2x + v1y * v2y;
  const m1 = Math.hypot(v1x, v1y);
  const m2 = Math.hypot(v2x, v2y);
  if (m1 === 0 || m2 === 0) return NaN;
  const cos = Math.min(1, Math.max(-1, dot / (m1 * m2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

interface AngSpec {
  id: string;
  nome: string;
  metrica: MetricaPerfil;
  /** "°" para ângulos; "" para razões adimensionais (Goode). */
  unidade: "°" | "";
  precisa: ProfilePointId[];
  calc: (m: Partial<Record<ProfilePointId, Pt2>>) => number;
  notaFora: (valor: number, min: number, max: number) => string;
}

const SPECS: AngSpec[] = [
  {
    id: "nasofrontal",
    nome: "Ângulo nasofrontal",
    metrica: "nasofrontal",
    unidade: "°",
    precisa: ["glabela", "nasion", "pronasale"],
    calc: (m) => angleAt(m.glabela!, m.nasion!, m.pronasale!),
    notaFora: (v, _min, max) =>
      v > max ? "Raiz nasal rasa/ângulo aberto." : "Raiz nasal profunda/ângulo fechado.",
  },
  {
    id: "nasolabial",
    nome: "Ângulo nasolabial",
    metrica: "nasolabial",
    unidade: "°",
    precisa: ["columela", "subnasale", "labioSup"],
    calc: (m) => angleAt(m.columela!, m.subnasale!, m.labioSup!),
    notaFora: (v, _min, max) =>
      v > max ? "Ponta nasal mais rotacionada para cima." : "Ponta nasal mais caída/rotação para baixo.",
  },
  {
    id: "nasofacial",
    nome: "Ângulo nasofacial",
    metrica: "nasofacial",
    unidade: "°",
    precisa: ["glabela", "pogonio", "nasion", "pronasale"],
    calc: (m) => angleBetweenLines(m.glabela!, m.pogonio!, m.nasion!, m.pronasale!),
    notaFora: (v, _min, max) => (v > max ? "Dorso nasal mais projetado." : "Dorso nasal menos projetado."),
  },
  {
    id: "mentolabial",
    nome: "Ângulo mentolabial",
    metrica: "mentolabial",
    unidade: "°",
    precisa: ["labioInf", "sulcoMento", "pogonio"],
    calc: (m) => angleAt(m.labioInf!, m.sulcoMento!, m.pogonio!),
    notaFora: (v, _min, max) => (v > max ? "Sulco mentolabial raso." : "Sulco mentolabial profundo."),
  },
  {
    id: "convexidade",
    nome: "Ângulo facial (tecido mole, G-Sn-Pog)",
    metrica: "convexidade",
    unidade: "°",
    precisa: ["glabela", "subnasale", "pogonio"],
    calc: (m) => angleAt(m.glabela!, m.subnasale!, m.pogonio!),
    notaFora: (v, min, _max) =>
      v < min ? "Perfil mais convexo (mento posteriorizado/retrognata)." : "Perfil mais reto/côncavo.",
  },
  {
    // Razão de Goode: projeção da ponta nasal ÷ comprimento nasal. Adimensional → invariante
    // à escala, mas DEPENDE do aspect (já corrigido em indexar). Construção (3-4-5 de Crumley):
    //   L = |nasion → pronasale| (comprimento); P = distância perpendicular da ponta (pronasale)
    //   à LINHA ALAR-FACIAL = reta pela crista alar, paralela ao eixo facial (nasion→subnasale).
    // Ideal 0.55–0.60 (Powell & Humphreys 1984; Crumley & Lanser 1988).
    id: "goode",
    nome: "Razão de Goode (projeção nasal)",
    metrica: "goode",
    unidade: "",
    precisa: ["nasion", "pronasale", "subnasale", "alar"],
    calc: (m) => {
      const eixo = { x: m.subnasale!.x - m.nasion!.x, y: m.subnasale!.y - m.nasion!.y };
      const alarFacialFim = { x: m.alar!.x + eixo.x, y: m.alar!.y + eixo.y };
      const projecao = Math.abs(signedDistToLine(m.pronasale!, m.alar!, alarFacialFim));
      const comprimento = dist(m.nasion!, m.pronasale!);
      return comprimento === 0 ? NaN : projecao / comprimento;
    },
    notaFora: (v, _min, max) =>
      v > max ? "Ponta nasal mais projetada que a faixa." : "Ponta nasal menos projetada que a faixa.",
  },
  {
    // Ângulo cervicomental (perfil do pescoço): vértice no ponto cervical, entre o contorno
    // submental (→ mento) e a linha do pescoço (→ garganta). MUITO sensível à POSTURA — só vale
    // com a cabeça em horizontal de Frankfort. Faixa por sexo (Ellenbogen 1980; Naini 2011).
    id: "cervicomental",
    nome: "Ângulo cervicomental",
    metrica: "cervicomental",
    unidade: "°",
    precisa: ["menton", "cervical", "garganta"],
    calc: (m) => angleAt(m.menton!, m.cervical!, m.garganta!),
    notaFora: (v, min, _max) =>
      v < min
        ? "Ângulo fechado (acúmulo submentual / queixo retraído) — confirmar postura."
        : "Ângulo aberto (pescoço mais reto) — confirmar postura.",
  },
];

export function computeAngulosPerfil(
  pts: ProfileLandmarks,
  sexo: SexoBiologico,
  etnia: Etnia,
  aspect = 1,
): AngulosPerfilResult {
  const map = indexar(pts, aspect);
  const angulos: AnguloResult[] = SPECS.map((spec) => {
    const faltam = faltantes(map, spec.precisa);
    const { min, max, fonte } = faixaIdeal(spec.metrica, sexo, etnia);
    if (faltam.length > 0) {
      return {
        id: spec.id,
        nome: spec.nome,
        valor: NaN,
        unidade: spec.unidade,
        idealMin: min,
        idealMax: max,
        status: "atencao",
        fonte,
        faltam,
        nota: "Posicione os pontos necessários no perfil.",
      };
    }
    const valor = spec.calc(map);
    const status = statusFaixa(valor, min, max);
    const nota =
      status === "ideal"
        ? "Dentro da faixa de referência."
        : spec.notaFora(valor, min, max);
    return {
      id: spec.id,
      nome: spec.nome,
      valor,
      unidade: spec.unidade,
      idealMin: min,
      idealMax: max,
      status,
      delta: deltaFaixa(valor, min, max),
      fonte,
      nota,
    };
  });

  const completo = angulos.every((a) => !a.faltam || a.faltam.length === 0);
  return { angulos, eline: computeEline(map), completo };
}

/** Linha E de Ricketts: posição dos lábios em relação à reta pronasale→pogônio.
 *  Sem escala mm no perfil, reportamos a relação (à frente/sobre/atrás). Ideal: lábios
 *  levemente atrás da linha (varia por etnia — não aplicar norma única). */
function computeEline(map: Partial<Record<ProfilePointId, Pt2>>): ELineResult {
  const { pronasale, pogonio, labioSup, labioInf } = map;
  if (!pronasale || !pogonio || !labioSup || !labioInf) {
    return { labioSup: NaN, labioInf: NaN, disponivel: false, nota: "Posicione ponta nasal, pogônio e lábios." };
  }
  // sinal: + = lábio à FRENTE da linha (protrusão). Normaliza pela direção nariz→queixo.
  const dSup = signedDistToLine(labioSup, pronasale, pogonio);
  const dInf = signedDistToLine(labioInf, pronasale, pogonio);
  // o lado "frente" é onde a face aponta; usa a média dos lábios como referência de sinal
  const frente = Math.sign(dSup + dInf) || 1;
  const sup = dSup * frente;
  const inf = dInf * frente;
  const protruso = sup > 0.012 || inf > 0.012;
  const retraido = sup < -0.02 && inf < -0.02;
  const nota = protruso
    ? "Lábios à frente da linha E (perfil mais protruso) — referência relativa, varia por etnia."
    : retraido
      ? "Lábios bem atrás da linha E (perfil mais retraído)."
      : "Lábios próximos/levemente atrás da linha E (relação equilibrada).";
  return { labioSup: sup, labioInf: inf, disponivel: true, nota };
}
