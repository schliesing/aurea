// Aviso clínico de idade — NUNCA bloqueia (decisão do Rafa): só sinaliza pro profissional
// quando o paciente informado tem menos de 18 anos. Some sozinho se a data não foi informada.

import { useSession } from "../store/session";
import { idadeAnos } from "../lib/age";

const TEXTO =
  "avaliação e conduta a critério do profissional; procedimentos estéticos eletivos exigem " +
  "cautela redobrada e, em geral, consentimento/representação legal.";

/** YYYY-MM-DD → DD/MM/YYYY (exibição). */
function fmtData(iso: string | undefined): string {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

export function AgeNotice({ compact = false }: { compact?: boolean }) {
  const dataNascimento = useSession((s) => s.paciente.dataNascimento);
  const idade = idadeAnos(dataNascimento);
  if (idade == null || idade >= 18) return null;
  // a idade vem 100% da data DIGITADA na ficha — mostrar a origem deixa um erro de
  // digitação evidente na hora ("11 anos (nasc. informado 10/03/2015)"), em vez de
  // parecer uma conclusão misteriosa do sistema.
  const origem = ` (nascimento informado: ${fmtData(dataNascimento)} — corrija na ficha se for engano)`;

  if (compact) {
    return (
      <div className="liq-age-badge" title={`Paciente com ${idade} anos${origem} — ${TEXTO}`}>
        ⚠️ Menor de 18 anos
      </div>
    );
  }

  return (
    <div className="region-card age-card">
      <div className="region-head">
        <span>⚠️ Aviso clínico — idade</span>
      </div>
      <p className="region-note">
        Paciente com <strong>{idade} anos</strong>
        <em>{origem}</em> — {TEXTO}
      </p>
    </div>
  );
}
