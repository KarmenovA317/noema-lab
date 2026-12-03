import { create } from 'zustand'

export type MaterialId = 'oak' | 'walnut' | 'alu' | 'steel' | 'acrylic'
export type TierId = 'base' | 'pro' | 'signature'
export type OptionId = 'led' | 'doors' | 'legs' | 'back' | 'softclose'

export interface Config {
  width: number
  height: number
  depth: number
  sections: number
  shelves: number
  material: MaterialId
  tier: TierId
  options: Record<OptionId, boolean>
}

export const LIMITS = {
  width: [800, 3200, 50],
  height: [600, 2400, 50],
  depth: [300, 650, 10],
  sections: [1, 6, 1],
  shelves: [1, 6, 1],
} as const

export interface MaterialSpec {
  color: string
  color2: string
  rough: number
  metal: number
  /** panel thickness, mm */
  t: number
  /** effective panel density, kg/m³ */
  density: number
  /** USD per m² of panel */
  price: number
  strength: number
  lead: number
  /** kg CO₂e per kg of material */
  co2: number
  grain: boolean
  transparent?: boolean
}

export const MATERIALS: Record<MaterialId, MaterialSpec> = {
  oak: { color: '#c79c6c', color2: '#9c7146', rough: 0.62, metal: 0, t: 18, density: 680, price: 92, strength: 1.0, lead: 12, co2: 0.45, grain: true },
  walnut: { color: '#6e4730', color2: '#43281a', rough: 0.55, metal: 0, t: 18, density: 720, price: 148, strength: 1.08, lead: 16, co2: 0.5, grain: true },
  alu: { color: '#cfd3d8', color2: '#9aa1aa', rough: 0.3, metal: 0.92, t: 12, density: 520, price: 210, strength: 1.45, lead: 18, co2: 8.2, grain: false },
  steel: { color: '#2c2e33', color2: '#1a1b1f', rough: 0.48, metal: 0.65, t: 16, density: 900, price: 165, strength: 1.8, lead: 14, co2: 1.9, grain: false },
  acrylic: { color: '#e7eef3', color2: '#c9d5dc', rough: 0.3, metal: 0, t: 12, density: 1190, price: 128, strength: 0.62, lead: 9, co2: 3.2, grain: false, transparent: true },
}

export const TIERS: Record<TierId, { mult: number; assembly: number; finishM2: number; lead: number }> = {
  base: { mult: 1, assembly: 60, finishM2: 0, lead: 0 },
  pro: { mult: 1.32, assembly: 180, finishM2: 18, lead: 4 },
  signature: { mult: 1.78, assembly: 520, finishM2: 46, lead: 10 },
}

export const DEFAULT_CONFIG: Config = {
  width: 1800,
  height: 2000,
  depth: 400,
  sections: 3,
  shelves: 3,
  material: 'oak',
  tier: 'pro',
  options: { led: true, doors: false, legs: true, back: true, softclose: false },
}

interface ConfigState {
  cfg: Config
  explode: boolean
  wire: boolean
  resetToken: number
  set: <K extends keyof Config>(k: K, v: Config[K]) => void
  toggleOption: (o: OptionId) => void
  setExplode: (v: boolean) => void
  setWire: (v: boolean) => void
  resetView: () => void
}

export const useConfig = create<ConfigState>((set) => ({
  cfg: DEFAULT_CONFIG,
  explode: false,
  wire: false,
  resetToken: 0,
  set: (k, v) => set((s) => ({ cfg: { ...s.cfg, [k]: v } })),
  toggleOption: (o) => set((s) => ({ cfg: { ...s.cfg, options: { ...s.cfg.options, [o]: !s.cfg.options[o] } } })),
  setExplode: (explode) => set({ explode }),
  setWire: (wire) => set({ wire }),
  resetView: () => set((s) => ({ resetToken: s.resetToken + 1, explode: false })),
}))

/* ------------------------------------------------------------- geometry */

export type PartKind = 'body' | 'shelf' | 'back' | 'door' | 'leg' | 'led'
export interface Part {
  kind: PartKind
  /** centre, mm (y up from floor, z toward viewer) */
  x: number
  y: number
  z: number
  /** size, mm */
  w: number
  h: number
  d: number
}

export interface Dims {
  width: number
  height: number
  depth: number
  sections: number
  shelves: number
  t: number
  options: Config['options']
}

export const LEG_H = 140

/** Parametric layout shared by the 3D model, the drawing and the calculator. */
export function layout(dm: Dims, explode = 0): Part[] {
  const { width: W, height: H, depth: D, sections: n, shelves: k, t, options } = dm
  const legH = options.legs ? LEG_H : 0
  const cH = H - legH
  const y0 = legH
  const parts: Part[] = []
  const e = explode
  const innerW = W - 2 * t
  const secW = (innerW - (n - 1) * t) / n
  const innerH = cH - 2 * t
  const shelfD = D - (options.back ? 8 : 0) - 10

  parts.push({ kind: 'body', x: -(W / 2 - t / 2) - e * 260, y: y0 + cH / 2, z: 0, w: t, h: cH, d: D })
  parts.push({ kind: 'body', x: W / 2 - t / 2 + e * 260, y: y0 + cH / 2, z: 0, w: t, h: cH, d: D })
  parts.push({ kind: 'body', x: 0, y: y0 + cH - t / 2 + e * 260, z: 0, w: innerW, h: t, d: D })
  parts.push({ kind: 'body', x: 0, y: y0 + t / 2 - e * 60, z: 0, w: innerW, h: t, d: D })
  for (let i = 1; i < n; i++) {
    const x = -W / 2 + t + i * secW + (i - 1) * t + t / 2
    parts.push({ kind: 'body', x, y: y0 + cH / 2, z: -e * 120, w: t, h: innerH, d: D })
  }
  for (let s = 0; s < n; s++) {
    const sx = -W / 2 + t + s * (secW + t) + secW / 2
    for (let j = 1; j <= k; j++) {
      const y = y0 + t + (j * innerH) / (k + 1)
      parts.push({ kind: 'shelf', x: sx, y, z: (options.back ? 4 : 0) + e * (160 + j * 35), w: secW - 2, h: t, d: shelfD })
      if (options.led) parts.push({ kind: 'led', x: sx, y: y - t / 2 - 3, z: D / 2 - 34 + e * (160 + j * 35), w: secW - 30, h: 4, d: 8 })
    }
    if (options.led) parts.push({ kind: 'led', x: sx, y: y0 + cH - t - 3 + e * 260, z: D / 2 - 34, w: secW - 30, h: 4, d: 8 })
    if (options.doors) parts.push({ kind: 'door', x: sx, y: y0 + cH / 2, z: D / 2 + 5 + e * 420, w: secW + t - 4, h: cH - 4, d: 6 })
  }
  if (options.back) parts.push({ kind: 'back', x: 0, y: y0 + cH / 2, z: -D / 2 - 3 - e * 320, w: W, h: cH, d: 6 })
  if (options.legs) {
    const xs: number[] = []
    for (let i = 0; i <= n; i++) xs.push(-W / 2 + 40 + (i * (W - 80)) / n)
    xs.forEach((x) => {
      parts.push({ kind: 'leg', x, y: legH / 2 - e * 120, z: D / 2 - 40, w: 28, h: legH, d: 28 })
      parts.push({ kind: 'leg', x, y: legH / 2 - e * 120, z: -D / 2 + 40, w: 28, h: legH, d: 28 })
    })
  }
  return parts
}

/* ---------------------------------------------------------- calculation */

export interface Results {
  price: number
  breakdown: { panels: number; hardware: number; options: number; finish: number }
  weight: number
  loadPerShelf: number
  loadTotal: number
  leadDays: number
  area: number
  sheets: number
  yieldPct: number
  volumeL: number
  co2: number
  parts: number
  secW: number
}

const SHEET_M2 = 2.8 * 2.07

export function calculate(c: Config): Results {
  const m = MATERIALS[c.material]
  const tier = TIERS[c.tier]
  const t = m.t
  const parts = layout({ ...c, t })
  const panelArea = (p: Part) => {
    const dims = [p.w, p.h, p.d].sort((a, b) => b - a)
    return (dims[0] * dims[1]) / 1e6
  }
  const bodyArea = parts.filter((p) => p.kind === 'body' || p.kind === 'shelf').reduce((a, p) => a + panelArea(p), 0)
  const backArea = parts.filter((p) => p.kind === 'back').reduce((a, p) => a + panelArea(p), 0)
  const doorArea = parts.filter((p) => p.kind === 'door').reduce((a, p) => a + panelArea(p), 0)
  const legs = parts.filter((p) => p.kind === 'leg').length
  const ledM = parts.filter((p) => p.kind === 'led').reduce((a, p) => a + p.w / 1000, 0)
  const shelfCount = c.sections * c.shelves
  const doors = c.options.doors ? c.sections : 0

  const weight = bodyArea * (t / 1000) * m.density + backArea * 0.006 * 800 + doorArea * 0.006 * 2500 + legs * 0.85 + ledM * 0.09
  const panels = bodyArea * m.price * tier.mult
  const hardware = shelfCount * 4 * 0.6 + parts.length * 1.6 + doors * 2 * (c.options.softclose ? 14 : 6)
  const options =
    (c.options.led ? ledM * 38 + 45 : 0) +
    (c.options.legs ? legs * 22 : 0) +
    (c.options.back ? backArea * 24 : 0) +
    (c.options.doors ? doorArea * 85 : 0) +
    (c.options.softclose && doors ? 30 : 0)
  const finish = tier.assembly + bodyArea * tier.finishM2

  const innerW = c.width - 2 * t
  const secW = (innerW - (c.sections - 1) * t) / c.sections
  const loadPerShelf = Math.max(4, Math.min(150, m.strength * 40 * Math.pow(600 / secW, 1.6) * Math.pow(t / 18, 1.5)))
  const legH = c.options.legs ? LEG_H : 0
  const innerH = c.height - legH - 2 * t
  const sheets = Math.max(1, Math.ceil(bodyArea / (SHEET_M2 * 0.82)))

  return {
    price: panels + hardware + options + finish,
    breakdown: { panels, hardware, options, finish },
    weight,
    loadPerShelf,
    loadTotal: loadPerShelf * shelfCount,
    leadDays: m.lead + tier.lead + (c.options.led ? 3 : 0) + (c.options.doors ? 4 : 0) + Math.ceil(c.sections * 0.8),
    area: bodyArea + backArea + doorArea,
    sheets,
    yieldPct: (bodyArea / (sheets * SHEET_M2)) * 100,
    volumeL: (c.sections * secW * innerH * (c.depth - 10)) / 1e6,
    co2: weight * m.co2,
    parts: parts.length,
    secW,
  }
}
