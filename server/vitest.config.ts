import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    globals: false,
    environment: "node",
    // globalSetup roda 1x em processo separado: cria/derruba o banco SQLite de teste.
    globalSetup: ["./tests/global-setup.ts"],
    // setupFiles roda antes de CADA test file, no mesmo contexto: define env vars obrigatórias
    // antes de qualquer import (dinâmico) dos módulos da aplicação.
    setupFiles: ["./tests/setup-env.ts"],
    // suíte mexe em banco/arquivos compartilhados (mesmo arquivo SQLite) — evita corrida entre
    // test files rodando em paralelo.
    fileParallelism: false,
    testTimeout: 15000,
    hookTimeout: 20000,
    include: ["tests/**/*.test.ts"],
  },
});
