// Perfil da clínica — camada de API (serialização). Garante que getMeuPerfil/salvarMeuPerfil
// batem no endpoint certo (método + rota) e (de)serializam o corpo como esperado. `fetch` é
// stubado; não sobe backend.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getMeuPerfil, salvarMeuPerfil, type PerfilProfissional } from "../src/lib/api";

const PERFIL: PerfilProfissional = {
  nomeClinica: "Clínica Aurora",
  cnpj: "12.345.678/0001-99",
  responsavelTecnico: "Dra. Marina Alves",
  registroConselho: "CRO-SP 54321",
  telefone: "(11) 90000-0000",
  endereco: "Av. Central, 100 — São Paulo/SP",
  emailContato: "contato@aurora.com.br",
  logoDataUrl: "data:image/png;base64,AAAA",
  perfilCompletoEm: "2026-07-01T12:00:00.000Z",
};

function stubFetch(body: unknown, ok = true, status = 200) {
  const spy = vi.fn(
    async (_url: string, _init?: RequestInit): Promise<Response> =>
      ({
        ok,
        status,
        json: async () => body,
        text: async () => JSON.stringify(body),
      }) as unknown as Response,
  );
  vi.stubGlobal("fetch", spy);
  return spy;
}

describe("perfil api", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("getMeuPerfil faz GET em /api/me/perfil e desserializa o perfil", async () => {
    const spy = stubFetch(PERFIL);
    const out = await getMeuPerfil();

    expect(spy).toHaveBeenCalledTimes(1);
    const [url, init] = spy.mock.calls[0];
    expect(url).toBe("/api/me/perfil");
    // GET não define method explícito (init pode ser undefined)
    expect((init as RequestInit | undefined)?.method ?? "GET").toBe("GET");
    expect(out).toEqual(PERFIL);
    expect(out.nomeClinica).toBe("Clínica Aurora");
  });

  it("salvarMeuPerfil faz PUT em /api/me/perfil com o corpo serializado", async () => {
    const spy = stubFetch(PERFIL);
    const entrada = {
      nomeClinica: "Clínica Aurora",
      cnpj: "12.345.678/0001-99",
      logoDataUrl: "data:image/png;base64,AAAA",
    };
    const out = await salvarMeuPerfil(entrada);

    expect(spy).toHaveBeenCalledTimes(1);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/me/perfil");
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body as string)).toEqual(entrada);
    // resposta desserializada de volta em PerfilProfissional
    expect(out.perfilCompletoEm).toBe("2026-07-01T12:00:00.000Z");
  });

  it("propaga erro quando a resposta não é ok", async () => {
    stubFetch({ error: "logo muito grande" }, false, 400);
    await expect(salvarMeuPerfil({ logoDataUrl: "data:image/png;base64,zzz" })).rejects.toThrow(/400/);
  });
});
