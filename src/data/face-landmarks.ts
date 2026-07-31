// SINGLE SOURCE OF TRUTH — índice → ponto anatômico da malha canônica MediaPipe FaceMesh (478 pts).
// O Google NÃO publica este mapa oficialmente (gap conhecido). Cada índice abaixo foi
// VALIDADO contra a fixture real `landmarks-mulher.ts` (478 pts extraídos de foto real):
// as posições %-da-imagem batem com a anatomia esperada (ver comentários x≈/y≈).
// Convenção "direito/esquerdo" = lado ANATÔMICO do paciente (numa foto frontal não-espelhada,
// o lado direito do paciente aparece à ESQUERDA da imagem, x<50).

// ---- Linha média (perfil + simetria) ----
export const TRICHION = 10; // topo da testa (proxy de trichion)        x≈49 y≈30
export const TESTA_MEIO = 151; //                                        x≈49 y≈34
export const GLABELA = 9; // entre as sobrancelhas                       x≈49 y≈38
export const NASION = 168; // raiz do nariz (ponto mais profundo)        x≈50 y≈42
export const DORSO_NASAL = 6; // dorso do nariz                          x≈50 y≈43
export const PRONASALE = 1; // ponta do nariz                            x≈50 y≈52
export const SUBNASALE = 2; // base do nariz (sob a columela)            x≈50 y≈53
export const PHILTRUM = 164; // filtro (entre nariz e lábio sup.)        x≈50 y≈55
export const LABIO_SUP_CENTRO = 0; // arco do cupido / centro            x≈50 y≈57
export const LABIO_SUP_INTERNO = 13;
export const LABIO_INF_INTERNO = 14;
export const LABIO_INF_CENTRO = 17; //                                   x≈50 y≈61
export const SULCO_MENTOLABIAL = 18; //                                  x≈51 y≈62
export const POGONIO = 199; // pogônio (projeção do queixo)              x≈51 y≈66
export const MENTON = 152; // mento / base do queixo (gnátio)            x≈51 y≈68

// ---- Olhos (cantos) ----
export const OLHO_DIR_CANTO_EXT = 33; // exocanto direito                x≈36 y≈43
export const OLHO_DIR_CANTO_INT = 133; // endocanto direito              x≈45 y≈43
export const OLHO_ESQ_CANTO_INT = 362; // endocanto esquerdo             x≈55 y≈43
export const OLHO_ESQ_CANTO_EXT = 263; // exocanto esquerdo              x≈64 y≈42
export const IRIS_DIR_CENTRO = 468;
export const IRIS_ESQ_CENTRO = 473;

// ---- Boca ----
export const BOCA_CANTO_DIR = 61; //                                     x≈43 y≈59
export const BOCA_CANTO_ESQ = 291; //                                    x≈58 y≈59

// ---- Nariz (asas / base alar) ----
// Base alar para a LARGURA do nariz (canon "alar ≈ intercantal"). Validado na fixture:
// 98/327 (base da ala, y≈53) → ratioAlar ~0,93 (normal). NÃO usar 129/358 (parede lateral
// mais alta, y≈51,5) que super-mede a largura (~1,16) e gera falso "nariz largo".
export const ALAR_DIR = 98; // base da asa direita
export const ALAR_ESQ = 327; // base da asa esquerda
export const NARINA_DIR = 64;
export const NARINA_ESQ = 294;

// ---- Contorno facial (largura) ----
export const FACE_DIR = 234; // têmpora/zigomático direito (borda)       x≈29 y≈47
export const FACE_ESQ = 454; // têmpora/zigomático esquerdo (borda)      x≈72 y≈46
export const ZIGOMATICO_DIR = 116;
export const ZIGOMATICO_ESQ = 345;
export const MANDIBULA_ANGULO_DIR = 172;
export const MANDIBULA_ANGULO_ESQ = 397;

/** Distância intercantal INTERNA (endocanto↔endocanto) = referência de escala mais estável.
 *  ATENÇÃO: usar os cantos INTERNOS (133,362) ≈ 31,5 mm. Os externos (33,263) ≈ 90 mm. */
export const INTERCANTAL_INTERNO: readonly [number, number] = [
  OLHO_DIR_CANTO_INT,
  OLHO_ESQ_CANTO_INT,
];

/** Largura de cada olho (en↔ex) para o cálculo dos quintos. */
export const OLHO_DIR_LARGURA: readonly [number, number] = [OLHO_DIR_CANTO_EXT, OLHO_DIR_CANTO_INT];
export const OLHO_ESQ_LARGURA: readonly [number, number] = [OLHO_ESQ_CANTO_INT, OLHO_ESQ_CANTO_EXT];
