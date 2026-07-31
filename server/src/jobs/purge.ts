// Expurgo automático: apaga os ARQUIVOS de foto cujo prazo de retenção venceu
// (marca a foto como deletada, preserva os metadados/medidas da sessão). Auditado.

import { prisma } from "../db";
import { appendAudit } from "../audit";
import { deletePhotoFile } from "../encrypt";
import { purgeExpiredLoginAttempts } from "../auth";

export async function purgeExpiredPhotos(): Promise<number> {
  const agora = new Date();
  const sessoes = await prisma.sessao.findMany({
    where: { deletarFotosEm: { lte: agora }, fotos: { some: { deletada: false } } },
    include: { fotos: true },
  });
  let apagadas = 0;
  for (const s of sessoes) {
    for (const f of s.fotos) {
      if (f.deletada) continue;
      await deletePhotoFile(f.encPath);
      await prisma.foto.update({ where: { id: f.id }, data: { deletada: true, deletadaEm: agora } });
      apagadas++;
    }
  }
  if (apagadas > 0) {
    await appendAudit({ action: "PURGE", dataType: "foto", purpose: `retencao_vencida:${apagadas}` });
  }
  return apagadas;
}

/** Telemetria além de 180 dias é descartada (a análise usa janelas curtas; não acumular). */
export async function purgeOldTelemetry(): Promise<number> {
  const cutoff = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
  const r = await prisma.telemetriaEvento.deleteMany({ where: { criadoEm: { lt: cutoff } } });
  return r.count;
}

/** Atividade de beta-tester além de 30 dias é descartada (o monitoramento olha janelas curtas). */
export async function purgeOldBetaAtividade(): Promise<number> {
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const r = await prisma.betaAtividade.deleteMany({ where: { criadoEm: { lt: cutoff } } });
  return r.count;
}

/** Roda o purge agora e depois a cada 6h (fotos vencidas + rate-limit + telemetria antiga +
 *  atividade de beta antiga). */
export function startPurgeJob(): void {
  const run = async (): Promise<void> => {
    await purgeExpiredPhotos().catch(() => undefined);
    await purgeExpiredLoginAttempts().catch(() => undefined);
    await purgeOldTelemetry().catch(() => undefined);
    await purgeOldBetaAtividade().catch(() => undefined);
  };
  void run();
  setInterval(() => void run(), 6 * 60 * 60 * 1000);
}
