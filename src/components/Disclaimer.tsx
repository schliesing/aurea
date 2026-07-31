// Aviso clínico responsável — aparece de forma persistente. As medidas e hipóteses
// são apoio à conversa clínica, NÃO diagnóstico. Linguagem exigida pelos guardrails.

export function Disclaimer({ compact = false }: { compact?: boolean }) {
  return (
    <p className={`disclaimer ${compact ? "compact" : ""}`}>
      As medidas e hipóteses são <strong>apoio educativo à avaliação clínica</strong> e não
      constituem diagnóstico, prescrição ou promessa de resultado. As referências usam faixas
      por sexo/etnia e variam entre indivíduos. Toda conduta deve ser confirmada por profissional
      habilitado em avaliação presencial.
    </p>
  );
}
