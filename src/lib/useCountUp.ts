// Conta de 0 (ou do valor anterior) até o alvo com easing — dá a sensação de "medindo"
// ao vivo quando a análise carrega. Respeita prefers-reduced-motion (acessibilidade).

import { useEffect, useRef, useState } from "react";

export function useCountUp(target: number, durationMs = 900): number {
  const [val, setVal] = useState(0);
  const raf = useRef<number | undefined>(undefined);
  const from = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined" || !Number.isFinite(target)) {
      setVal(target);
      return;
    }
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduce) {
      setVal(target);
      from.current = target;
      return;
    }
    const start = performance.now();
    const f = from.current;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3); // easeOutCubic
      setVal(f + (target - f) * eased);
      if (t < 1) raf.current = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [target, durationMs]);

  return val;
}
