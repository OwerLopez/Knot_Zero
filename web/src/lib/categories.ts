/**
 * Categorías dentro de cada macrocategoría (bloque).
 *
 * Alejo Rojas (canal oficial, nov. 2026): «el grupo manda sobre el color» y los grupos pueden
 * definirse «por los espacios vacíos o por los grupos cromáticos». En la ficha QU1001 las seis
 * categorías locales del modelo coinciden exactamente con las series de color consecutivo dentro
 * de cada grupo registrado: A₂ = 360 | 440 y B₂ = 240 | 180 | 40 | 120.
 * Aquí una categoría es una serie máxima de colgantes contiguos con el mismo patrón de color
 * Ascher DENTRO de un grupo registrado. Es un diagnóstico: no entra en el puntaje.
 */
import type { CordRow, Hit } from './types'

export type Block = 'A1' | 'B1' | 'A2' | 'B2'
export const BLOCKS: Block[] = ['A1', 'B1', 'A2', 'B2']

export interface Category { start: number; end: number; color: string | null; sum: number; incomplete: boolean; size: number }
export interface BlockCategories { block: Block; categories: Category[]; sum: number; incomplete: boolean }

export function categoriesOf(cords: CordRow[], hit: Hit): BlockCategories[] {
  return BLOCKS.map((block, i) => {
    const [a, b] = hit.group_positions[i]
    const cats: Category[] = []
    for (let p = a; p <= b && p < cords.length; p++) {
      const c = cords[p]
      const last = cats[cats.length - 1]
      if (last && last.color === c.color) {
        last.end = p; last.size++
        if (c.known) last.sum += c.value ?? 0; else last.incomplete = true
      } else {
        cats.push({ start: p, end: p, color: c.color, sum: c.known ? c.value ?? 0 : 0, incomplete: !c.known, size: 1 })
      }
    }
    return { block, categories: cats, sum: cats.reduce((s, c) => s + c.sum, 0), incomplete: cats.some((c) => c.incomplete) }
  })
}

/** Cuántas macrocategorías tienen el mismo número de categorías que Huánuco. */
export function categoryAgreement(ref: BlockCategories[], cand: BlockCategories[]) {
  const same = ref.filter((r, i) => r.categories.length === cand[i]?.categories.length).length
  return { same, total: ref.length, ref: ref.map((r) => r.categories.length), cand: cand.map((c) => c.categories.length) }
}
