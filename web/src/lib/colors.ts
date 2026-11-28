import type { AscherColor } from './types'

/** Paleta de respaldo si no se cargó el diccionario oficial (gold.ascher_color). */
const FALLBACK: Record<string, string> = {
  W: '#f4f4f4', AB: '#a86540', MB: '#673923', KB: '#37170c', B: '#7d512d',
  YB: '#bb8b54', BL: '#919192', GG: '#575e4e', RB: '#712f26', LK: '#131313',
}

export type ColorMap = Map<string, { hex: string; description: string }>

export function buildColorMap(colors: AscherColor[]): ColorMap {
  const m: ColorMap = new Map()
  for (const [code, hex] of Object.entries(FALLBACK)) m.set(code, { hex, description: code })
  for (const c of colors) m.set(c.code.trim(), { hex: c.hex, description: c.description })
  return m
}

/**
 * Un patrón Ascher puede combinar colores: 'W:KB' (torzal / barber pole),
 * 'AB-W' (moteado) o 'AB/W' (cambio a lo largo de la cuerda). Devolvemos la
 * lista de colores para dibujar franjas alternas.
 */
export function patternColors(pattern: string | null, map: ColorMap): string[] {
  if (!pattern) return ['#3a3a3a']
  const parts = pattern.split(/[:\-/]/).map((p) => p.trim()).filter(Boolean)
  return parts.map((p) => map.get(p)?.hex ?? '#8a7f72')
}

export const ROLE_COLORS = {
  A1: '#f5b041',
  B1: '#eb984e',
  A2: '#5dade2',
  B2: '#48c9b0',
  C: '#f4d03f',
} as const
