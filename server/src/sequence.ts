// Numeração sequencial legível (referência humana — "ficha #47", "evento #4821").
//
// SQLite/Prisma só permite `@default(autoincrement())` em coluna marcada `@id`; como o `@id`
// de Paciente e AuditLog já é o UUID (usado em relações/URLs), o número sequencial é atribuído
// aqui, na aplicação: `SELECT MAX(numero)+1` seguido do `create` na mesma transação
// serializável do SQLite, que roda em WAL/single-writer — segura contra corrida.

import type { Prisma, PrismaClient } from "@prisma/client";

type Tx = Prisma.TransactionClient;

/** Próximo número de paciente disponível PARA ESTE profissional. Numeração POR TENANT: cada
 *  clínica tem sua própria sequência começando em 1 (a "ficha #47" é a 47ª DELA), em vez de um
 *  contador global — que vazaria o volume total de pacientes da plataforma (métrica de negócio)
 *  e daria números altos/estranhos a uma clínica nova. Unicidade por @@unique([profissionalId,
 *  numero]) no schema. Dentro da transação `tx`, atômico. */
export async function proximoNumeroPaciente(tx: Tx, profissionalId: string | null): Promise<number> {
  const ultimo = await tx.paciente.findFirst({
    where: { profissionalId },
    orderBy: { numero: "desc" },
    select: { numero: true },
  });
  return (ultimo?.numero ?? 0) + 1;
}

/** Próximo `seq` de auditoria disponível (dentro da transação `tx`, atômico). */
export async function proximoSeqAudit(tx: Tx): Promise<number> {
  const ultimo = await tx.auditLog.findFirst({ orderBy: { seq: "desc" }, select: { seq: true } });
  return (ultimo?.seq ?? 0) + 1;
}

/** Roda `fn` numa transação serializada do SQLite (single-writer — evita corrida entre requests). */
export function withSerializedTx<T>(prisma: PrismaClient, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn);
}
