/**
 * Reglas de la corrida publicada en palabras: todo umbral sale de `results.meta.config`
 * (lo que usó el pipeline), nunca de un número escrito en la interfaz.
 */
import type { Results } from './types'

export interface RunRules {
  compatible: number; strong: number; q: number; pGroups: number; specificity: number
  diagnosticAlpha: number
  decoys: number; nPerm: number; nPermGroups: number; horizon: number; minCompleteness: number; seed: number
}

const num = (x: unknown, name: string): number => {
  if (typeof x !== 'number' || !Number.isFinite(x)) throw new Error(`La corrida publicada no trae ${name}.`)
  return x
}

export function runRules(results: Results): RunRules {
  const c = results.meta.config as Record<string, unknown> & { params?: Record<string, unknown> }
  return {
    compatible: num(c.compatible_score, 'compatible_score'), strong: num(c.strong_score, 'strong_score'),
    q: num(c.q_threshold, 'q_threshold'), pGroups: num(c.p_groups_threshold, 'p_groups_threshold'),
    specificity: num(c.specificity_threshold, 'specificity_threshold'), decoys: num(c.n_decoys, 'n_decoys'),
    diagnosticAlpha: num(results.controls.power_analysis.alpha, 'controls.power_analysis.alpha'),
    nPerm: num(c.n_perm, 'n_perm'), nPermGroups: num(c.n_perm_groups, 'n_perm_groups'),
    horizon: num(c.params?.c_horizon, 'c_horizon'), minCompleteness: num(c.params?.min_completeness, 'min_completeness'),
    seed: num(c.seed, 'seed'),
  }
}

export const dec = (x: number) => x.toLocaleString('es-PE', { maximumFractionDigits: 3 })
export const pct = (x: number) => `${Math.round(x * 100)} %`

/** «compatible = puntaje ≥ 0,6, q ≤ 0,1 y p de grupos ≤ 0,05; fuerte = …», con los valores de la corrida. */
export function ruleText(r: RunRules) {
  return {
    compatible: `puntaje ≥ ${dec(r.compatible)}, q de la mezcla de cuerdas ≤ ${dec(r.q)} y p de la mezcla de grupos ≤ ${dec(r.pGroups)}`,
    strong: `además puntaje ≥ ${dec(r.strong)} y supera al menos al ${pct(r.specificity)} de ${r.decoys} estructuras señuelo`,
  }
}
