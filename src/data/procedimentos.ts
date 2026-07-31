// Dataset de procedimentos de harmonização facial (ácido hialurônico + botox).
// Gerado por estudo verificado (workflow 'estudo-procedimentos-harmonizacao', 2026-06-26).
// Conteúdo EDUCATIVO — ver `disclaimer`. Coordenadas xPct/yPct = rosto de frente (0-100).

export type Agente = "Ácido hialurônico" | "Toxina botulínica";
export type Lado = "centro" | "direito" | "esquerdo" | "ambos";
export type Vista = "frente" | "perfil-direito" | "perfil-esquerdo";

export interface PontoAplicacao {
  label: string;
  xPct: number;
  yPct: number;
  lado: Lado;
}

export interface Procedimento {
  id: string;
  nome: string;
  agente: Agente;
  regiao: string;
  oQueFaz: string;
  ordemSugerida: number;
  vista: Vista;
  pontos: PontoAplicacao[];
}

export const procedimentos: Procedimento[] = [
  {
    "id": "mandibula-contorno",
    "nome": "Contorno e ângulo da mandíbula",
    "agente": "Ácido hialurônico",
    "regiao": "Terço inferior - linha da mandíbula",
    "oQueFaz": "Pode marcar mais a linha do maxilar e dar de volta o 'cantinho' da mandíbula que costuma arredondar com o tempo; resultados variam de pessoa para pessoa.",
    "ordemSugerida": 1,
    "vista": "perfil-direito",
    "pontos": [
      {
        "label": "Ângulo da mandíbula (direito)",
        "xPct": 18,
        "yPct": 72,
        "lado": "direito"
      },
      {
        "label": "Ângulo da mandíbula (esquerdo)",
        "xPct": 82,
        "yPct": 72,
        "lado": "esquerdo"
      },
      {
        "label": "Corpo da mandíbula (direito)",
        "xPct": 28,
        "yPct": 80,
        "lado": "direito"
      },
      {
        "label": "Corpo da mandíbula (esquerdo)",
        "xPct": 72,
        "yPct": 80,
        "lado": "esquerdo"
      }
    ]
  },
  {
    "id": "queixo-projecao",
    "nome": "Projeção de queixo (mento)",
    "agente": "Ácido hialurônico",
    "regiao": "Terço inferior - queixo",
    "oQueFaz": "Pode projetar e alongar levemente o queixo, ajudando a equilibrar o perfil quando o queixo é mais 'para dentro'; o efeito tende a ser mais visível de lado.",
    "ordemSugerida": 2,
    "vista": "perfil-direito",
    "pontos": [
      {
        "label": "Centro do queixo",
        "xPct": 50,
        "yPct": 92,
        "lado": "centro"
      },
      {
        "label": "Lateral do queixo (direito)",
        "xPct": 42,
        "yPct": 90,
        "lado": "direito"
      },
      {
        "label": "Lateral do queixo (esquerdo)",
        "xPct": 58,
        "yPct": 90,
        "lado": "esquerdo"
      }
    ]
  },
  {
    "id": "masseter-toxina",
    "nome": "Masseter (afinar terço inferior / bruxismo)",
    "agente": "Toxina botulínica",
    "regiao": "Terço inferior - músculo da mastigação",
    "oQueFaz": "Pode relaxar e afinar aos poucos o músculo da mastigação, suavizando o aspecto mais quadrado do rosto e ajudando em casos de bruxismo; o resultado costuma aparecer ao longo de semanas e varia por pessoa.",
    "ordemSugerida": 3,
    "vista": "frente",
    "pontos": [
      {
        "label": "Ventre do masseter (direito)",
        "xPct": 24,
        "yPct": 74,
        "lado": "direito"
      },
      {
        "label": "Ventre do masseter (esquerdo)",
        "xPct": 76,
        "yPct": 74,
        "lado": "esquerdo"
      }
    ]
  },
  {
    "id": "zigomatico-malar",
    "nome": "Maçãs do rosto (volume malar)",
    "agente": "Ácido hialurônico",
    "regiao": "Terço médio - zigomático",
    "oQueFaz": "Pode devolver volume às maçãs do rosto e dar leve sustentação ao terço médio, o que tende a deixar o rosto com aspecto mais descansado; os resultados variam.",
    "ordemSugerida": 4,
    "vista": "frente",
    "pontos": [
      {
        "label": "Projeção zigomática (direito)",
        "xPct": 30,
        "yPct": 50,
        "lado": "direito"
      },
      {
        "label": "Projeção zigomática (esquerdo)",
        "xPct": 70,
        "yPct": 50,
        "lado": "esquerdo"
      },
      {
        "label": "Maçã medial (direito)",
        "xPct": 38,
        "yPct": 52,
        "lado": "direito"
      },
      {
        "label": "Maçã medial (esquerdo)",
        "xPct": 62,
        "yPct": 52,
        "lado": "esquerdo"
      }
    ]
  },
  {
    "id": "temporas",
    "nome": "Têmporas (fossa temporal)",
    "agente": "Ácido hialurônico",
    "regiao": "Terço superior - laterais da testa",
    "oQueFaz": "Pode preencher a depressão que aparece na lateral da testa com o tempo, suavizando a transição entre olho, testa e maçã; o efeito varia conforme a anatomia.",
    "ordemSugerida": 5,
    "vista": "frente",
    "pontos": [
      {
        "label": "Depressão temporal (direito)",
        "xPct": 22,
        "yPct": 36,
        "lado": "direito"
      },
      {
        "label": "Depressão temporal (esquerdo)",
        "xPct": 78,
        "yPct": 36,
        "lado": "esquerdo"
      }
    ]
  },
  {
    "id": "rinomodelacao",
    "nome": "Rinomodelação (nariz sem cirurgia)",
    "agente": "Ácido hialurônico",
    "regiao": "Terço médio - nariz",
    "oQueFaz": "Pode disfarçar pequenas saliências do dorso e ajustar levemente a ponta, deixando o nariz com aparência mais alinhada de perfil. Não reduz o tamanho do nariz nem trata respiração. Esta é uma das regiões de MAIOR RISCO (zona perigosa, com risco raro porém grave de complicação vascular e perda de visão); exige profissional habilitado.",
    "ordemSugerida": 6,
    "vista": "perfil-direito",
    "pontos": [
      {
        "label": "Rádix (raiz do nariz)",
        "xPct": 50,
        "yPct": 40,
        "lado": "centro"
      },
      {
        "label": "Dorso",
        "xPct": 50,
        "yPct": 52,
        "lado": "centro"
      },
      {
        "label": "Ponta",
        "xPct": 50,
        "yPct": 66,
        "lado": "centro"
      }
    ]
  },
  {
    "id": "olheira-tear-trough",
    "nome": "Olheira / sulco lacrimal (tear trough)",
    "agente": "Ácido hialurônico",
    "regiao": "Terço médio - região abaixo dos olhos",
    "oQueFaz": "Em pequeno volume, pode suavizar o 'vale' fundo abaixo do olho que dá aspecto de cansaço. A seleção do paciente é importante (quem acorda inchado costuma não ser bom candidato) e os resultados variam.",
    "ordemSugerida": 7,
    "vista": "frente",
    "pontos": [
      {
        "label": "Sulco infraorbital (direito)",
        "xPct": 40,
        "yPct": 44,
        "lado": "direito"
      },
      {
        "label": "Sulco infraorbital (esquerdo)",
        "xPct": 60,
        "yPct": 44,
        "lado": "esquerdo"
      }
    ]
  },
  {
    "id": "nasogeniano",
    "nome": "Sulco nasogeniano (bigode-chinês)",
    "agente": "Ácido hialurônico",
    "regiao": "Terço médio/inferior - sulco do nariz ao canto da boca",
    "oQueFaz": "Pode suavizar a dobra que vai do nariz ao canto da boca, geralmente com melhor resultado quando se trata também a sustentação do terço médio em vez de só preencher o sulco; os resultados variam.",
    "ordemSugerida": 8,
    "vista": "frente",
    "pontos": [
      {
        "label": "Sulco nasogeniano superior (direito)",
        "xPct": 40,
        "yPct": 62,
        "lado": "direito"
      },
      {
        "label": "Sulco nasogeniano superior (esquerdo)",
        "xPct": 60,
        "yPct": 62,
        "lado": "esquerdo"
      },
      {
        "label": "Sulco nasogeniano inferior (direito)",
        "xPct": 44,
        "yPct": 72,
        "lado": "direito"
      },
      {
        "label": "Sulco nasogeniano inferior (esquerdo)",
        "xPct": 56,
        "yPct": 72,
        "lado": "esquerdo"
      }
    ]
  },
  {
    "id": "labios",
    "nome": "Lábios (volume e contorno)",
    "agente": "Ácido hialurônico",
    "regiao": "Terço inferior - lábios",
    "oQueFaz": "Pode dar volume, definir o contorno e melhorar a proporção dos lábios, buscando um aspecto proporcional ao rosto; a injeção deve respeitar o trajeto das artérias labiais e os resultados variam por pessoa.",
    "ordemSugerida": 9,
    "vista": "frente",
    "pontos": [
      {
        "label": "Centro do lábio superior",
        "xPct": 50,
        "yPct": 82,
        "lado": "centro"
      },
      {
        "label": "Comissura (direito)",
        "xPct": 42,
        "yPct": 84,
        "lado": "direito"
      },
      {
        "label": "Comissura (esquerdo)",
        "xPct": 58,
        "yPct": 84,
        "lado": "esquerdo"
      }
    ]
  },
  {
    "id": "marionete",
    "nome": "Linha da marionete (sulco labiomandibular)",
    "agente": "Ácido hialurônico",
    "regiao": "Terço inferior - cantos da boca ao queixo",
    "oQueFaz": "Pode suavizar as linhas que descem dos cantos da boca em direção ao queixo, geralmente com melhor efeito quando combinada à sustentação do queixo; com frequência se combina com toxina, e os resultados variam.",
    "ordemSugerida": 10,
    "vista": "frente",
    "pontos": [
      {
        "label": "Início no canto da boca (direito)",
        "xPct": 42,
        "yPct": 84,
        "lado": "direito"
      },
      {
        "label": "Início no canto da boca (esquerdo)",
        "xPct": 58,
        "yPct": 84,
        "lado": "esquerdo"
      },
      {
        "label": "Final próximo ao queixo (direito)",
        "xPct": 38,
        "yPct": 90,
        "lado": "direito"
      },
      {
        "label": "Final próximo ao queixo (esquerdo)",
        "xPct": 62,
        "yPct": 90,
        "lado": "esquerdo"
      }
    ]
  },
  {
    "id": "glabela-toxina",
    "nome": "Glabela / linhas do 'bravo' (vinco entre as sobrancelhas)",
    "agente": "Toxina botulínica",
    "regiao": "Terço superior - entre as sobrancelhas",
    "oQueFaz": "Pode suavizar as linhas verticais entre as sobrancelhas (feitas pelos músculos corrugadores) e a linha horizontal na raiz do nariz (do músculo prócero) — são vincos diferentes, de músculos diferentes. Tende a deixar a expressão mais descansada; o resultado varia.",
    "ordemSugerida": 11,
    "vista": "frente",
    "pontos": [
      {
        "label": "Prócero (raiz do nariz)",
        "xPct": 50,
        "yPct": 34,
        "lado": "centro"
      },
      {
        "label": "Corrugador (direito)",
        "xPct": 44,
        "yPct": 31,
        "lado": "direito"
      },
      {
        "label": "Corrugador (esquerdo)",
        "xPct": 56,
        "yPct": 31,
        "lado": "esquerdo"
      }
    ]
  },
  {
    "id": "testa-toxina",
    "nome": "Linhas da testa (rugas horizontais)",
    "agente": "Toxina botulínica",
    "regiao": "Terço superior - testa",
    "oQueFaz": "Pode suavizar as linhas horizontais da testa, em geral com dose conservadora para preservar algum movimento. Aplicação em excesso ou muito baixa pode causar queda da sobrancelha e 'olhar pesado', por isso respeita-se distância de segurança até a sobrancelha; resultados variam.",
    "ordemSugerida": 12,
    "vista": "frente",
    "pontos": [
      {
        "label": "Testa central",
        "xPct": 50,
        "yPct": 22,
        "lado": "centro"
      },
      {
        "label": "Testa (direito)",
        "xPct": 36,
        "yPct": 24,
        "lado": "direito"
      },
      {
        "label": "Testa (esquerdo)",
        "xPct": 64,
        "yPct": 24,
        "lado": "esquerdo"
      }
    ]
  },
  {
    "id": "pes-de-galinha",
    "nome": "Pés de galinha (cantos dos olhos)",
    "agente": "Toxina botulínica",
    "regiao": "Terço superior - cantos externos dos olhos",
    "oQueFaz": "Pode suavizar as linhas que se formam no canto externo dos olhos ao sorrir, preservando uma expressão natural; os resultados variam de pessoa para pessoa.",
    "ordemSugerida": 13,
    "vista": "frente",
    "pontos": [
      { "label": "Canto externo (direito)", "xPct": 18, "yPct": 40, "lado": "direito" },
      { "label": "Canto externo (esquerdo)", "xPct": 82, "yPct": 40, "lado": "esquerdo" }
    ]
  }
];

export const disclaimer = "Conteúdo exclusivamente educativo e ilustrativo. Não é recomendação, prescrição, protocolo de aplicação nem promessa de resultado. Os pontos e coordenadas mostrados são aproximações didáticas em um rosto 'médio' e NÃO substituem a avaliação anatômica individual, com palpação e mapeamento em consulta presencial. Procedimentos injetáveis têm riscos (incluindo, em casos raros, oclusão vascular e perda de visão) e só podem ser indicados e realizados, com produtos registrados na ANVISA, por profissional legalmente habilitado. Resultados, duração e segurança variam de pessoa para pessoa. A reversão do ácido hialurônico com hialuronidase é um manejo de emergência, não uma garantia de segurança absoluta. É recomendável triagem para Transtorno Dismórfico Corporal antes de qualquer procedimento estético. Nenhuma dose ou técnica deve ser reproduzida com base neste material.";
