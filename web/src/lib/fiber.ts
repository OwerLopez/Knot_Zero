import * as THREE from 'three'

/**
 * Texturas procedurales de fibra torcida (plied yarn) para cuerdas de algodón/camélido.
 * - Franjas diagonales = las hebras del torzal (giro S/Z).
 * - Un patrón de dos colores (p. ej. W:KB) produce el "barber pole" que se ve en los quipus reales.
 * - Ruido de fibras finas + mapa de relieve para que la luz revele el volumen del hilo.
 */
const cache = new Map<string, { map: THREE.CanvasTexture; bump: THREE.CanvasTexture }>()

function seeded(seed: number) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

function shade(hex: string, f: number): string {
  const c = new THREE.Color(hex)
  c.multiplyScalar(f)
  return `#${c.getHexString()}`
}

export function fiberTexture(colors: string[], twist: 'S' | 'Z' = 'S') {
  const key = `${colors.join('|')}:${twist}`
  const hit = cache.get(key)
  if (hit) return hit
  const W = 64
  const H = 256
  const rnd = seeded(key.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7))
  const make = (bump: boolean) => {
    const cv = document.createElement('canvas')
    cv.width = W
    cv.height = H
    const g = cv.getContext('2d')!
    g.fillStyle = bump ? '#808080' : colors[0]
    g.fillRect(0, 0, W, H)
    const plies = 3
    const band = H / 8
    const dir = twist === 'S' ? 1 : -1
    g.save()
    g.translate(W / 2, H / 2)
    g.transform(1, 0, dir * 1.4, 1, 0, 0) // cizalla: hebras diagonales
    for (let y = -H; y < H; y += band / plies) {
      const i = Math.round((y + H) / (band / plies))
      const col = colors.length > 1 ? colors[Math.floor(i / plies) % colors.length] : colors[0]
      const k = i % plies
      if (bump) {
        const grad = g.createLinearGradient(0, y, 0, y + band / plies)
        grad.addColorStop(0, '#303030')
        grad.addColorStop(0.5, '#e0e0e0')
        grad.addColorStop(1, '#303030')
        g.fillStyle = grad
      } else {
        const grad = g.createLinearGradient(0, y, 0, y + band / plies)
        grad.addColorStop(0, shade(col, 0.62))
        grad.addColorStop(0.45, shade(col, 1.08 - k * 0.04))
        grad.addColorStop(1, shade(col, 0.6))
        g.fillStyle = grad
      }
      g.fillRect(-W * 2, y, W * 4, band / plies + 0.5)
    }
    g.restore()
    // fibras sueltas
    for (let n = 0; n < 420; n++) {
      const x = rnd() * W
      const y = rnd() * H
      const len = 3 + rnd() * 9
      g.strokeStyle = bump ? `rgba(255,255,255,${0.15 + rnd() * 0.2})` : `rgba(255,255,255,${0.04 + rnd() * 0.07})`
      g.lineWidth = 0.6
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(x + (twist === 'S' ? len * 0.7 : -len * 0.7), y + len)
      g.stroke()
    }
    const tex = new THREE.CanvasTexture(cv)
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.anisotropy = 8
    if (!bump) tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }
  const out = { map: make(false), bump: make(true) }
  cache.set(key, out)
  return out
}

/** Tela de fieltro oscuro (fondo de museo, como la foto de la réplica). */
export function feltTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 512
  const g = cv.getContext('2d')!
  g.fillStyle = '#2a2a2c'
  g.fillRect(0, 0, 512, 512)
  const rnd = seeded(42)
  for (let i = 0; i < 26000; i++) {
    const v = 30 + rnd() * 40
    g.fillStyle = `rgba(${v},${v},${v + 3},${0.35 + rnd() * 0.3})`
    g.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 1.6, 1 + rnd() * 1.6)
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(6, 3)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
