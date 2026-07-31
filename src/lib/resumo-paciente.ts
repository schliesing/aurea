// Resumo compartilhável do PACIENTE em PDF (Fase 3). Um documento em linguagem simples que o
// paciente leva para casa: o que conversamos, os pontos a avaliar e o que depende da consulta.
// Texto-only de propósito (não imprime a foto — evita levar dado biométrico para fora do sistema).
// Reusa buildPatientSummary (mesmo guardrail: nada de "defeito/nota", só variação da média).

import type { PatientSummary } from "./patient-summary";
import type { LaudoProfissional } from "./pdf";

export interface ResumoPacienteOpts {
  resumo: PatientSummary;
  pacienteNome?: string;
  profissional?: LaudoProfissional;
}

export async function gerarResumoPacientePDF(opts: ResumoPacienteOpts): Promise<void> {
  const { resumo, pacienteNome, profissional } = opts;
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 18;
  const maxW = W - M * 2;
  let y = M;

  const setInk = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    doc.setTextColor((n >> 16) & 255, (n >> 8) & 255, n & 255);
  };
  const paragrafo = (texto: string, size: number, cor = "#1c1c1c", gap = 2.6) => {
    doc.setFontSize(size);
    setInk(cor);
    const linhas = doc.splitTextToSize(texto, maxW) as string[];
    for (const l of linhas) {
      if (y > 275) {
        doc.addPage();
        y = M;
      }
      doc.text(l, M, y);
      y += size * 0.42 + gap;
    }
  };

  // cabeçalho: clínica (se houver) + título
  const clinica = profissional?.nomeClinica?.trim();
  if (clinica) {
    doc.setFontSize(10);
    setInk("#6b6b6b");
    doc.text(clinica, M, y);
    y += 6;
  }
  doc.setFont("helvetica", "bold");
  paragrafo(pacienteNome ? `Resumo da avaliação — ${pacienteNome}` : "Resumo da sua avaliação", 18, "#111111", 3);
  doc.setFont("helvetica", "normal");

  // selo (caixa destacada)
  y += 1;
  doc.setDrawColor(214, 158, 46);
  doc.setFillColor(252, 246, 232);
  const seloLinhas = doc.splitTextToSize(resumo.selo, maxW - 8) as string[];
  const seloH = seloLinhas.length * 4.4 + 6;
  doc.roundedRect(M, y, maxW, seloH, 2, 2, "FD");
  doc.setFontSize(10.5);
  setInk("#5a4a1a");
  let sy = y + 5;
  for (const l of seloLinhas) {
    doc.text(l, M + 4, sy);
    sy += 4.4;
  }
  y += seloH + 8;

  // intro + confiança
  paragrafo(resumo.intro, 12.5, "#1c1c1c", 3);
  y += 1;
  paragrafo(resumo.confiancaTexto, 10.5, "#5b5b5b", 3);
  y += 3;

  // pontos para conversar (ou tudo na faixa)
  if (resumo.tudoNaFaixa) {
    paragrafo(resumo.rodape, 12, "#1c1c1c", 3);
  } else {
    doc.setFont("helvetica", "bold");
    paragrafo("Pontos para conversar", 11, "#6b6b6b", 2);
    doc.setFont("helvetica", "normal");
    y += 1;
    for (const p of resumo.pontos) {
      // marcador
      doc.setFillColor(p.destaque ? 46 : 150, p.destaque ? 125 : 150, p.destaque ? 90 : 150);
      doc.circle(M + 1.4, y - 1.4, 1.1, "F");
      const antes = y;
      const linhas = doc.splitTextToSize(p.texto, maxW - 8) as string[];
      doc.setFontSize(11.5);
      setInk("#1c1c1c");
      for (const l of linhas) {
        if (y > 275) {
          doc.addPage();
          y = M;
        }
        doc.text(l, M + 6, y);
        y += 5;
      }
      y += 2.5;
      void antes;
    }
    y += 2;
    paragrafo(resumo.rodape, 10.5, "#5b5b5b", 3);
  }

  // rodapé com data
  const data = new Date();
  doc.setFontSize(8.5);
  setInk("#9a9a9a");
  doc.text(
    `Documento informativo, gerado em ${data.toLocaleDateString("pt-BR")}. Não substitui a avaliação presencial.`,
    M,
    288,
  );

  const nomeArq = (pacienteNome || "paciente").replace(/\s+/g, "-").toLowerCase();
  doc.save(`resumo-${nomeArq}.pdf`);
}
