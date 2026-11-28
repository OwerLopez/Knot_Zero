export type Status =
  | 'compatible_fuerte'
  | 'compatible'
  | 'parecido_no_significativo'
  | 'no_compatible'
  | 'no_evaluable'

export interface Components {
  balance: number
  head_share: number
  head_equality: number
  c_ratio: number
  c_equality: number
  color_echo: number
  subsidiaries: number
}

export interface Hit {
  window: number
  groups: number[]
  group_positions: [number, number][]
  c_positions: [number, number] | null
  raw_score: number
  completeness: number
  resolution?: number
  score: number
  components: Components
  known_sums: Record<'A1' | 'B1' | 'A2' | 'B2' | 'C1' | 'C2', number | null>
  sums_are_lower_bounds: boolean
  missing_positions: number[]
}

export interface Candidate {
  rank: number
  ficha_id: string
  quipu_id: string
  okr_id: string | null
  alias: string | null
  provenance: string | null
  museum: string | null
  n_pendants: number
  n_groups: number
  ficha_completeness: number
  score: number
  raw_score: number
  window_completeness: number
  p_cords: number
  q_cords: number
  e_value: number
  p_groups: number
  q_groups: number
  stability_top5: number
  specificity?: { specificity: number; decoys: number } | null
  status: Status
  color_structure?: {
    pattern_similarity: number
    group_contrast: number[]
    reference_group_contrast: number[]
    contrast_agreement: number
    series_of_three: { start: number; length: number }[]
  }
  order_quality?: { repeats: number; gaps: number }
  knot_verification?: { verificado: number; sin_nudos_aceptados: number; sin_valor: number; discrepancia: number; cords: number }
  groups_with_spacing?: number
  hit: Hit
}

export interface CorpusNull {
  threshold: number
  real: number
  null_mean: number
  null_q95: number
  null_max: number
  p_value: number
  null_counts_hist: number[]
  n_perm: number
}

export interface NullSummary {
  model: 'cords' | 'groups'
  observed: number
  p_value: number
  n_perm: number
  null_mean: number | null
  null_q95: number | null
  null_q99: number | null
  hist: number[]
  edges: number[]
}

export interface PowerCell {
  noise: number
  missing: number
  n: number
  located: number
  recall: number
}

export interface Results {
  meta: { tool: string; version: string; generated_at: string; runtime_s: number; config: Record<string, unknown> }
  motif: Record<string, unknown> & { reference: Record<string, number> }
  corpus: {
    fichas_total: number
    inventory_entries?: number
    fichas_escaneadas?: number
    n_perm_cords?: number
    n_perm_groups?: number
    significant_groups_q10?: number
    fichas_evaluables: number
    fichas_no_evaluables: number
    pendants_total: number
    pendants_known: number
    status_counts: Partial<Record<Status, number>>
    significant_cords_q10: number
    expected_by_chance_p05: number
    observed_p05: number
  }
  controls: {
    positive_reference: { ficha_id: string; hit: Hit; null_cords: NullSummary; null_groups: NullSummary }
    power_analysis: {
      grid: PowerCell[]; false_positive_rate: number; alpha: number; n_perm: number; n_hosts: number
      calibration?: Record<string, number>; n_calibration?: number
    }
  }
  candidates: Candidate[]
  reference_groups: [number, number][]
  corpus_null?: Record<string, CorpusNull>
  zero_reading?: ZeroReading | null
  not_evaluable: { ficha_id: string; quipu_id: string; okr_id: string | null; n_pendants: number; n_groups: number; reason: string }[]
}

export interface CordRow {
  pos: number
  cord_id: string
  value: number | null
  known: boolean
  color: string | null
  group: number
  subsidiaries: number
  /** distancia registrada tras el grupo (cm), repetida en sus colgantes; null = sin dato */
  spacing: number | null
}

export interface FichaPayload {
  ficha_id: string
  quipu_id: string
  okr_id: string | null
  meta: Record<string, unknown>
  cords: CordRow[]
}

export interface AscherColor {
  code: string
  description: string
  hex: string
}

export interface ZeroReading {
  rule: string
  n_perm: number
  counts: { knotless_total: number; intact_zero: number; damaged_unknown: number; no_termination_unknown: number; by_termination: Record<string, number> }
  evaluable_official: number
  evaluable_zero: number
  top5_overlap: number
  official_top5: { ficha_id: string; quipu_id: string; official_rank: number; zero_rank: number | null; official_score: number; zero_score: number | null }[]
  top10: {
    rank: number; ficha_id: string; quipu_id: string; okr_id: string | null; provenance: string | null; score: number; completeness: number
    p_cords: number; q_cords: number; p_groups: number; status: Status; converted_cords: number
    sums: Record<'A1' | 'B1' | 'A2' | 'B2' | 'C1' | 'C2', number | null>; official_rank: number | null; official_score: number | null
  }[]
  status_counts: Partial<Record<Status, number>>
}
