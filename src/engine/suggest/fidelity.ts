// Fidedignidade do "antes→depois" do editor vs realidade clínica. Heurística: quanto
// mais o deslocamento se aproxima (ou passa) do limite plausível da região, menor a
// confiança. TETO realista de 85% (nunca prometer 1:1). Multiplica pela qualidade da foto.

export type FidelityTier = "HIGH" | "MEDIUM" | "LOW" | "BLOCKED";

export interface Fidelity {
  valor: number; // 0..85
  tier: FidelityTier;
}

const TETO = 85;

export function computeFidelity(dispNorm: number, regionMaxNorm: number, qa = 1): Fidelity {
  if (regionMaxNorm <= 0) return { valor: 0, tier: "BLOCKED" };
  const ratio = dispNorm / regionMaxNorm;
  if (ratio > 1.001) return { valor: 40, tier: "BLOCKED" }; // além do limite plausível

  let v = TETO;
  if (ratio > 0.7) v -= ((ratio - 0.7) / 0.3) * 30; // cai a partir de 70% do limite
  v *= Math.min(1, Math.max(0.5, qa));
  v = Math.round(Math.min(TETO, Math.max(45, v)));

  const tier: FidelityTier = v >= 80 ? "HIGH" : v >= 65 ? "MEDIUM" : "LOW";
  return { valor: v, tier };
}
