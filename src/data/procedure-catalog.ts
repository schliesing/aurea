// Catálogo de procedimentos para o motor de sugestão. Faixas de material das fontes
// clínicas (pesquisa F0). Cada item liga a uma REGIÃO (RegiaoId) e às métricas que
// pode influenciar. Categorias: injetável (material em ml/U), não-cirúrgico (frascos/
// fios) e cirúrgico-encaminhamento (sem material — só hipótese, disclaimer reforçado).
// `enabledDefault` controla o que aparece por padrão; o profissional liga/desliga.

import type { RegiaoId } from "./landmarks-regioes";

export type Categoria = "injetavel" | "nao-cirurgico" | "cirurgico-encaminhamento";
export type Agente =
  | "Ácido hialurônico"
  | "Toxina botulínica"
  | "Bioestimulador"
  | "Fios de PDO"
  | "Cirurgia";

export type MetricaAfetada =
  | "tercos"
  | "quintos"
  | "simetria"
  | "nasolabial"
  | "nasofrontal"
  | "nasofacial"
  | "mentolabial"
  | "convexidade"
  | "goode"
  | "cervicomental";

export interface MaterialFaixa {
  min: number;
  tipico: number;
  max: number;
  unidade: "ml" | "U" | "frascos" | "fios";
  porLado?: boolean;
}

export interface Procedimento {
  id: string;
  nome: string;
  categoria: Categoria;
  agente: Agente;
  regiao: RegiaoId;
  metricas: MetricaAfetada[];
  /** material estimável (injetáveis/não-cirúrgicos) ou null (cirúrgico = só hipótese). */
  material: MaterialFaixa | null;
  tempoMin: [number, number];
  /** A (forte) … D (consenso). */
  evidencia: "A" | "B" | "C" | "D";
  disclaimer: string;
  enabledDefault: boolean;
  oQueFaz: string;
}

const D_INJ = "Procedimento médico injetável: riscos (incl. raros eventos vasculares). Confirmar indicação, produto registrado ANVISA e técnica em avaliação presencial.";
const D_VASC = "ZONA DE ALTO RISCO VASCULAR (periorbital): risco raro porém grave de oclusão arterial e cegueira; alta taxa de edema/efeito Tyndall. Procedimento avançado, só com profissional experiente, cânula e conhecimento anatômico. Desligado por padrão.";
const D_NCIR = "Procedimento não cirúrgico de execução médica. Resultado e duração variam; confirmar indicação em avaliação presencial.";
const D_CIR = "HIPÓTESE de conduta cirúrgica — encaminhamento. Não é indicação. Exige avaliação especializada e exames; material/risco/recuperação definidos pelo cirurgião.";
// Disclaimers vasculares ESPECÍFICOS POR SÍTIO (revisão clínica): D_VASC (periorbital) não pode
// ser reusado pro nariz — anatomia/vasos diferentes. Cada zona de perigo tem o seu.
const D_VASC_NARIZ = "ZONA DE ALTÍSSIMO RISCO VASCULAR (nariz — dorso/ponta): MAIOR risco de cegueira em preenchimento facial. As artérias nasal dorsal, nasal lateral e angular anastomosam de forma retrógrada com a artéria oftálmica/central da retina — risco raro porém catastrófico de oclusão arterial, cegueira irreversível e necrose de pele. Só profissional experiente, injeção lenta na linha média em plano profundo/supraperiosteal, com hialuronidase disponível. Desligado por padrão.";
const D_VASC_TEMPORA = "ZONA DE RISCO VASCULAR (têmpora): a veia temporal média (\"veia sentinela\", calibrosa) traz risco de embolia venosa por produto/ar; presentes ainda as artérias temporais superficial e profunda, com risco raro de oclusão arterial. Preferir plano PROFUNDO supraperiosteal (contato ósseo), injeção lenta com aspiração; evitar o plano superficial. Procedimento avançado.";
const D_VASC_NASOLABIAL = "ZONA DE RISCO VASCULAR (sulco nasolabial): trajeto da artéria facial/angular — um dos sítios mais frequentes de oclusão vascular por preenchedor, com risco de necrose de pele; pela anastomose angular↔oftálmica há risco raro de embolização retrógrada e perda visual. Preferir cânula, injeção lenta e volumes pequenos (evitar bolus profundo junto à asa nasal); ter hialuronidase disponível.";

export const PROCEDURE_CATALOG: Procedimento[] = [
  // ---- Injetáveis: Ácido hialurônico ----
  {
    id: "ah-labios", nome: "Preenchimento labial", categoria: "injetavel", agente: "Ácido hialurônico",
    regiao: "labios", metricas: ["quintos"], material: { min: 0.5, tipico: 0.8, max: 1.2, unidade: "ml" },
    tempoMin: [15, 30], evidencia: "B", disclaimer: D_INJ, enabledDefault: true,
    oQueFaz: "Volume e definição de contorno dos lábios.",
  },
  {
    id: "ah-malar", nome: "Preenchimento malar (maçãs)", categoria: "injetavel", agente: "Ácido hialurônico",
    regiao: "malar", metricas: ["quintos", "tercos"], material: { min: 1, tipico: 1.5, max: 2, unidade: "ml", porLado: true },
    tempoMin: [20, 40], evidencia: "B", disclaimer: D_INJ, enabledDefault: true,
    oQueFaz: "Projeção e suporte da região zigomática.",
  },
  {
    id: "ah-mento", nome: "Preenchimento de mento", categoria: "injetavel", agente: "Ácido hialurônico",
    regiao: "mento", metricas: ["convexidade", "tercos", "mentolabial"], material: { min: 1, tipico: 1.5, max: 3, unidade: "ml" },
    tempoMin: [20, 40], evidencia: "B", disclaimer: D_INJ, enabledDefault: true,
    oQueFaz: "Projeção do queixo e equilíbrio do terço inferior (fracionar; reavaliar entre sessões).",
  },
  {
    id: "ah-jaw", nome: "Contorno mandibular", categoria: "injetavel", agente: "Ácido hialurônico",
    regiao: "mandibula", metricas: ["tercos"], material: { min: 1, tipico: 1.5, max: 2, unidade: "ml", porLado: true },
    tempoMin: [25, 45], evidencia: "B", disclaimer: D_INJ, enabledDefault: true,
    oQueFaz: "Definição da linha da mandíbula e ângulo goníaco.",
  },
  {
    id: "ah-nasolabial", nome: "Sulco nasolabial", categoria: "injetavel", agente: "Ácido hialurônico",
    regiao: "nasolabial", metricas: [], material: { min: 0.5, tipico: 0.8, max: 1, unidade: "ml", porLado: true },
    tempoMin: [15, 30], evidencia: "B", disclaimer: D_VASC_NASOLABIAL, enabledDefault: true,
    oQueFaz: "Suavização do sulco entre nariz e boca.",
  },
  {
    id: "ah-tear", nome: "Olheira (tear trough)", categoria: "injetavel", agente: "Ácido hialurônico",
    regiao: "periorbital", metricas: [], material: { min: 0.5, tipico: 0.7, max: 1, unidade: "ml", porLado: true },
    tempoMin: [20, 35], evidencia: "C", disclaimer: D_VASC, enabledDefault: false,
    oQueFaz: "Preenchimento da depressão da pálpebra inferior (zona de alto risco vascular).",
  },
  {
    id: "ah-temporas", nome: "Preenchimento de têmporas", categoria: "injetavel", agente: "Ácido hialurônico",
    regiao: "temporas", metricas: ["quintos"], material: { min: 1, tipico: 1.5, max: 2, unidade: "ml", porLado: true },
    tempoMin: [20, 35], evidencia: "C", disclaimer: D_VASC_TEMPORA, enabledDefault: true,
    oQueFaz: "Restaura volume da fossa temporal.",
  },
  {
    id: "ah-rino", nome: "Rinomodelação (nariz não cirúrgico)", categoria: "injetavel", agente: "Ácido hialurônico",
    regiao: "nasal-dorso", metricas: ["nasofrontal", "nasofacial", "goode"], material: { min: 0.3, tipico: 0.5, max: 0.8, unidade: "ml" },
    tempoMin: [20, 40], evidencia: "C", disclaimer: D_VASC_NARIZ, enabledDefault: false,
    oQueFaz: "Camufla giba e ajusta dorso/ponta sem cirurgia (não reduz nariz).",
  },
  // ---- Injetáveis: Toxina botulínica ----
  {
    id: "btx-glabela", nome: "Toxina — glabela", categoria: "injetavel", agente: "Toxina botulínica",
    regiao: "glabela", metricas: [], material: { min: 20, tipico: 22, max: 25, unidade: "U" },
    tempoMin: [10, 20], evidencia: "A", disclaimer: D_INJ, enabledDefault: true,
    oQueFaz: "Suaviza as rugas de franzir entre as sobrancelhas.",
  },
  {
    id: "btx-frontal", nome: "Toxina — testa (frontal)", categoria: "injetavel", agente: "Toxina botulínica",
    regiao: "testa", metricas: [], material: { min: 10, tipico: 15, max: 20, unidade: "U" },
    tempoMin: [10, 20], evidencia: "A", disclaimer: D_INJ, enabledDefault: true,
    oQueFaz: "Suaviza linhas horizontais da testa.",
  },
  {
    id: "btx-pesgalinha", nome: "Toxina — pés de galinha", categoria: "injetavel", agente: "Toxina botulínica",
    regiao: "periorbital", metricas: [], material: { min: 12, tipico: 18, max: 24, unidade: "U" },
    tempoMin: [10, 20], evidencia: "A", disclaimer: D_INJ, enabledDefault: true,
    oQueFaz: "Reduz as rugas no canto externo dos olhos.",
  },
  {
    id: "btx-masseter", nome: "Toxina — masseter", categoria: "injetavel", agente: "Toxina botulínica",
    regiao: "masseter", metricas: ["quintos"], material: { min: 20, tipico: 30, max: 50, unidade: "U", porLado: true },
    tempoMin: [10, 20], evidencia: "B", disclaimer: D_INJ, enabledDefault: true,
    oQueFaz: "Afina o terço inferior e ajuda no bruxismo.",
  },
  // ---- Não-cirúrgicos avançados ----
  {
    id: "bio-face", nome: "Bioestimulador de colágeno", categoria: "nao-cirurgico", agente: "Bioestimulador",
    regiao: "malar", metricas: ["tercos"], material: { min: 1, tipico: 1.5, max: 2, unidade: "frascos" },
    tempoMin: [30, 50], evidencia: "B", disclaimer: D_NCIR, enabledDefault: false,
    oQueFaz: "Estimula colágeno para firmeza e qualidade da pele (resultado gradual).",
  },
  {
    id: "fios-mandibula", nome: "Fios de sustentação (PDO)", categoria: "nao-cirurgico", agente: "Fios de PDO",
    regiao: "mandibula", metricas: [], material: { min: 4, tipico: 6, max: 8, unidade: "fios", porLado: true },
    tempoMin: [40, 60], evidencia: "C", disclaimer: D_NCIR, enabledDefault: false,
    oQueFaz: "Reposiciona/sustenta tecidos da face inferior (efeito lifting leve).",
  },
  // ---- Cirúrgicos (hipótese / encaminhamento) ----
  {
    id: "cir-rino", nome: "Rinoplastia (encaminhamento)", categoria: "cirurgico-encaminhamento", agente: "Cirurgia",
    regiao: "nasal-dorso", metricas: ["nasofrontal", "nasofacial", "goode"], material: null,
    tempoMin: [0, 0], evidencia: "D", disclaimer: D_CIR, enabledDefault: false,
    oQueFaz: "Hipótese cirúrgica para alterar estrutura nasal (reduzir/reposicionar).",
  },
  {
    id: "cir-mento", nome: "Mentoplastia (encaminhamento)", categoria: "cirurgico-encaminhamento", agente: "Cirurgia",
    regiao: "mento", metricas: ["convexidade", "tercos"], material: null,
    tempoMin: [0, 0], evidencia: "D", disclaimer: D_CIR, enabledDefault: false,
    oQueFaz: "Hipótese cirúrgica (prótese/osteotomia) para projeção do mento.",
  },
  {
    id: "cir-lifting", nome: "Lifting facial (encaminhamento)", categoria: "cirurgico-encaminhamento", agente: "Cirurgia",
    regiao: "mandibula", metricas: ["cervicomental"], material: null,
    tempoMin: [0, 0], evidencia: "D", disclaimer: D_CIR, enabledDefault: false,
    oQueFaz: "Hipótese cirúrgica para flacidez de face/pescoço.",
  },
];

export const PROC_BY_ID: Record<string, Procedimento> = Object.fromEntries(
  PROCEDURE_CATALOG.map((p) => [p.id, p]),
);

// Contraindicações comuns por agente (auditoria clínica). Lista não exaustiva — a
// avaliação presencial é soberana. Sempre triar Transtorno Dismórfico Corporal (TDC).
export const CONTRAINDICACOES: Record<Agente, string[]> = {
  "Toxina botulínica": [
    "Gestação e lactação",
    "Doenças neuromusculares (miastenia gravis, ELA, Eaton-Lambert)",
    "Infecção/inflamação ativa no local",
    "Alergia à toxina ou a componentes da fórmula",
    "Uso de aminoglicosídeos (potencializam o efeito)",
  ],
  "Ácido hialurônico": [
    "Gestação e lactação (relativo)",
    "Infecção ativa ou herpes no local",
    "Doença autoimune/inflamatória ativa",
    "Anticoagulação/distúrbio de coagulação (relativo — risco de hematoma)",
    "Histórico de preenchedor PERMANENTE no local",
    "Tendência a queloide / hipersensibilidade",
  ],
  Bioestimulador: [
    "Gestação e lactação",
    "Doença autoimune ativa",
    "Infecção local",
    "Histórico de reação granulomatosa",
  ],
  "Fios de PDO": ["Gestação e lactação", "Infecção local", "Distúrbio de coagulação", "Doença autoimune ativa"],
  Cirurgia: ["Avaliação pré-operatória especializada (clínica, exames, risco anestésico) — fora do escopo deste app"],
};

/** Limites de segurança por sessão/janela (auditoria) — para o teto de dose somada. */
export const DOSE_CAP = {
  ah_ml_sessao: 7, // ácido hialurônico por sessão
  btx_u_90d: 400, // toxina por 90 dias
};
