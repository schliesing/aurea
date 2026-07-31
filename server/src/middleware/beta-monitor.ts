// Monitoramento do BETA-TESTER: para contas betaTester (marcadas pelo requireAuth em
// req.betaTester), grava uma linha de BetaAtividade por request no 'finish' da response —
// método, rota SEM query string, status final, mensagem de erro (quando 4xx/5xx) e IP.
// NUNCA corpo/foto/dado de paciente. Best-effort e fire-and-forget: qualquer falha aqui é
// engolida — o monitoramento jamais derruba ou atrasa a request do usuário.
// Montar LOGO APÓS o requireAuth (index.ts e tests/helpers/app.ts).

import type { NextFunction, Response } from "express";
import { prisma } from "../db";
import type { AuthedRequest } from "../auth";

export function betaMonitor(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.betaTester || !req.prof) {
    next();
    return;
  }
  // rota completa sem query (req.path já vem sem query; baseUrl devolve o prefixo de montagem)
  const rota = `${req.baseUrl ?? ""}${req.path}`;
  if (rota === "/api/health" || req.path === "/health") {
    next();
    return;
  }
  const profissionalId = req.prof;
  const metodo = req.method;
  const ip = req.ip ?? "";

  // captura a mensagem de erro do body JSON (as rotas respondem { error: "..." }) — o evento
  // 'finish' não tem acesso ao corpo, então interceptamos o res.json antes.
  let erroMsg: string | null = null;
  const jsonOriginal = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (body && typeof body === "object" && "error" in body) {
      const e = (body as { error?: unknown }).error;
      if (typeof e === "string") erroMsg = e;
    }
    return jsonOriginal(body);
  }) as typeof res.json;

  res.on("finish", () => {
    try {
      const status = res.statusCode;
      void prisma.betaAtividade
        .create({
          data: {
            profissionalId,
            metodo,
            rota,
            status,
            erro: status >= 400 ? erroMsg : null,
            ip,
          },
        })
        .catch(() => undefined);
    } catch {
      // best-effort: monitoramento nunca pode quebrar a response (já enviada, inclusive)
    }
  });

  next();
}
