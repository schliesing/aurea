// Criptografia da foto em repouso (AES-256-GCM). A imagem chega do cliente (base64),
// é cifrada e gravada como arquivo .enc; o IV e a tag de autenticação ficam no banco.
// A chave vem de PHOTO_ENCRYPTION_KEY (32 bytes hex) — fora do código.

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const STORAGE = process.env.STORAGE_DIR ?? "./storage";

function key(): Buffer {
  const k = Buffer.from(process.env.PHOTO_ENCRYPTION_KEY ?? "", "hex");
  if (k.length !== 32) {
    throw new Error("PHOTO_ENCRYPTION_KEY ausente ou inválida (precisa de 32 bytes hex).");
  }
  return k;
}

export interface EncryptedRef {
  encPath: string;
  iv: string;
  tag: string;
}

export async function encryptPhoto(data: Buffer, id: string): Promise<EncryptedRef> {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(data), cipher.final()]);
  const tag = cipher.getAuthTag();
  await fs.mkdir(STORAGE, { recursive: true });
  const encPath = path.join(STORAGE, `${id}.enc`);
  await fs.writeFile(encPath, enc);
  return { encPath, iv: iv.toString("hex"), tag: tag.toString("hex") };
}

export async function decryptPhoto(ref: EncryptedRef): Promise<Buffer> {
  const enc = await fs.readFile(ref.encPath);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(ref.iv, "hex"));
  decipher.setAuthTag(Buffer.from(ref.tag, "hex"));
  return Buffer.concat([decipher.update(enc), decipher.final()]);
}

export async function deletePhotoFile(encPath: string): Promise<void> {
  try {
    await fs.unlink(encPath);
  } catch {
    /* já removido */
  }
}

export interface EncryptedText {
  ct: string; // ciphertext hex
  iv: string;
  tag: string;
}

/** Cifra um texto curto (ex.: nome do paciente) em repouso (AES-256-GCM). */
export function encryptText(plain: string): EncryptedText {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return { ct: ct.toString("hex"), iv: iv.toString("hex"), tag: cipher.getAuthTag().toString("hex") };
}

/** Decifra o texto cifrado por encryptText. Lança se a tag não bater (adulteração). */
export function decryptText(e: EncryptedText): string {
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(e.iv, "hex"));
  decipher.setAuthTag(Buffer.from(e.tag, "hex"));
  return Buffer.concat([decipher.update(Buffer.from(e.ct, "hex")), decipher.final()]).toString("utf8");
}

/** "data:image/png;base64,...." → Buffer (e o mime). */
export function dataUrlToBuffer(dataUrl: string): { buffer: Buffer; mime: string } {
  const m = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl);
  if (!m) throw new Error("dataUrl inválida");
  return { mime: m[1], buffer: Buffer.from(m[2], "base64") };
}

export function bufferToDataUrl(buf: Buffer, mime = "image/png"): string {
  return `data:${mime};base64,${buf.toString("base64")}`;
}
