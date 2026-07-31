// Testes unitários de src/encrypt.ts: round-trip de encryptText/decryptText e
// encryptPhoto/decryptPhoto (AES-256-GCM), e confirma que o dado cifrado não contém o
// texto/bytes em claro.

import fs from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

describe("encrypt", () => {
  let encryptText: (plain: string) => { ct: string; iv: string; tag: string };
  let decryptText: (e: { ct: string; iv: string; tag: string }) => string;
  let encryptPhoto: (data: Buffer, id: string) => Promise<{ encPath: string; iv: string; tag: string }>;
  let decryptPhoto: (ref: { encPath: string; iv: string; tag: string }) => Promise<Buffer>;
  let deletePhotoFile: (encPath: string) => Promise<void>;

  beforeAll(async () => {
    const mod = await import("../src/encrypt");
    encryptText = mod.encryptText;
    decryptText = mod.decryptText;
    encryptPhoto = mod.encryptPhoto;
    decryptPhoto = mod.decryptPhoto;
    deletePhotoFile = mod.deletePhotoFile;
  });

  afterAll(async () => {
    await fs.rm(process.env.STORAGE_DIR ?? "/tmp/aurea-test-storage", { recursive: true, force: true });
  });

  describe("encryptText / decryptText", () => {
    it("round-trip: decifra de volta ao texto original", () => {
      const original = "Maria da Silva — paciente sensível, LGPD";
      const enc = encryptText(original);
      const decrypted = decryptText(enc);
      expect(decrypted).toBe(original);
    });

    it("o texto cifrado (ct) não contém o texto em claro", () => {
      const original = "João dos Santos Oliveira";
      const enc = encryptText(original);
      expect(enc.ct).not.toContain(original);
      expect(enc.ct.toLowerCase()).not.toContain(Buffer.from(original).toString("hex").toLowerCase());
    });

    it("duas cifragens do mesmo texto produzem ciphertexts diferentes (IV aleatório)", () => {
      const original = "Nome Repetido";
      const enc1 = encryptText(original);
      const enc2 = encryptText(original);
      expect(enc1.ct).not.toBe(enc2.ct);
      expect(enc1.iv).not.toBe(enc2.iv);
    });

    it("lança erro ao decifrar com a tag adulterada (detecta violação de integridade)", () => {
      const enc = encryptText("dado íntegro");
      const adulterado = { ...enc, tag: "0".repeat(enc.tag.length) };
      expect(() => decryptText(adulterado)).toThrow();
    });
  });

  describe("encryptPhoto / decryptPhoto", () => {
    it("round-trip: decifra de volta aos bytes originais", async () => {
      const original = Buffer.from("conteúdo-binário-simulado-de-foto-0123456789", "utf8");
      const ref = await encryptPhoto(original, "foto-teste-1");
      const decrypted = await decryptPhoto(ref);
      expect(decrypted.equals(original)).toBe(true);
      await deletePhotoFile(ref.encPath);
    });

    it("o arquivo cifrado em disco não contém os bytes em claro", async () => {
      const original = Buffer.from("SEGREDO-CLINICO-EM-CLARO-NAO-PODE-VAZAR", "utf8");
      const ref = await encryptPhoto(original, "foto-teste-2");
      const rawFile = await fs.readFile(ref.encPath);
      expect(rawFile.includes(original)).toBe(false);
      await deletePhotoFile(ref.encPath);
    });

    it("deletePhotoFile remove o arquivo do disco", async () => {
      const ref = await encryptPhoto(Buffer.from("dado"), "foto-teste-3");
      await deletePhotoFile(ref.encPath);
      await expect(fs.access(ref.encPath)).rejects.toThrow();
    });
  });
});
