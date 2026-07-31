// Rotas de sessão: salvar (com fotos criptografadas), listar por paciente, ler (descripta
// as fotos), e excluir (revogação → apaga fotos). Tudo auditado.

import crypto from "node:crypto";
import { Router, type Response } from "express";
import { prisma } from "../db";
import { appendAudit } from "../audit";
import {
  saveSessionSchema,
  toJson,
  fromJson,
} from "../contracts";
import {
  encryptPhoto,
  decryptPhoto,
  deletePhotoFile,
  dataUrlToBuffer,
  bufferToDataUrl,
  encryptText,
  decryptText,
} from "../encrypt";
import { type AuthedRequest, requireActiveSubscription, requireRole } from "../auth";
import { proximoNumeroPaciente, withSerializedTx } from "../sequence";

interface NomeCifravel {
  nome: string | null;
  nomeCifrado: string | null;
  nomeIv: string | null;
  nomeTag: string | null;
}

/**
 * Lê o nome do paciente: decifra o campo cifrado; cai no `nome` legado se necessário.
 * Se a decifragem falhar (chave errada/rotacionada, dado corrompido), audita a falha
 * (fire-and-forget, não bloqueia a resposta) para que isso fique distinguível de um
 * expurgo LGPD legítimo — ambos aparentam "—" na tela, mas só o expurgo deve ter
 * um `action: "PURGE"` correspondente na trilha de auditoria.
 */
function lerNome(p: NomeCifravel, ctx: { pacienteId?: string; profissionalId?: string; ip?: string }): string {
  if (p.nomeCifrado && p.nomeIv && p.nomeTag) {
    try {
      return decryptText({ ct: p.nomeCifrado, iv: p.nomeIv, tag: p.nomeTag });
    } catch {
      void appendAudit({
        action: "DATA_ACCESS",
        dataType: "nome_paciente",
        result: "FAILURE",
        failureReason: "decrypt_error",
        pacienteId: ctx.pacienteId,
        profissionalId: ctx.profissionalId,
        ip: ctx.ip,
      }).catch(() => undefined);
      return "—";
    }
  }
  return p.nome ?? "—";
}

/** Gera os campos cifrados do nome (nome em claro fica nulo nos registros novos). */
function cifrarNome(nome: string): { nome: null; nomeCifrado: string; nomeIv: string; nomeTag: string } {
  const e = encryptText(nome);
  return { nome: null, nomeCifrado: e.ct, nomeIv: e.iv, nomeTag: e.tag };
}

const RETENTION = Number(process.env.PHOTO_RETENTION_DAYS ?? 30);
export const sessionsRouter = Router();

// POST /sessions — salva uma sessão (paciente + dados + fotos cifradas). Além do RBAC,
// exige assinatura ativa quando o billing está ligado (admin e pré-lançamento passam livres).
sessionsRouter.post("/sessions", requireRole("admin", "prof"), requireActiveSubscription, async (req: AuthedRequest, res: Response) => {
  const parsed = saveSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "entrada inválida", detalhe: parsed.error.flatten() });
  }
  const input = parsed.data;
  const prof = req.prof;
  const ip = req.ip;

  try {
    // IDOR de escrita: se veio um id de paciente existente, confirmar que ele é do
    // profissional logado (ou admin) ANTES de sobrescrever — senão um prof poderia editar
    // a ficha de paciente de outro prof. 404 anti-enumeração, igual às rotas de leitura.
    if (input.paciente.id) {
      const dono = await prisma.paciente.findUnique({
        where: { id: input.paciente.id },
        select: { profissionalId: true },
      });
      if (!dono || (req.user?.role !== "admin" && dono.profissionalId !== prof)) {
        return res.status(404).json({ error: "paciente não encontrado" });
      }
    }
    // paciente: reusa se veio id, senão cria
    const paciente = input.paciente.id
      ? await prisma.paciente.update({
          where: { id: input.paciente.id },
          data: {
            ...cifrarNome(input.paciente.nome || "Sem identificação"),
            sexo: input.paciente.sexo,
            etnia: input.paciente.etnia,
            dataNascimento: input.paciente.dataNascimento,
          },
        })
      : await withSerializedTx(prisma, async (tx) => {
          const numero = await proximoNumeroPaciente(tx, prof ?? null);
          return tx.paciente.create({
            data: {
              numero,
              ...cifrarNome(input.paciente.nome || "Sem identificação"),
              sexo: input.paciente.sexo,
              etnia: input.paciente.etnia,
              faixaEtaria: input.paciente.faixaEtaria,
              dataNascimento: input.paciente.dataNascimento,
              profissionalId: prof,
            },
          });
        });

    // Amarra o consentimento dado ANTES do paciente ter id (fluxo: consente → analisa → salva).
    // updateMany GUARDADO: só vincula se o consent é ÓRFÃO (pacienteId null) E deste profissional —
    // nunca sequestra o consent de outro tenant nem sobrescreve um já vinculado. Idempotente.
    if (input.consentId) {
      const linked = await prisma.consent.updateMany({
        where: { id: input.consentId, profissionalId: prof, pacienteId: null },
        data: { pacienteId: paciente.id },
      });
      if (linked.count > 0) {
        await appendAudit({
          action: "CONSENT_CHANGE",
          dataType: "consent",
          pacienteId: paciente.id,
          profissionalId: prof,
          ip,
          purpose: "vinculo_paciente",
        });
      }
    }

    const deletarFotosEm = new Date(Date.now() + RETENTION * 24 * 60 * 60 * 1000);
    const sessao = await prisma.sessao.create({
      data: {
        pacienteId: paciente.id,
        profissionalId: prof,
        status: input.status ?? "analisada",
        escalaMm: input.escalaMm,
        modelVersion: input.modelVersion,
        consentVersion: input.consentVersion,
        dpiaVersion: input.dpiaVersion,
        qaFrontal: toJson(input.qaFrontal),
        qaPerfil: toJson(input.qaPerfil),
        landmarks: toJson(input.landmarks),
        metrics: toJson(input.metrics),
        edicoes: toJson(input.edicoes),
        sugestoes: toJson(input.sugestoes),
        doseBtxU: input.doseBtxU,
        doseAhMl: input.doseAhMl,
        deletarFotosEm,
      },
    });

    // fotos: cifra cada uma (AES-256-GCM) e grava
    for (const f of input.fotos) {
      const { buffer } = dataUrlToBuffer(f.dataUrl);
      const fotoId = crypto.randomUUID();
      const ref = await encryptPhoto(buffer, fotoId);
      await prisma.foto.create({
        data: {
          id: fotoId,
          sessaoId: sessao.id,
          vista: f.vista,
          encPath: ref.encPath,
          iv: ref.iv,
          tag: ref.tag,
          larguraPx: f.larguraPx,
          alturaPx: f.alturaPx,
          yaw: f.yaw,
        },
      });
    }

    if (input.fotos.length > 0) {
      await appendAudit({
        action: "BIOMETRIC_INGESTION",
        dataType: "foto",
        pacienteId: paciente.id,
        profissionalId: prof,
        purpose: "armazenamento_sessao",
        ip,
        consentVersion: input.consentVersion,
      });
    }
    await appendAudit({
      action: "SESSION_SAVE",
      dataType: "sessao",
      pacienteId: paciente.id,
      profissionalId: prof,
      ip,
      consentVersion: input.consentVersion,
    });

    return res.status(201).json({ sessaoId: sessao.id, pacienteId: paciente.id, deletarFotosEm });
  } catch (e) {
    await appendAudit({
      action: "SESSION_SAVE",
      profissionalId: prof,
      ip,
      result: "FAILURE",
      failureReason: e instanceof Error ? e.message : "erro",
    });
    return res.status(500).json({ error: "falha ao salvar sessão" });
  }
});

// GET /pacientes — lista pacientes com contagem de sessões
sessionsRouter.get("/pacientes", async (req: AuthedRequest, res: Response) => {
  const pacientes = await prisma.paciente.findMany({
    where: req.user?.role === "admin" ? {} : { profissionalId: req.prof },
    orderBy: { criadoEm: "desc" },
    include: { _count: { select: { sessoes: true } } },
  });
  await appendAudit({ action: "DATA_ACCESS", dataType: "lista_pacientes", profissionalId: req.prof, ip: req.ip });
  return res.json(
    pacientes.map((p) => ({
      id: p.id,
      numero: p.numero,
      nome: lerNome(p, { pacienteId: p.id, profissionalId: req.prof, ip: req.ip }),
      sexo: p.sexo,
      etnia: p.etnia,
      sessoes: p._count.sessoes,
      criadoEm: p.criadoEm,
    })),
  );
});

// GET /pacientes/:id/sessoes — sessões (metadados) de um paciente, p/ comparar entre consultas
sessionsRouter.get("/pacientes/:id/sessoes", async (req: AuthedRequest, res: Response) => {
  const paciente = await prisma.paciente.findUnique({ where: { id: req.params.id }, select: { profissionalId: true } });
  if (!paciente || (req.user?.role !== "admin" && paciente.profissionalId !== req.prof)) {
    return res.status(404).json({ error: "paciente não encontrado" });
  }
  const sessoes = await prisma.sessao.findMany({
    where: { pacienteId: req.params.id },
    orderBy: { criadoEm: "desc" },
    select: { id: true, status: true, criadoEm: true, metrics: true, escalaMm: true, modelVersion: true },
  });
  await appendAudit({ action: "DATA_ACCESS", dataType: "sessoes_paciente", pacienteId: req.params.id, profissionalId: req.prof, ip: req.ip });
  return res.json(sessoes.map((s) => ({ ...s, metrics: fromJson(s.metrics) })));
});

// GET /pacientes/:id/toxina-90d — toxina (U) somada nas sessões dos últimos 90 dias (janela
// móvel real). Soma o snapshot já persistido em cada sessão — não recalcula com as regras/
// clamps de hoje, mantendo a dose como fato histórico estável.
sessionsRouter.get("/pacientes/:id/toxina-90d", async (req: AuthedRequest, res: Response) => {
  const paciente = await prisma.paciente.findUnique({ where: { id: req.params.id }, select: { profissionalId: true } });
  if (!paciente || (req.user?.role !== "admin" && paciente.profissionalId !== req.prof)) {
    return res.status(404).json({ error: "paciente não encontrado" });
  }
  const limite = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const agg = await prisma.sessao.aggregate({
    where: { pacienteId: req.params.id, criadoEm: { gte: limite } },
    _sum: { doseBtxU: true },
  });
  await appendAudit({ action: "DATA_ACCESS", dataType: "toxina_90d", pacienteId: req.params.id, profissionalId: req.prof, ip: req.ip });
  return res.json({ btxU: agg._sum.doseBtxU ?? 0 });
});

// GET /sessions/:id — sessão completa (fotos descriptadas)
sessionsRouter.get("/sessions/:id", async (req: AuthedRequest, res: Response) => {
  const s = await prisma.sessao.findUnique({ where: { id: req.params.id }, include: { fotos: true, paciente: true } });
  if (!s) return res.status(404).json({ error: "sessão não encontrada" });
  if (req.user?.role !== "admin" && s.paciente.profissionalId !== req.prof) {
    return res.status(404).json({ error: "sessão não encontrada" });
  }

  const fotos: Array<{ vista: string; dataUrl: string | null }> = [];
  for (const f of s.fotos) {
    if (f.deletada) {
      fotos.push({ vista: f.vista, dataUrl: null });
      continue;
    }
    try {
      const buf = await decryptPhoto({ encPath: f.encPath, iv: f.iv, tag: f.tag });
      fotos.push({ vista: f.vista, dataUrl: bufferToDataUrl(buf) });
    } catch {
      // Falha real de decifragem (chave errada/rotacionada, dado corrompido) — visualmente
      // idêntica ao dataUrl:null de um expurgo LGPD legítimo (f.deletada). Audita como
      // FAILURE para ficar distinguível: expurgo tem seu próprio "PURGE" na trilha.
      void appendAudit({
        action: "DATA_ACCESS",
        dataType: "foto",
        result: "FAILURE",
        failureReason: "decrypt_error",
        pacienteId: s.pacienteId,
        profissionalId: req.prof,
        ip: req.ip,
      }).catch(() => undefined);
      fotos.push({ vista: f.vista, dataUrl: null });
    }
  }

  await appendAudit({ action: "DATA_ACCESS", dataType: "sessao_completa", pacienteId: s.pacienteId, profissionalId: req.prof, ip: req.ip });
  return res.json({
    id: s.id,
    paciente: {
      id: s.paciente.id,
      nome: lerNome(s.paciente, { pacienteId: s.paciente.id, profissionalId: req.prof, ip: req.ip }),
      sexo: s.paciente.sexo,
      etnia: s.paciente.etnia,
      dataNascimento: s.paciente.dataNascimento,
    },
    status: s.status,
    escalaMm: s.escalaMm,
    modelVersion: s.modelVersion,
    criadoEm: s.criadoEm,
    deletarFotosEm: s.deletarFotosEm,
    landmarks: fromJson(s.landmarks),
    metrics: fromJson(s.metrics),
    edicoes: fromJson(s.edicoes),
    sugestoes: fromJson(s.sugestoes),
    fotos,
  });
});

// DELETE /sessions/:id — revogação: apaga a sessão e os arquivos de foto
sessionsRouter.delete("/sessions/:id", requireRole("admin", "prof"), async (req: AuthedRequest, res: Response) => {
  const s = await prisma.sessao.findUnique({ where: { id: req.params.id }, include: { fotos: true, paciente: true } });
  if (!s) return res.status(404).json({ error: "sessão não encontrada" });
  if (req.user?.role !== "admin" && s.paciente.profissionalId !== req.prof) {
    return res.status(404).json({ error: "sessão não encontrada" });
  }
  for (const f of s.fotos) await deletePhotoFile(f.encPath);
  await prisma.sessao.delete({ where: { id: s.id } });
  await appendAudit({ action: "DELETION", dataType: "sessao", pacienteId: s.pacienteId, profissionalId: req.prof, ip: req.ip, purpose: "revogacao" });
  return res.json({ ok: true });
});

// DELETE /pacientes/:id — LGPD (direito ao esquecimento): apaga a FICHA inteira do paciente
// — todas as sessões, todas as fotos (arquivos do disco) e o registro do paciente. Cascata do
// Prisma remove sessões/fotos no banco; aqui apagamos os arquivos cifrados antes.
sessionsRouter.delete("/pacientes/:id", requireRole("admin", "prof"), async (req: AuthedRequest, res: Response) => {
  const p = await prisma.paciente.findUnique({
    where: { id: req.params.id },
    include: { sessoes: { include: { fotos: true } } },
  });
  if (!p) return res.status(404).json({ error: "paciente não encontrado" });
  if (req.user?.role !== "admin" && p.profissionalId !== req.prof) {
    return res.status(404).json({ error: "paciente não encontrado" });
  }
  for (const s of p.sessoes) for (const f of s.fotos) await deletePhotoFile(f.encPath);
  await prisma.paciente.delete({ where: { id: p.id } }); // cascata remove sessões + fotos
  await appendAudit({
    action: "DELETION",
    dataType: "paciente",
    pacienteId: p.id,
    profissionalId: req.prof,
    ip: req.ip,
    purpose: "direito_ao_esquecimento",
  });
  return res.json({ ok: true, sessoesRemovidas: p.sessoes.length });
});

// GET /pacientes/:id/export — portabilidade LGPD (art. 18): devolve TODOS os dados do paciente
// num JSON estruturado e legível por máquina — ficha, consentimentos (finalidades + revogação),
// sessões (métricas, edições, sugestões, versões, doses) e as fotos decifradas. Isolado por
// tenant (404 anti-enumeração) e auditado como acesso com finalidade "portabilidade".
sessionsRouter.get("/pacientes/:id/export", async (req: AuthedRequest, res: Response) => {
  const paciente = await prisma.paciente.findUnique({
    where: { id: req.params.id },
    include: { sessoes: { include: { fotos: true }, orderBy: { criadoEm: "asc" } } },
  });
  if (!paciente || (req.user?.role !== "admin" && paciente.profissionalId !== req.prof)) {
    return res.status(404).json({ error: "paciente não encontrado" });
  }

  const consentimentos = await prisma.consent.findMany({
    where: { pacienteId: paciente.id },
    orderBy: { criadoEm: "asc" },
  });

  const sessoes = [];
  for (const s of paciente.sessoes) {
    const fotos = [];
    for (const f of s.fotos) {
      let dataUrl: string | null = null;
      if (!f.deletada) {
        try {
          dataUrl = bufferToDataUrl(await decryptPhoto({ encPath: f.encPath, iv: f.iv, tag: f.tag }));
        } catch {
          dataUrl = null; // decifragem falhou (chave rotacionada/dado corrompido) — não trava o export
        }
      }
      fotos.push({
        vista: f.vista,
        larguraPx: f.larguraPx,
        alturaPx: f.alturaPx,
        yaw: f.yaw,
        deletada: f.deletada,
        dataUrl,
      });
    }
    sessoes.push({
      id: s.id,
      status: s.status,
      criadoEm: s.criadoEm,
      escalaMm: s.escalaMm,
      modelVersion: s.modelVersion,
      consentVersion: s.consentVersion,
      dpiaVersion: s.dpiaVersion,
      metrics: fromJson(s.metrics),
      landmarks: fromJson(s.landmarks),
      edicoes: fromJson(s.edicoes),
      sugestoes: fromJson(s.sugestoes),
      doseBtxU: s.doseBtxU,
      doseAhMl: s.doseAhMl,
      deletarFotosEm: s.deletarFotosEm,
      fotos,
    });
  }

  await appendAudit({
    action: "EXPORT",
    dataType: "export_paciente",
    pacienteId: paciente.id,
    profissionalId: req.prof,
    ip: req.ip,
    purpose: "portabilidade",
  });

  return res.json({
    geradoEm: new Date().toISOString(),
    paciente: {
      id: paciente.id,
      numero: paciente.numero,
      nome: lerNome(paciente, { pacienteId: paciente.id, profissionalId: req.prof, ip: req.ip }),
      sexo: paciente.sexo,
      etnia: paciente.etnia,
      faixaEtaria: paciente.faixaEtaria,
      dataNascimento: paciente.dataNascimento,
      criadoEm: paciente.criadoEm,
    },
    consentimentos: consentimentos.map((c) => ({
      version: c.version,
      criadoEm: c.criadoEm,
      revogadoEm: c.revogadoEm,
      finalidades: {
        biometrico: c.biometrico,
        naoDiagnostico: c.naoDiagnostico,
        armazenamentoFoto: c.armazenamentoFoto,
        comparacaoLongitudinal: c.comparacaoLongitudinal,
        laudo: c.laudo,
        melhoriaModelo: c.melhoriaModelo,
      },
    })),
    sessoes,
  });
});
