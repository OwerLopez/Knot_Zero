/** Puerto de `knotzero.ai.guard`: ninguna cifra de la respuesta puede faltar en la evidencia. */
const THOUSANDS = String.raw`[-+]?[1-9]\d{0,2}(?:[ .,]\d{3})+`
const NUM = new RegExp(String.raw`(?<![\p{L}\p{N}_.])(?:${THOUSANDS}(?:[.,]\d+)?|[-+]?\d+(?:[.,]\d+)?)(?![\p{L}\p{N}_])`, 'gu')
const THOUSANDS_FULL = new RegExp(`^${THOUSANDS}$`)

function norm(token: string): number | null {
  let t = token.trim().split(String.fromCharCode(160)).join(" ")
  if (THOUSANDS_FULL.test(t)) t = t.replace(/[ .,]/g, '')
  t = t.replace(',', '.')
  const v = Number(t)
  return Number.isFinite(v) ? v : null
}

export function numbersIn(text: string): [string, number][] {
  const out: [string, number][] = []
  for (const m of text.matchAll(NUM)) { const v = norm(m[0]); if (v !== null) out.push([m[0], v]) }
  return out
}

const r = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d

export interface GuardReport { ok: boolean; checked: number; verified: string[]; unverified: string[] }

export function check(answer: string, evidence: string, trivial = 10): GuardReport {
  const pool = new Set(numbersIn(evidence).map(([, v]) => r(v, 6)))
  const rounded = new Set<number>()
  for (const v of pool) for (const d of [0, 1, 2, 3]) { rounded.add(r(v, d)); rounded.add(r(v * 100, d)) }
  const rep: GuardReport = { ok: true, checked: 0, verified: [], unverified: [] }
  for (const [raw, v] of numbersIn(answer)) {
    rep.checked++
    if ((Math.abs(v) <= trivial && Number.isInteger(v)) || pool.has(r(v, 6)) || rounded.has(v)) rep.verified.push(raw)
    else rep.unverified.push(raw)
  }
  rep.ok = rep.unverified.length === 0
  return rep
}

const ROLE = /(?<![A-Za-z0-9])([AB][12₁₂]|C[12₁₂])(?![0-9])\s*(?:=|:|es|suma|vale)?\s*\(?\s*(\d[\d\s.,]*)/g

export function checkRoles(answer: string, facts: Record<string, number | null>): string[] {
  const wrong: string[] = []
  for (const m of answer.matchAll(ROLE)) {
    const role = m[1].replace('₁', '1').replace('₂', '2')
    const v = norm(m[2].trim().replace(/[.,]+$/, ''))
    const expected = facts[role]
    if (v === null || expected === null || expected === undefined) continue
    if (Math.abs(v - expected) > 1e-6 * Math.max(1, Math.abs(expected))) wrong.push(`${role}=${m[2].trim()} (motor: ${expected})`)
  }
  return wrong
}
