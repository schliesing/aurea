// Detector facial em RUNTIME (este é o salto sobre o bake offline do projeto de marketing).
// FaceLandmarker do @mediapipe/tasks-vision rodando 100% no browser (privacidade/LGPD:
// o rosto nunca sai do dispositivo; só o modelo .task vem do CDN). Singleton + lazy load
// do WASM (~9MB) + delegate GPU com fallback automático para CPU.

import {
  FaceLandmarker,
  FilesetResolver,
  type FaceLandmarkerResult,
} from "@mediapipe/tasks-vision";
import type { Blendshape, DetectResult, Landmarks } from "../../types";
import { estimatePose } from "./pose";

const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.18/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

export const MODEL_VERSION = "mediapipe-tasks-vision-0.10.18-float16-v1";

type Delegate = "GPU" | "CPU";

let instance: FaceLandmarker | null = null;
let loadingPromise: Promise<FaceLandmarker> | null = null;
let activeDelegate: Delegate = "GPU";

async function createWith(delegate: Delegate): Promise<FaceLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(WASM_URL);
  return FaceLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    outputFaceBlendshapes: true,
    outputFacialTransformationMatrixes: true,
    runningMode: "IMAGE",
    numFaces: 1,
  });
}

/** Carrega (uma vez) o FaceLandmarker. Tenta GPU; cai para CPU se o WebGL falhar. */
export async function getLandmarker(): Promise<FaceLandmarker> {
  if (instance) return instance;
  if (loadingPromise) return loadingPromise;
  loadingPromise = (async () => {
    try {
      instance = await createWith("GPU");
      activeDelegate = "GPU";
    } catch {
      instance = await createWith("CPU");
      activeDelegate = "CPU";
    }
    return instance;
  })();
  return loadingPromise;
}

export function getActiveDelegate(): Delegate {
  return activeDelegate;
}

/** Permite pré-carregar o modelo durante a tela de consentimento/upload. */
export function preloadLandmarker(): void {
  void getLandmarker();
}

function mapBlendshapes(result: FaceLandmarkerResult): Blendshape[] {
  const cats = result.faceBlendshapes?.[0]?.categories ?? [];
  return cats.map((c) => ({ name: c.categoryName, score: c.score }));
}

/**
 * Detecta UMA face numa imagem já carregada.
 * Retorna `null` quando nenhum rosto é encontrado (ex.: perfil real, onde o MediaPipe
 * falha) — o chamador deve então oferecer o ajuste manual de pontos.
 */
export async function detectImage(
  image: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
): Promise<DetectResult | null> {
  const lm = await getLandmarker();
  const result = lm.detect(image);
  if (!result.faceLandmarks || result.faceLandmarks.length === 0) return null;

  const raw = result.faceLandmarks[0];
  const landmarks: Landmarks = raw.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  const matrix = result.facialTransformationMatrixes?.[0]?.data
    ? Array.from(result.facialTransformationMatrixes[0].data)
    : [];

  const imageWidth =
    "naturalWidth" in image
      ? image.naturalWidth
      : (image as HTMLCanvasElement | ImageBitmap).width;
  const imageHeight =
    "naturalHeight" in image
      ? image.naturalHeight
      : (image as HTMLCanvasElement | ImageBitmap).height;

  return {
    landmarks,
    blendshapes: mapBlendshapes(result),
    matrix,
    pose: estimatePose(landmarks, matrix),
    imageWidth,
    imageHeight,
  };
}
