// Resumo para o PACIENTE (Fase 3 — Modo Apresentação e resumo compartilhável). Traduz os achados
// prioritários (prioritizeFindings) para uma linguagem simples, acolhedora e honesta — sem número
// cru, sem jargão e, sobretudo, sem patologizar.
//
// ⛔ GUARDRAIL (o mais forte do produto): NUNCA "defeito", "corrigir", "problema", "feio", nem
// escore de beleza. A referência é a MÉDIA de uma população; fugir dela é, quase sempre, variação
// NORMAL. Toda leitura é "ponto para conversar na consulta", nunca um diagnóstico ou promessa.

import type { PrioritySummary } from "./priority-findings";
import type { RegiaoAnatomica } from "../engine/suggest/autoanalise";

export interface PatientLine {
  regiao: RegiaoAnatomica;
  /** frase em linguagem simples, sem número cru nem jargão. */
  texto: string;
  /** true quando é um ponto que vale conversar (achado "fora"); false para "atenção" leve. */
  destaque: boolean;
}

export interface PatientSummary {
  /** abertura honesta: é uma simulação aproximada, não uma promessa de resultado. */
  intro: string;
  /** confiança da análise em linguagem de paciente ("boa"/"parcial") + o que fazer se parcial. */
  confiancaTexto: string;
  /** os achados traduzidos (só os prioritários já selecionados). */
  pontos: PatientLine[];
  /** true quando nada se destacou (tudo dentro da variação comum). */
  tudoNaFaixa: boolean;
  /** fecho: nada substitui a avaliação presencial. */
  rodape: string;
  /** selo sempre visível na apresentação. */
  selo: string;
}

/** Descrição amigável de cada região (o "o quê", sem medida). */
const DESC_REGIAO: Record<RegiaoAnatomica, string> = {
  testa: "as proporções da testa",
  periorbital: "a região ao redor dos olhos",
  nariz: "as proporções do nariz",
  malar: "as maçãs do rosto",
  mandibula: "o contorno da mandíbula",
  mento: "o queixo e o equilíbrio do terço inferior do rosto",
  simetria: "o equilíbrio entre os dois lados do rosto",
};

const SELO = "Simulação aproximada — não é diagnóstico nem promessa de resultado.";

function linhaPaciente(regiao: RegiaoAnatomica, destaque: boolean): string {
  const desc = DESC_REGIAO[regiao];
  if (destaque) {
    // achado "fora": convida à conversa, sem alarmar nem patologizar
    return `Notamos que ${desc} fogem um pouco da média de referência — é um ponto que dá para conversar na consulta. Sair da média, aqui, muitas vezes é uma característica sua, e não algo que precise mudar.`;
  }
  // "atenção" leve
  return `${desc.charAt(0).toUpperCase() + desc.slice(1)} estão bem perto da média — um detalhe pequeno, dentro do que é comum.`;
}

/**
 * Monta o resumo do paciente a partir dos achados prioritários. Puro e testável.
 * @param resumo saída de prioritizeFindings.
 * @param nome primeiro nome do paciente (opcional) — só personaliza a abertura.
 */
export function buildPatientSummary(resumo: PrioritySummary, nome?: string): PatientSummary {
  const saudacao = nome && nome.trim() ? `${nome.trim()}, ` : "";
  const intro =
    `${saudacao}o que você vê aqui é uma ` +
    `simulação aproximada baseada em medidas do seu rosto — serve para conversarmos juntos, ` +
    `não é uma promessa de resultado.`;

  const confiancaTexto = resumo.capturaInstavel
    ? "A qualidade das fotos variou um pouco, então algumas medidas são menos precisas — pode valer repetir a foto para uma leitura mais firme."
    : "A qualidade da captura foi boa, o que dá confiança às medidas mostradas.";

  // Deduplica por REGIÃO: o paciente não precisa ver 3 ângulos técnicos do nariz — uma fala por
  // região basta (fica com a mais severa, já que os achados vêm ordenados "fora" antes de "atenção").
  const vistas = new Set<PatientLine["regiao"]>();
  const pontos: PatientLine[] = [];
  for (const a of resumo.achados) {
    if (vistas.has(a.regiao)) continue;
    vistas.add(a.regiao);
    pontos.push({
      regiao: a.regiao,
      texto: linhaPaciente(a.regiao, a.status === "fora"),
      destaque: a.status === "fora",
    });
  }

  const tudoNaFaixa = pontos.length === 0;
  const rodape = tudoNaFaixa
    ? "Suas proporções estão dentro da variação comum. Qualquer decisão sobre procedimentos passa por uma avaliação presencial."
    : "Nada aqui é definição: cada ponto depende do seu objetivo, do seu exame presencial e da conversa com o profissional.";

  return { intro, confiancaTexto, pontos, tudoNaFaixa, rodape, selo: SELO };
}
