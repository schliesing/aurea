// Rótulos clínicos (HTML, crisp) posicionados pelo MESMO projetor do canvas:
// pontos anatômicos à direita (Tricótion/Glabela/Subnasal/Mentoniano), marcadores 1/5
// na base e rótulos dos terços à esquerda. pointer-events:none (não atrapalha o arraste).

import type { Landmarks } from "../types";
import {
  TRICHION,
  GLABELA,
  NASION,
  SUBNASALE,
  MENTON,
  FACE_DIR,
  FACE_ESQ,
  OLHO_DIR_CANTO_EXT,
  OLHO_DIR_CANTO_INT,
  OLHO_ESQ_CANTO_INT,
  OLHO_ESQ_CANTO_EXT,
} from "../data/face-landmarks";
import { makeProjector, type CropRect } from "../lib/viewport-fit";
import { useUi } from "../store/ui";

interface MeasureLabelsProps {
  imageW: number;
  imageH: number;
  landmarks: Landmarks;
  stageW: number;
  stageH: number;
  crop?: CropRect;
}

const ANATOMIA: Array<{ idx: number; label: string }> = [
  { idx: TRICHION, label: "Tricótion" },
  { idx: GLABELA, label: "Glabela" },
  { idx: NASION, label: "Násio" },
  { idx: SUBNASALE, label: "Subnasal" },
  { idx: MENTON, label: "Mentoniano" },
];

export function MeasureLabels({ imageW, imageH, landmarks, stageW, stageH, crop }: MeasureLabelsProps) {
  const { zoom, panX, panY, showLabels, showThirds, showFifths } = useUi();
  if (!showLabels || stageW === 0) return null;

  const { project } = makeProjector({ stageW, stageH, imgW: imageW, imgH: imageH, zoom, panX, panY, crop });
  const right = project(landmarks[FACE_ESQ].x, landmarks[FACE_ESQ].y).x;
  const left = project(landmarks[FACE_DIR].x, landmarks[FACE_DIR].y).x;
  const bottom = project(landmarks[MENTON].x, landmarks[MENTON].y).y;

  const fifthIdx = [FACE_DIR, OLHO_DIR_CANTO_EXT, OLHO_DIR_CANTO_INT, OLHO_ESQ_CANTO_INT, OLHO_ESQ_CANTO_EXT, FACE_ESQ];
  const fifthX = fifthIdx.map((i) => project(landmarks[i].x, landmarks[i].y).x);

  const tercoBounds = [TRICHION, GLABELA, SUBNASALE, MENTON].map(
    (i) => project(landmarks[i].x, landmarks[i].y).y,
  );
  const tercoLabels = ["Terço superior", "Terço médio", "Terço inferior"];

  return (
    <div className="labels-layer">
      {ANATOMIA.map(({ idx, label }) => {
        const p = project(landmarks[idx].x, landmarks[idx].y);
        return (
          <div key={label} className="lab lab-anat" style={{ left: right + 10, top: p.y }}>
            <span className="lab-dash" style={{ width: Math.max(8, right + 10 - p.x) }} />
            {label}
          </div>
        );
      })}

      {showFifths &&
        fifthX.slice(0, 5).map((x, i) => (
          <div key={`fifth-${i}`} className="lab lab-fifth" style={{ left: (x + fifthX[i + 1]) / 2, top: bottom + 14 }}>
            1/5
          </div>
        ))}

      {showThirds &&
        tercoLabels.map((t, i) => (
          <div
            key={t}
            className="lab lab-terco"
            style={{ left: left - 12, top: (tercoBounds[i] + tercoBounds[i + 1]) / 2 }}
          >
            {t}
          </div>
        ))}
    </div>
  );
}
