// Laudo em PDF gerado no cliente (jsPDF) — a foto não precisa ir ao servidor para isso.
// Inclui ficha, snapshot da análise, medidas, hipóteses e o disclaimer obrigatório.

import type { jsPDF } from "jspdf";
import type { FacialMetrics, PoseEstimate } from "../types";
import type { Hypothesis } from "../engine/suggest/engine";
import type { DosePlano } from "../engine/warp/plan";
import type { CaptureConsistency } from "./capture-consistency";
import type { ChecklistClinico } from "./checklist";
import { CHECKLIST_ITENS } from "./checklist";
import { CONTRAINDICACOES } from "../data/procedure-catalog";

/** Identidade da clínica que marca o laudo (todos os campos opcionais). */
export interface LaudoProfissional {
  nomeClinica?: string | null;
  cnpj?: string | null;
  responsavelTecnico?: string | null;
  registroConselho?: string | null;
  telefone?: string | null;
  endereco?: string | null;
  emailContato?: string | null;
  logoDataUrl?: string | null;
}

/** Parâmetros e rastreabilidade da análise (auditoria Fase 2 — "laudo versionado"): versões,
 *  captura, incerteza das medidas e edições manuais. Torna o laudo reproduzível e defensável.
 *  Todos os campos são opcionais — o laudo desenha só o que existe. */
export interface RastreabilidadeLaudo {
  /** versão do motor/modelo de análise (MODEL_VERSION). */
  modelVersion?: string | null;
  /** versão do termo de consentimento vigente. */
  consentVersion?: string | null;
  /** versão do RIPD/DPIA, quando houver. */
  dpiaVersion?: string | null;
  /** resolução da foto frontal analisada (px). */
  larguraPx?: number | null;
  alturaPx?: number | null;
  /** pose estimada da captura frontal (graus + confiabilidade). */
  pose?: PoseEstimate | null;
  /** confiança da escala em mm dada a pose (0..1) — Fase 1. */
  confiancaMm?: number | null;
  /** aviso quando a pose degrada a precisão em mm — Fase 1. */
  avisoMm?: string | null;
  /** consistência entre capturas repetidas (Fase 1); nCapturas<2 é ignorado no laudo. */
  consistencia?: CaptureConsistency | null;
  /** número de edições manuais aplicadas na simulação do editor. */
  edicoesManuais?: number | null;
  /** procedência textual das faixas de referência usadas (por sexo/etnia). */
  fonteFaixas?: string | null;
}

interface LaudoOpts {
  pacienteNome: string;
  sexo: string;
  etnia: string;
  metrics: FacialMetrics | null;
  hipoteses: Hypothesis[];
  /** plano de tratamento simulado (procedimentos + dose somada) — opcional. */
  plano?: DosePlano | null;
  snapshotDataUrl?: string | null;
  /** perfil da clínica do profissional logado — marca o cabeçalho/rodapé. Ausente = genérico. */
  profissional?: LaudoProfissional | null;
  /** parâmetros/incerteza/versões da análise — seção "Parâmetros e rastreabilidade". */
  rastreabilidade?: RastreabilidadeLaudo | null;
  /** checklist clínico de segurança confirmado antes de emitir (Fase 2, item 2.3). */
  checklist?: ChecklistClinico | null;
}

const DISCLAIMER =
  "As medidas e hipóteses são apoio educativo à avaliação clínica e NÃO constituem diagnóstico, " +
  "prescrição ou promessa de resultado. As referências usam faixas por sexo/etnia e variam entre " +
  "indivíduos. Toda conduta deve ser confirmada por profissional habilitado em avaliação presencial.";

function fmt(r: number): string {
  return isFinite(r) ? r.toFixed(2) : "—";
}

/** Formato da imagem a partir do prefixo do data URL (jsPDF precisa saber PNG/JPEG). */
function imageFormat(dataUrl: string): "PNG" | "JPEG" | "WEBP" | null {
  const m = /^data:image\/(png|jpe?g|webp)/i.exec(dataUrl);
  if (!m) return null;
  const t = m[1].toLowerCase();
  if (t === "png") return "PNG";
  if (t === "webp") return "WEBP";
  return "JPEG";
}

/** Qualquer campo de identidade preenchido? Se não, o laudo usa o cabeçalho genérico. */
function temPerfil(p?: LaudoProfissional | null): p is LaudoProfissional {
  if (!p) return false;
  return Boolean(
    p.nomeClinica ||
      p.cnpj ||
      p.responsavelTecnico ||
      p.registroConselho ||
      p.telefone ||
      p.endereco ||
      p.emailContato ||
      p.logoDataUrl,
  );
}

/**
 * Grava por cima da imagem do laudo a marca d'água "SIMULAÇÃO / resultado não garantido",
 * diagonal e semitransparente, cobrindo o MIOLO da área (não só a borda → difícil remover por
 * crop). Vale para qualquer conteúdo, inclusive a foto "depois" (simulada). Restaura o GState no
 * fim para não afetar o resto do documento. Coordenadas em mm.
 */
function desenharMarcaSimulacao(doc: jsPDF, x: number, y: number, w: number, h: number): void {
  const cx = x + w / 2;
  const cy = y + h / 2;
  doc.saveGraphicsState();
  try {
    doc.setGState(doc.GState({ opacity: 0.35 }));
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    // "SIMULAÇÃO" repetido em 3 faixas na diagonal, cobrindo a área da imagem.
    doc.setFontSize(22);
    for (let i = -1; i <= 1; i++) {
      doc.text("SIMULAÇÃO", cx, cy + i * 26, { align: "center", baseline: "middle", angle: 30 });
    }
    // rodapé dentro da imagem com o texto legal completo.
    doc.setFontSize(8);
    doc.text("resultado não garantido", cx, y + h - 5, { align: "center", baseline: "middle" });
  } finally {
    doc.restoreGraphicsState();
    // GState/cor são restaurados; reafirma a cor de texto padrão do corpo por segurança.
    doc.setTextColor(40);
  }
}

export async function gerarLaudoPDF(opts: LaudoOpts): Promise<void> {
  // import dinâmico: jsPDF só baixa quando o profissional exporta o laudo.
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210;
  const M = 16;
  let y = 18;

  const perfil = temPerfil(opts.profissional) ? opts.profissional : null;

  // Logo da clínica (se houver) no canto superior esquerdo. Best-effort: imagem inválida é
  // ignorada e o texto ocupa o lugar dela.
  let textoX = M;
  if (perfil?.logoDataUrl) {
    const fmtImg = imageFormat(perfil.logoDataUrl);
    if (fmtImg) {
      try {
        const logoBox = 16; // mm — quadrado máximo; a imagem entra proporcional dentro dele
        doc.addImage(perfil.logoDataUrl, fmtImg, M, y - 4, logoBox, logoBox);
        textoX = M + logoBox + 4;
      } catch {
        /* logo inválido → segue sem ele */
      }
    }
  }

  // Título: nome da clínica quando há perfil, senão o título genérico.
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(14, 124, 107);
  const titulo = perfil?.nomeClinica?.trim() || "Laudo — Análise Facial";
  doc.text(titulo, textoX, y, { maxWidth: W - textoX - M - 40 });
  // Com clínica nomeada, um subtítulo discreto mantém claro que é o laudo.
  if (perfil?.nomeClinica?.trim()) {
    doc.setTextColor(110);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("Laudo — Análise Facial", textoX, y + 5);
  }
  doc.setTextColor(40);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const data = new Date();
  doc.text(`Emitido em ${data.toLocaleDateString("pt-BR")} ${data.toLocaleTimeString("pt-BR")}`, W - M, y, {
    align: "right",
  });
  y += perfil?.logoDataUrl ? 14 : 8;

  doc.setDrawColor(220);
  doc.line(M, y, W - M, y);
  y += 8;

  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("Paciente", M, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  y += 6;
  const sexoTxt = opts.sexo === "f" ? "Feminino" : opts.sexo === "m" ? "Masculino" : "Não informado";
  doc.text(`Nome: ${opts.pacienteNome || "Sem identificação"}    Sexo: ${sexoTxt}    Etnia: ${opts.etnia}`, M, y);
  y += 8;

  if (opts.snapshotDataUrl) {
    try {
      const imgW = 70;
      const imgH = 93; // 3:4
      const imgX = W - M - imgW;
      doc.addImage(opts.snapshotDataUrl, "PNG", imgX, y, imgW, imgH);
      // marca d'água "SIMULAÇÃO" gravada por cima (além da já carimbada nos pixels do snapshot):
      // protege mesmo se o PDF for compartilhado como está (regras CFO/CFBM + política Meta).
      desenharMarcaSimulacao(doc, imgX, y, imgW, imgH);
    } catch {
      /* ignora imagem inválida */
    }
  }

  // Medidas
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Mapeamento geométrico", M, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  y += 6;
  const m = opts.metrics;
  const linhas: string[] = m
    ? [
        `Escala: ${m.scale.refMm.toFixed(1)} mm (intercantal interna)`,
        `Terços faciais: sup/médio ${fmt(m.tercos.ratio1)}, médio/inf ${fmt(m.tercos.ratio2)} — ${m.tercos.status}`,
        `Quintos faciais: largura/5 olhos ${fmt(m.quintos.ratioFifth)}, base alar/intercantal ${fmt(m.quintos.ratioAlar)} — ${m.quintos.status}`,
        `Simetria: ${m.simetria.globalPct.toFixed(1)}% (desvio do mento ${m.simetria.desvioMentoMm.toFixed(1)} mm) — ${m.simetria.status}`,
      ]
    : ["Sem medidas calculadas."];
  for (const l of linhas) {
    doc.text(l, M, y, { maxWidth: opts.snapshotDataUrl ? 110 : W - 2 * M });
    y += 6;
  }
  y += 4;

  // Hipóteses
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Hipóteses para avaliação", M, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  y += 6;
  if (opts.hipoteses.length === 0) {
    doc.text("Nenhuma hipótese habilitada gerada.", M, y);
    y += 6;
  } else {
    for (const h of opts.hipoteses.slice(0, 8)) {
      const prio = h.confianca >= 0.7 ? "alta" : h.confianca >= 0.5 ? "média" : "baixa";
      doc.text(`• ${h.nome} (${h.agente}) — prioridade ${prio}`, M, y, { maxWidth: W - 2 * M });
      y += 6;
      if (h.contraindicacoes.length > 0) {
        doc.setTextColor(190, 60, 50);
        doc.text(`  ⚠ Contraindicações: ${h.contraindicacoes.join(", ")}`, M, y, { maxWidth: W - 2 * M });
        doc.setTextColor(40);
        y += 6;
      }
    }
  }

  // Plano de tratamento (simulação no editor) — opcional
  if (opts.plano && opts.plano.itens.length > 0) {
    y += 2;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Plano de tratamento (simulação)", M, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    y += 6;
    for (const it of opts.plano.itens.slice(0, 10)) {
      const q = it.unidade === "ml" ? it.quantidade.toFixed(1) : String(Math.round(it.quantidade));
      doc.text(`• ${it.nome} (${it.agente}) — ~${q} ${it.unidade}`, M, y, { maxWidth: W - 2 * M });
      y += 6;
      const contraind = CONTRAINDICACOES[it.agente] ?? [];
      if (contraind.length > 0) {
        doc.setTextColor(190, 60, 50);
        doc.text(`  ⚠ Contraindicações: ${contraind.join(", ")}`, M, y, { maxWidth: W - 2 * M });
        doc.setTextColor(40);
        y += 6;
      }
    }
    const t = opts.plano.totals;
    const somatorio = [t.ahMl > 0 ? `AH ${t.ahMl.toFixed(1)} ml` : null, t.btxU > 0 ? `toxina ${t.btxU} U` : null]
      .filter(Boolean)
      .join(" · ");
    if (somatorio) {
      doc.setFont("helvetica", "bold");
      doc.text(`Dose somada: ${somatorio}`, M, y, { maxWidth: W - 2 * M });
      doc.setFont("helvetica", "normal");
      y += 6;
    }
    for (const aviso of opts.plano.avisos) {
      doc.setTextColor(190, 60, 50);
      doc.text(`⚠ ${aviso}`, M, y, { maxWidth: W - 2 * M });
      doc.setTextColor(40);
      y += 6;
    }
    y += 2;
  }

  // Checklist clínico (Fase 2): registra o que foi confirmado antes de emitir — conduta
  // responsável impressa no laudo. Desenha só quando há checklist.
  const chk = opts.checklist;
  if (chk) {
    const linhasChk = CHECKLIST_ITENS.map(
      (it) => `${chk[it.key] ? "[x]" : "[  ]"} ${it.label}${it.critico ? " (obrigatório)" : ""}`,
    );
    if (chk.observacoes && chk.observacoes.trim()) {
      linhasChk.push(`Obs.: ${chk.observacoes.trim()}`);
    }
    const alturaChk = 8 + linhasChk.length * 5 + 6;
    if (y + alturaChk > 244) {
      doc.addPage();
      y = 18;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(40);
    doc.text("Checklist clínico", M, y);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(70);
    y += 6;
    for (const l of linhasChk) {
      doc.text(l, M, y, { maxWidth: W - 2 * M });
      y += 5;
    }
    doc.setTextColor(40);
    y += 2;
  }

  // Parâmetros e rastreabilidade (Fase 2 — laudo versionado): versões, captura, incerteza e
  // edições manuais. Torna o laudo reproduzível/defensável. Desenha só o que existe.
  const rastr = opts.rastreabilidade;
  if (rastr) {
    const linhasRastreio: string[] = [];

    const versoes = [
      rastr.modelVersion ? `modelo ${rastr.modelVersion}` : null,
      rastr.consentVersion ? `consentimento ${rastr.consentVersion}` : null,
      rastr.dpiaVersion ? `RIPD ${rastr.dpiaVersion}` : null,
    ]
      .filter(Boolean)
      .join("   ·   ");
    if (versoes) linhasRastreio.push(`Versões: ${versoes}`);

    if (rastr.larguraPx && rastr.alturaPx) {
      const poseTxt = rastr.pose
        ? ` · pose yaw ${rastr.pose.yaw.toFixed(0)}° pitch ${rastr.pose.pitch.toFixed(0)}° roll ${rastr.pose.roll.toFixed(0)}° — ${rastr.pose.confiavel ? "confiável" : "baixa confiança"}`
        : "";
      linhasRastreio.push(`Captura frontal: ${rastr.larguraPx}×${rastr.alturaPx} px${poseTxt}`);
    }

    if (typeof rastr.confiancaMm === "number") {
      const av = rastr.avisoMm ? ` — ${rastr.avisoMm}` : "";
      linhasRastreio.push(`Confiança da escala em mm: ${Math.round(rastr.confiancaMm * 100)}%${av}`);
    }

    if (rastr.consistencia && rastr.consistencia.nCapturas >= 2) {
      linhasRastreio.push(`Consistência entre capturas: ${rastr.consistencia.resumo}`);
    }

    if (rastr.fonteFaixas) linhasRastreio.push(`Faixas de referência: ${rastr.fonteFaixas}`);

    if (typeof rastr.edicoesManuais === "number") {
      linhasRastreio.push(
        rastr.edicoesManuais > 0
          ? `Edições manuais aplicadas na simulação: ${rastr.edicoesManuais}`
          : "Sem edições manuais na simulação.",
      );
    }

    if (linhasRastreio.length > 0) {
      // guarda de quebra de página: reserva cabeçalho + linhas + folga antes do rodapé fixo.
      const alturaEstimada = 8 + linhasRastreio.length * 5.5 + 6;
      if (y + alturaEstimada > 244) {
        doc.addPage();
        y = 18;
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(40);
      doc.text("Parâmetros e rastreabilidade", M, y);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(70);
      y += 6;
      for (const l of linhasRastreio) {
        doc.text(l, M, y, { maxWidth: W - 2 * M });
        y += 5.5;
      }
      doc.setTextColor(40);
      y += 2;
    }
  }

  // Rodapé: identidade da clínica (se houver) + disclaimer legal obrigatório.
  // Reserva mais espaço quando há linhas de clínica, pra não colar no disclaimer.
  const linhasClinica: string[] = [];
  if (perfil) {
    const respLinha = [
      perfil.responsavelTecnico ? `Responsável técnico: ${perfil.responsavelTecnico}` : null,
      perfil.registroConselho ? `Registro: ${perfil.registroConselho}` : null,
      perfil.cnpj ? `CNPJ: ${perfil.cnpj}` : null,
    ]
      .filter(Boolean)
      .join("   ·   ");
    if (respLinha) linhasClinica.push(respLinha);

    const contatoLinha = [
      perfil.telefone ? `Tel.: ${perfil.telefone}` : null,
      perfil.emailContato ? perfil.emailContato : null,
      perfil.endereco ? perfil.endereco : null,
    ]
      .filter(Boolean)
      .join("   ·   ");
    if (contatoLinha) linhasClinica.push(contatoLinha);
  }

  y = Math.max(y, 250 - linhasClinica.length * 5);
  doc.setDrawColor(220);
  doc.line(M, y, W - M, y);
  y += 6;

  if (linhasClinica.length > 0) {
    doc.setFontSize(8.5);
    doc.setTextColor(70);
    for (const l of linhasClinica) {
      doc.text(l, M, y, { maxWidth: W - 2 * M });
      y += 5;
    }
    y += 1;
  }

  doc.setFontSize(8);
  doc.setTextColor(110);
  doc.text(DISCLAIMER, M, y, { maxWidth: W - 2 * M });

  const safe = (opts.pacienteNome || "paciente").replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  doc.save(`laudo-${safe}.pdf`);
}
