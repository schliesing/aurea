// Global setup do Vitest (roda uma vez, em processo separado, antes de TODOS os test files).
// Cria o banco SQLite descartável de teste e aplica o schema via `prisma db push`.
// NUNCA aponta para server/prisma/dev.db (produção) — sempre um arquivo em /tmp.

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.resolve(__dirname, "..");

export const TEST_DB_PATH = "/tmp/aurea-test.db";
export const TEST_DATABASE_URL = `file:${TEST_DB_PATH}`;

export async function setup(): Promise<void> {
  // arquivo descartável: sempre começa limpo
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    const f = `${TEST_DB_PATH}${suffix}`;
    if (fs.existsSync(f)) fs.rmSync(f);
  }

  execFileSync("npx", ["prisma", "db", "push", "--skip-generate", "--accept-data-loss"], {
    cwd: SERVER_DIR,
    env: {
      ...process.env,
      DATABASE_URL: TEST_DATABASE_URL,
    },
    stdio: "inherit",
  });
}

export async function teardown(): Promise<void> {
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    const f = `${TEST_DB_PATH}${suffix}`;
    if (fs.existsSync(f)) fs.rmSync(f);
  }
}
