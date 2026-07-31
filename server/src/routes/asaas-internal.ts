import { Router, type Request, type Response } from "express";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import { prisma } from "../db";

const router = Router();
const ALLOWED_REFS = new Set(["AUREA_SCANNER", "AUREA_SCANNER_ANNUAL"]);

function internalToken(): string | null {
  if (process.env.SCANNER_INTERNAL_TOKEN) return process.env.SCANNER_INTERNAL_TOKEN;
  try {
    const envText = execFileSync("/root/bin/cofre", { encoding: "utf8", timeout: 5000 });
    const line = envText
      .split(/\r?\n/)
      .find((item) => item.startsWith("SCANNER_INTERNAL_TOKEN=") || item.startsWith("RENDER_INTERNAL_TOKEN="));
    return line ? line.slice(line.indexOf("=") + 1).replace(/^['"]|['"]$/g, "") : null;
  } catch {
    return null;
  }
}

function authorized(req: Request): boolean {
  const expected = internalToken();
  const received = String(req.header("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!expected || !received) return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Entrada privada do webhook central Asaas; não usa JWT de usuário. */
router.post("/api/internal/asaas", async (req: Request, res: Response) => {
  if (!authorized(req)) return res.status(401).json({ error: "unauthorized" });

  const externalReference = String(req.body?.externalReference || "");
  const status = req.body?.status === "paid" ? "active" : "canceled";
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (!ALLOWED_REFS.has(externalReference) || !email) {
    return res.status(400).json({ error: "invalid_billing_payload" });
  }

  const prof = await prisma.profissional.findFirst({ where: { email } });
  if (!prof) return res.status(202).json({ ok: false, userNotFound: true });

  const durationDays = externalReference.endsWith("_ANNUAL") ? 370 : 35;
  await prisma.profissional.update({
    where: { id: prof.id },
    data: {
      subscriptionStatus: status,
      subscriptionCurrentPeriodEnd: status === "active"
        ? new Date(Date.now() + durationDays * 86400000)
        : new Date(),
    },
  });

  return res.json({ ok: true, id: prof.id, status, externalReference });
});

export { router as asaasInternalRouter };
