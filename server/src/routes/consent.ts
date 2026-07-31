// Consentimento versionado e SEPARADO por finalidade (LGPD/ANPD). Registra o aceite, permite
// consultar o comprovante vigente e revogar. Tudo auditado. Isolado por tenant (um profissional
// só vê/mexe no consentimento dos próprios pacientes; admin vê todos).

import { Router, type Response } from "express";
import { prisma } from "../db";
import { appendAudit } from "../audit";
import { consentSchema } from "../contracts";
import { type AuthedRequest, requireActiveSubscription, requireRole } from "../auth";

export const consentRouter = Router();

/** Confirma que o paciente pertence a este profissional (ou que é admin). Retorna false para
 *  404 anti-enumeração — nunca revela se o id existe para outro tenant. */
async function pacienteDoTenant(req: AuthedRequest, pacienteId: string): Promise<boolean> {
  const dono = await prisma.paciente.findUnique({
    where: { id: pacienteId },
    select: { profissionalId: true },
  });
  if (!dono) return false;
  return req.user?.role === "admin" || dono.profissionalId === req.prof;
}

consentRouter.post(
  "/consent",
  requireRole("admin", "prof"),
  requireActiveSubscription,
  async (req: AuthedRequest, res: Response) => {
    const parsed = consentSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "entrada inválida" });
    const c = parsed.data;
    // base obrigatória para operar; as demais finalidades são livres (podem ficar false)
    if (!c.biometrico || !c.naoDiagnostico) {
      return res.status(422).json({ error: "consentimento incompleto" });
    }
    // ISOLAMENTO multi-tenant: se veio um pacienteId, ele TEM que pertencer a este profissional
    // (ou admin). Sem isto, um prof forjaria consentimento amarrado ao paciente de outro (ou a um
    // id inexistente), envenenando a trilha. 404 anti-enumeração (padrão do sessions.ts).
    if (c.pacienteId && !(await pacienteDoTenant(req, c.pacienteId))) {
      return res.status(404).json({ error: "paciente não encontrado" });
    }
    const consent = await prisma.consent.create({
      data: {
        version: c.version,
        biometrico: c.biometrico,
        naoDiagnostico: c.naoDiagnostico,
        armazenamentoFoto: c.armazenamentoFoto,
        comparacaoLongitudinal: c.comparacaoLongitudinal,
        laudo: c.laudo,
        melhoriaModelo: c.melhoriaModelo,
        pacienteId: c.pacienteId,
        profissionalId: req.prof,
      },
    });
    await appendAudit({
      action: "CONSENT_CHANGE",
      dataType: "consent",
      pacienteId: c.pacienteId,
      profissionalId: req.prof,
      ip: req.ip,
      consentVersion: c.version,
    });
    return res.status(201).json({ consentId: consent.id, version: consent.version });
  },
);

// Comprovante: o consentimento VIGENTE (mais recente, não revogado) de um paciente — o que ele
// autorizou, por finalidade, e quando. Base do "centro de privacidade".
consentRouter.get(
  "/consent/:pacienteId",
  requireRole("admin", "prof"),
  async (req: AuthedRequest, res: Response) => {
    const { pacienteId } = req.params;
    if (!(await pacienteDoTenant(req, pacienteId))) {
      return res.status(404).json({ error: "paciente não encontrado" });
    }
    const vigente = await prisma.consent.findFirst({
      where: { pacienteId, revogadoEm: null },
      orderBy: { criadoEm: "desc" },
    });
    if (!vigente) return res.json({ consentido: false, consent: null });
    return res.json({
      consentido: true,
      consent: {
        id: vigente.id,
        version: vigente.version,
        criadoEm: vigente.criadoEm,
        finalidades: {
          biometrico: vigente.biometrico,
          naoDiagnostico: vigente.naoDiagnostico,
          armazenamentoFoto: vigente.armazenamentoFoto,
          comparacaoLongitudinal: vigente.comparacaoLongitudinal,
          laudo: vigente.laudo,
          melhoriaModelo: vigente.melhoriaModelo,
        },
      },
    });
  },
);

// Revogação: marca como revogados TODOS os consentimentos vigentes do paciente. Direito do
// titular (LGPD art. 8º §5º). Auditado. Não apaga dados por si — a exclusão é rota própria.
consentRouter.post(
  "/consent/:pacienteId/revogar",
  requireRole("admin", "prof"),
  async (req: AuthedRequest, res: Response) => {
    const { pacienteId } = req.params;
    if (!(await pacienteDoTenant(req, pacienteId))) {
      return res.status(404).json({ error: "paciente não encontrado" });
    }
    const r = await prisma.consent.updateMany({
      where: { pacienteId, revogadoEm: null },
      data: { revogadoEm: new Date() },
    });
    await appendAudit({
      action: "CONSENT_CHANGE",
      dataType: "consent",
      pacienteId,
      profissionalId: req.prof,
      ip: req.ip,
      purpose: `revogacao:${r.count}`,
    });
    return res.json({ ok: true, revogados: r.count });
  },
);
