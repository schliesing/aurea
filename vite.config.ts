/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Alvo da API para o proxy LOCAL (dev/preview). 7611 é a porta da API do Scanner. Lemos
// process.env via globalThis para não exigir @types/node no tsconfig (que é browser-oriented);
// VITE_API_TARGET sobrescreve quando a API roda em outra porta (ex.: smoke test).
const apiTarget =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
    ?.VITE_API_TARGET ?? "http://localhost:7611";

export default defineConfig({
  plugins: [react()],
  // Em produção o nginx roteia /api → API. No dev/preview local, o mesmo proxy dá same-origin
  // (necessário para o cookie de sessão SameSite=Strict funcionar como em produção).
  server: {
    host: true,
    port: 5174,
    proxy: { "/api": apiTarget },
  },
  preview: {
    port: 4173,
    proxy: { "/api": apiTarget },
  },
  // Shaders e o modelo .task são servidos como assets estáticos.
  assetsInclude: ["**/*.glsl", "**/*.vert", "**/*.frag", "**/*.task"],
  test: {
    globals: true,
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
