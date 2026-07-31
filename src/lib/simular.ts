// Semeia o plano automático como edições AJUSTÁVEIS no editor Liquify — usado tanto pela
// "Análise automática" quanto pelo wizard "Dois modos", para que os dois caminhos apliquem
// algo VISÍVEL na tela (mesma máquina: montarAnaliseAutomatica → autoSimular → loadEdits).
// Nada aqui prescreve: são pontos de partida dentro dos limites/anti-dobra/teto de dose.

import type { WarpEdit } from "../types";
import { useSession } from "../store/session";
import { useSettings } from "../store/settings";
import { useEditor } from "../store/editor";
import { computeAngulosPerfil } from "../engine/geometry/angulos-perfil";
import { montarAnaliseAutomatica } from "../engine/suggest/autoanalise";
import { autoSimular } from "../engine/suggest/autosimular";
import { classifyFaceShape } from "../engine/geometry/face-shape";
import { medidasHarmonicas } from "../engine/geometry/harmonic-measure";
import { planoHarmonizacao } from "../engine/suggest/alignment";
import { planoRealce } from "../engine/suggest/enhancement";
import { morphEditsFromPlano } from "../engine/warp/mode-morph";
import { MORPH_CONTROL_ID } from "../data/morph-control-points";

export type SimularResultado = "ok" | "sem-plano" | "sem-frontal";

export interface SimulacaoEdits {
  edits: WarpEdit[];
  regionIds: string[];
}

/** Gera os edits da simulação de harmonização SEM tocar o editor — a MESMA máquina do editor
 *  (montarAnaliseAutomatica → autoSimular), usada pelo preview antes/depois do Modo Apresentação.
 *  Retorna null quando não há frontal detectada ou não há plano sugerido. */
export function computeSimulacaoEdits(): SimulacaoEdits | null {
  const { frontal, perfil, paciente, profilePoints, priorBtxU } = useSession.getState();
  if (!frontal.detect || !frontal.metrics) return null;

  const enabled = useSettings.getState().enabled;
  const aspect =
    perfil.imageWidth && perfil.imageHeight ? perfil.imageWidth / perfil.imageHeight : 1;
  const angulos = perfil.imageUrl
    ? computeAngulosPerfil(profilePoints, paciente.sexo, paciente.etnia, aspect)
    : null;
  const analise = montarAnaliseAutomatica(frontal.metrics, angulos, enabled);
  if (analise.planoSugerido.length === 0) return null;

  const mmPerPx = frontal.metrics.scale.mmPerPx ?? 0;
  const result = autoSimular(
    analise.planoSugerido,
    frontal.detect.landmarks,
    frontal.detect.imageWidth,
    frontal.detect.imageHeight,
    mmPerPx,
    enabled,
    priorBtxU,
  );
  if (result.edits.length === 0) return null;
  return { edits: result.edits, regionIds: result.regionIds };
}

/** Edits do MORPH harmônico (a máquina do wizard de dois modos) — traz as medidas fora da faixa
 *  de volta ao alvo harmônico do perfil. Mais EXPRESSIVO que o autoSimular por procedimentos, por
 *  isso é o usado no antes/depois da apresentação. `intensidade`=0 → harmonização (mudança mínima);
 *  >0 → realce graduado, sempre saturando no teto de plausibilidade (real, nunca fake). null se não
 *  há rosto frontal detectado ou não há correção a fazer. */
export function computeMorphSimulacao(intensidade = 0): SimulacaoEdits | null {
  const { frontal, paciente } = useSession.getState();
  const det = frontal.detect;
  if (!det) return null;
  const { imageWidth: w, imageHeight: h } = det;
  const formato = classifyFaceShape(det.landmarks, w, h).dominante;
  const medidas = medidasHarmonicas(det.landmarks, w, h);
  const plano =
    intensidade > 0
      ? planoRealce(medidas, paciente.sexo, paciente.etnia, formato, intensidade)
      : planoHarmonizacao(medidas, paciente.sexo, paciente.etnia, formato);
  const edits = morphEditsFromPlano(plano.correcoes, det.landmarks, w, h);
  if (edits.length === 0) return null;
  return { edits, regionIds: [MORPH_CONTROL_ID] };
}

/** Gera o plano da análise automática e o carrega no editor. Retorna o que aconteceu para
 *  a UI reagir (abrir editor / explicar por que nada foi semeado). */
export function simularPlanoNoEditor(): SimularResultado {
  const { frontal } = useSession.getState();
  if (!frontal.detect || !frontal.metrics) return "sem-frontal";
  const sim = computeSimulacaoEdits();
  if (!sim) return "sem-plano";
  useEditor.getState().loadEdits(sim.edits, sim.regionIds);
  useEditor.getState().setActive(true);
  return "ok";
}
