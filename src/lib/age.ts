// Cálculo de idade a partir da data de nascimento — usado só para o aviso clínico
// de idade (trava de idade é alerta, nunca bloqueio; ver AgeNotice.tsx).

/** Idade em anos completos. `null` se a data não foi informada ou é inválida.
 *  Data de nascimento é tratada como CALENDÁRIO local (não timestamp UTC) — `new
 *  Date("YYYY-MM-DD")` interpretaria como meia-noite UTC, que em fusos negativos
 *  (ex.: Brasil) vira o dia anterior no horário local e desviaria a idade em 1. */
export function idadeAnos(dataNascimentoIso: string | undefined, hoje: Date = new Date()): number | null {
  if (!dataNascimentoIso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dataNascimentoIso);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (isNaN(d.getTime())) return null;
  let idade = hoje.getFullYear() - d.getFullYear();
  const diffMes = hoje.getMonth() - d.getMonth();
  if (diffMes < 0 || (diffMes === 0 && hoje.getDate() < d.getDate())) idade--;
  return idade;
}
