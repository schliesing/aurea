// Consentimento (LGPD — dado biométrico sensível). Finalidades SEPARADAS: dois aceites de base
// obrigatórios (biométrico + entendimento de não-diagnóstico) e finalidades opcionais que NUNCA
// vêm pré-marcadas (armazenamento da foto, comparação longitudinal, laudo, melhoria do modelo).
// Não-dismissível, antes de qualquer upload. O backend versiona e registra por finalidade.

import { useState } from "react";
import type { ConsentFinalidades } from "../lib/api";
import { Disclaimer } from "./Disclaimer";

export const CONSENT_VERSION = "consent-v2-2026-07";

interface Opcional {
  key: "armazenamentoFoto" | "comparacaoLongitudinal" | "laudo" | "melhoriaModelo";
  label: string;
}

const OPCIONAIS: Opcional[] = [
  { key: "armazenamentoFoto", label: "Autorizo guardar a foto (criptografada) no servidor para retomar a análise." },
  { key: "comparacaoLongitudinal", label: "Autorizo comparar sessões ao longo do tempo (acompanhamento)." },
  { key: "laudo", label: "Autorizo gerar laudo/documento com a imagem e as medidas." },
  { key: "melhoriaModelo", label: "Autorizo o uso anonimizado para melhoria do modelo (opcional, dispensável)." },
];

export function ConsentModal({ onAccept }: { onAccept: (finalidades: ConsentFinalidades) => void }) {
  const [biometrico, setBiometrico] = useState(false);
  const [naoDiagnostico, setNaoDiagnostico] = useState(false);
  const [opcionais, setOpcionais] = useState<Record<Opcional["key"], boolean>>({
    armazenamentoFoto: false,
    comparacaoLongitudinal: false,
    laudo: false,
    melhoriaModelo: false,
  });
  const pronto = biometrico && naoDiagnostico;

  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="consent-title">
        <h2 id="consent-title">Consentimento e uso de imagem</h2>
        <p className="modal-lead">
          Este sistema analisa a foto do rosto <strong>localmente no seu dispositivo</strong> — a
          imagem não é enviada para servidores externos durante a análise. O processamento usa um
          modelo de visão computacional carregado no navegador.
        </p>

        <label className="consent-check">
          <input type="checkbox" checked={biometrico} onChange={(e) => setBiometrico(e.target.checked)} />
          <span>
            Autorizo o tratamento da imagem facial (dado biométrico sensível) para fins de análise
            estética, ciente de que o processamento ocorre no dispositivo e que posso revogar e
            solicitar a exclusão a qualquer momento.
          </span>
        </label>

        <label className="consent-check">
          <input
            type="checkbox"
            checked={naoDiagnostico}
            onChange={(e) => setNaoDiagnostico(e.target.checked)}
          />
          <span>
            Entendo que os resultados são apoio educativo à avaliação clínica e <strong>não</strong>{" "}
            constituem diagnóstico, prescrição ou promessa de resultado.
          </span>
        </label>

        <div className="consent-opcionais">
          <p className="consent-opcionais-titulo">Finalidades opcionais — você escolhe cada uma:</p>
          {OPCIONAIS.map((o) => (
            <label key={o.key} className="consent-check opcional">
              <input
                type="checkbox"
                checked={opcionais[o.key]}
                onChange={(e) => setOpcionais((s) => ({ ...s, [o.key]: e.target.checked }))}
              />
              <span>{o.label}</span>
            </label>
          ))}
        </div>

        <p className="bdd-note">
          🧠 Recomenda-se <strong>triagem de Transtorno Dismórfico Corporal (TDC)</strong> antes de indicar
          procedimentos. A ferramenta enfatiza variação normal — não “defeitos a corrigir”.
        </p>

        <Disclaimer compact />

        <div className="modal-actions">
          <button
            className="btn-primary"
            disabled={!pronto}
            onClick={() => onAccept({ biometrico, naoDiagnostico, ...opcionais })}
          >
            Concordar e iniciar
          </button>
        </div>
      </div>
    </div>
  );
}
