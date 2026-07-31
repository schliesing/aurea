// Laudo PDF — marca da clínica. Verifica que gerarLaudoPDF USA o perfil quando presente
// (nome da clínica no cabeçalho, responsável/registro no rodapé, logo desenhado) e cai no
// cabeçalho genérico quando ausente — sem quebrar em nenhum dos casos. O módulo `jspdf` é
// mockado: capturamos as chamadas de text/addImage e evitamos escrever arquivo no disco.

import { describe, it, expect, vi, beforeEach } from "vitest";
import type { LaudoProfissional, RastreabilidadeLaudo } from "../src/lib/pdf";
import type { CaptureConsistency } from "../src/lib/capture-consistency";

// ---- mock do jsPDF: registra text/addImage/save numa instância acessível ao teste ----
interface FakeDoc {
  texts: string[];
  images: string[];
  saved: string[];
}
const docs: FakeDoc[] = [];

vi.mock("jspdf", () => {
  class FakeJsPDF implements FakeDoc {
    texts: string[] = [];
    images: string[] = [];
    saved: string[] = [];
    constructor() {
      docs.push(this);
    }
    setFont() {}
    setFontSize() {}
    setTextColor() {}
    setDrawColor() {}
    line() {}
    addPage() {}
    text(t: string) {
      this.texts.push(t);
    }
    addImage(data: string) {
      this.images.push(data);
    }
    save(name: string) {
      this.saved.push(name);
    }
  }
  return { jsPDF: FakeJsPDF };
});

// importado DEPOIS do mock para que o import dinâmico dentro de gerarLaudoPDF pegue o fake
import { gerarLaudoPDF } from "../src/lib/pdf";

const baseOpts = {
  pacienteNome: "Paciente Teste",
  sexo: "f",
  etnia: "parda",
  metrics: null,
  hipoteses: [],
};

const PERFIL: LaudoProfissional = {
  nomeClinica: "Clínica Aurora",
  cnpj: "12.345.678/0001-99",
  responsavelTecnico: "Dra. Marina Alves",
  registroConselho: "CRO-SP 54321",
  telefone: "(11) 90000-0000",
  endereco: "Av. Central, 100",
  emailContato: "contato@aurora.com.br",
  logoDataUrl: "data:image/png;base64,AAAABBBB",
};

const ultimoDoc = () => docs[docs.length - 1];

describe("gerarLaudoPDF — marca da clínica", () => {
  beforeEach(() => {
    docs.length = 0;
  });

  it("usa o cabeçalho genérico quando não há perfil", async () => {
    await expect(gerarLaudoPDF({ ...baseOpts })).resolves.toBeUndefined();
    const d = ultimoDoc();
    const todo = d.texts.join("\n");
    expect(todo).toContain("Laudo — Análise Facial");
    expect(todo).not.toContain("Clínica Aurora");
    expect(d.images).toHaveLength(0); // sem snapshot e sem logo
    expect(d.saved).toHaveLength(1);
  });

  it("aceita perfil vazio (todos os campos undefined) sem quebrar e cai no genérico", async () => {
    await expect(gerarLaudoPDF({ ...baseOpts, profissional: {} })).resolves.toBeUndefined();
    const d = ultimoDoc();
    expect(d.texts.join("\n")).toContain("Laudo — Análise Facial");
  });

  it("desenha nome da clínica no topo e responsável/registro/CNPJ no rodapé", async () => {
    await expect(gerarLaudoPDF({ ...baseOpts, profissional: PERFIL })).resolves.toBeUndefined();
    const d = ultimoDoc();
    const todo = d.texts.join("\n");
    expect(todo).toContain("Clínica Aurora");
    expect(todo).toContain("Dra. Marina Alves");
    expect(todo).toContain("CRO-SP 54321");
    expect(todo).toContain("12.345.678/0001-99");
    expect(todo).toContain("contato@aurora.com.br");
    // o título genérico segue presente como subtítulo (mantém claro que é o laudo)
    expect(todo).toContain("Laudo — Análise Facial");
    // logo foi desenhado
    expect(d.images).toContain(PERFIL.logoDataUrl);
  });

  it("sem logo, não chama addImage mas ainda escreve a identidade textual", async () => {
    const semLogo: LaudoProfissional = { ...PERFIL, logoDataUrl: null };
    await expect(gerarLaudoPDF({ ...baseOpts, profissional: semLogo })).resolves.toBeUndefined();
    const d = ultimoDoc();
    expect(d.images).toHaveLength(0);
    expect(d.texts.join("\n")).toContain("Clínica Aurora");
  });
});

const CONS_BOA: CaptureConsistency = {
  nCapturas: 3,
  metricas: [],
  nivelGeral: "consistente",
  indiceRepresentativa: 1,
  recomendaRepetir: false,
  resumo: "3 capturas · consistência boa · captura 2 é a mais representativa.",
};

const RASTREIO: RastreabilidadeLaudo = {
  modelVersion: "mp-2026.06",
  consentVersion: "consent-v1-2026-06",
  larguraPx: 1280,
  alturaPx: 960,
  pose: { yaw: 2, pitch: -1, roll: 0, confiavel: true },
  confiancaMm: 0.93,
  consistencia: CONS_BOA,
  edicoesManuais: 4,
  fonteFaixas: "por sexo (feminino) e etnia · provisórias",
};

describe("gerarLaudoPDF — parâmetros e rastreabilidade (laudo versionado)", () => {
  beforeEach(() => {
    docs.length = 0;
  });

  it("desenha versões, captura, confiança e edições quando há rastreabilidade", async () => {
    await expect(gerarLaudoPDF({ ...baseOpts, rastreabilidade: RASTREIO })).resolves.toBeUndefined();
    const todo = ultimoDoc().texts.join("\n");
    expect(todo).toContain("Parâmetros e rastreabilidade");
    expect(todo).toContain("modelo mp-2026.06");
    expect(todo).toContain("consentimento consent-v1-2026-06");
    expect(todo).toContain("1280×960 px");
    expect(todo).toContain("confiável");
    expect(todo).toContain("Confiança da escala em mm: 93%");
    expect(todo).toContain("Edições manuais aplicadas na simulação: 4");
  });

  it("resume a consistência entre capturas quando há 2+ repetições", async () => {
    await expect(gerarLaudoPDF({ ...baseOpts, rastreabilidade: RASTREIO })).resolves.toBeUndefined();
    expect(ultimoDoc().texts.join("\n")).toContain("consistência boa");
  });

  it("omite a consistência quando há menos de 2 capturas", async () => {
    const umaCaptura: CaptureConsistency = { ...CONS_BOA, nCapturas: 1, resumo: "Apenas 1 captura." };
    await expect(
      gerarLaudoPDF({ ...baseOpts, rastreabilidade: { ...RASTREIO, consistencia: umaCaptura } }),
    ).resolves.toBeUndefined();
    expect(ultimoDoc().texts.join("\n")).not.toContain("Consistência entre capturas");
  });

  it("propaga o aviso de baixa confiança em mm quando a pose degrada a medida", async () => {
    const rastr: RastreabilidadeLaudo = {
      ...RASTREIO,
      confiancaMm: 0.6,
      avisoMm: "Rotação lateral reduz a precisão em mm.",
      pose: { yaw: 14, pitch: 0, roll: 0, confiavel: false },
    };
    await expect(gerarLaudoPDF({ ...baseOpts, rastreabilidade: rastr })).resolves.toBeUndefined();
    const todo = ultimoDoc().texts.join("\n");
    expect(todo).toContain("Confiança da escala em mm: 60%");
    expect(todo).toContain("Rotação lateral reduz a precisão em mm.");
    expect(todo).toContain("baixa confiança");
  });

  it("registra ausência de edições manuais quando não houve simulação", async () => {
    await expect(
      gerarLaudoPDF({ ...baseOpts, rastreabilidade: { ...RASTREIO, edicoesManuais: 0 } }),
    ).resolves.toBeUndefined();
    expect(ultimoDoc().texts.join("\n")).toContain("Sem edições manuais na simulação.");
  });

  it("não desenha a seção quando não há rastreabilidade", async () => {
    await expect(gerarLaudoPDF({ ...baseOpts })).resolves.toBeUndefined();
    expect(ultimoDoc().texts.join("\n")).not.toContain("Parâmetros e rastreabilidade");
  });
});

describe("gerarLaudoPDF — checklist clínico", () => {
  beforeEach(() => {
    docs.length = 0;
  });

  it("imprime os itens do checklist marcados com [x]/[  ] e as observações", async () => {
    const checklist = {
      anamnese: true,
      alergias: true,
      gestacao: false,
      anticoagulantes: false,
      procedimentosPrevios: false,
      triagemTdc: true,
      consentimento: true,
      observacoes: "Paciente ciente das limitações.",
    };
    await expect(gerarLaudoPDF({ ...baseOpts, checklist })).resolves.toBeUndefined();
    const todo = ultimoDoc().texts.join("\n");
    expect(todo).toContain("Checklist clínico");
    expect(todo).toContain("[x] Anamnese e histórico de saúde coletados");
    expect(todo).toContain("[  ] Gestação/amamentação verificada");
    expect(todo).toContain("Obs.: Paciente ciente das limitações.");
  });

  it("não desenha a seção quando não há checklist", async () => {
    await expect(gerarLaudoPDF({ ...baseOpts })).resolves.toBeUndefined();
    expect(ultimoDoc().texts.join("\n")).not.toContain("Checklist clínico");
  });
});
