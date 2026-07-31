// Geração do laudo PDF a partir do estado atual das stores. Compartilhado entre o botão da rail
// (SessionActions) e o modal do checklist clínico (que emite o laudo após confirmar o gate de
// segurança). Centraliza a montagem da rastreabilidade + checklist para não duplicar a lógica.

import { useSession } from "../store/session";
import { useSettings } from "../store/settings";
import { useEditor } from "../store/editor";
import { useAuth } from "../store/auth";
import { computeAngulosPerfil } from "../engine/geometry/angulos-perfil";
import { hypothesesFromMetrics } from "../engine/suggest/engine";
import { dosePlanFromEdits } from "../engine/warp/plan";
import { assessConsistency } from "./capture-consistency";
import { gerarLaudoPDF } from "./pdf";
import { stampedImageDataUrl } from "./watermark";
import { track, duracaoSessaoMs } from "./telemetria";

/** Versão do termo de consentimento vigente — usada no save E na rastreabilidade do laudo. */
export const CONSENT_VERSION = "consent-v1-2026-06";

/** Procedência textual das faixas usadas no laudo (por sexo/etnia). Honesto: faixas provisórias. */
function faixasReferenciaTexto(sexo: string, fonte?: { autor: string; ano: number; populacao?: string }): string {
  const sexoTxt = sexo === "f" ? "feminino" : sexo === "m" ? "masculino" : "não informado";
  const base = `por sexo (${sexoTxt}) e etnia · provisórias`;
  if (!fonte) return base;
  const pop = fonte.populacao ? `, ${fonte.populacao}` : "";
  return `${base} · ${fonte.autor} (${fonte.ano}${pop})`;
}

/** Emite o laudo PDF a partir do estado atual (sessão + settings + editor + perfil da clínica). */
export async function gerarLaudoDaSessao(): Promise<void> {
  const s = useSession.getState();
  const enabled = useSettings.getState().enabled;
  const edits = useEditor.getState().edits;
  const auth = useAuth.getState();
  const { frontal, perfil, paciente, profilePoints, modelVersion, priorBtxU, frontalReplicas, checklist } = s;

  const canvas = document.querySelector(".mesh-canvas") as HTMLCanvasElement | null;
  let snap: string | null = null;
  try {
    // marca d'água gravada NOS PIXELS: mesmo se alguém extrair a imagem embutida do PDF, ela
    // continua carimbada "SIMULAÇÃO — resultado não garantido" (defesa contra crop/extração).
    snap = canvas ? stampedImageDataUrl(canvas) : null;
  } catch {
    snap = null;
  }

  const ang = perfil.imageUrl ? computeAngulosPerfil(profilePoints, paciente.sexo, paciente.etnia) : null;
  const hipoteses = hypothesesFromMetrics(frontal.metrics, ang, enabled);
  const plano =
    frontal.detect && edits.length > 0
      ? dosePlanFromEdits(edits, frontal.detect.landmarks, enabled, priorBtxU)
      : null;

  const marca = auth.perfil ?? (await auth.loadPerfil());
  const det = frontal.detect;
  const scale = frontal.metrics?.scale;
  const rastreabilidade = {
    modelVersion,
    consentVersion: CONSENT_VERSION,
    larguraPx: det?.imageWidth ?? null,
    alturaPx: det?.imageHeight ?? null,
    pose: det?.pose ?? null,
    confiancaMm: scale?.confiancaMm ?? null,
    avisoMm: scale?.avisoMm ?? null,
    consistencia: assessConsistency(frontalReplicas),
    edicoesManuais: edits.length,
    fonteFaixas: faixasReferenciaTexto(paciente.sexo, frontal.metrics?.quintos.fonte),
  };

  await gerarLaudoPDF({
    pacienteNome: paciente.nome,
    sexo: paciente.sexo,
    etnia: paciente.etnia,
    metrics: frontal.metrics,
    hipoteses,
    plano,
    snapshotDataUrl: snap,
    profissional: marca,
    rastreabilidade,
    checklist,
  });

  // telemetria (Fase 4): laudo emitido = consulta concluída. Guarda duração e contagens (sem PII).
  track("laudo_emitido", {
    duracaoMs: duracaoSessaoMs(),
    nCapturas: frontalReplicas.length,
    edicoesManuais: edits.length,
  });
}
