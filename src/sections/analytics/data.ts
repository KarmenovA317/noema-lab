import { mulberry32 } from '../../lib/utils'

export type MetricId = 'revenue' | 'leads' | 'conversion' | 'response'
export type PeriodId = '7d' | '30d' | '90d' | '12m'

export const PERIOD_POINTS: Record<PeriodId, number> = { '7d': 7, '30d': 30, '90d': 45, '12m': 12 }
/** days per point */
const STEP: Record<PeriodId, number> = { '7d': 1, '30d': 1, '90d': 2, '12m': 30 }

interface MetricSpec {
  before: number
  after: number
  noise: number
  aggregate: 'sum' | 'avg'
  lowerIsBetter?: boolean
  scaleWithStep: boolean
}

export const METRICS: Record<MetricId, MetricSpec> = {
  revenue: { before: 4200, after: 6100, noise: 0.16, aggregate: 'sum', scaleWithStep: true },
  leads: { before: 34, after: 61, noise: 0.22, aggregate: 'sum', scaleWithStep: true },
  conversion: { before: 2.4, after: 3.9, noise: 0.1, aggregate: 'avg', scaleWithStep: false },
  response: { before: 46, after: 2.1, noise: 0.18, aggregate: 'avg', lowerIsBetter: true, scaleWithStep: false },
}

const hashStr = (s: string) => Array.from(s).reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)

export function series(metric: MetricId, period: PeriodId, phase: 'before' | 'after') {
  const spec = METRICS[metric]
  const n = PERIOD_POINTS[period]
  const rng = mulberry32(hashStr(`${metric}-${period}-${phase}`))
  const mult = spec.scaleWithStep ? STEP[period] : 1
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const p = i / Math.max(1, n - 1)
    const weekly = period === '12m' ? 1 + 0.08 * Math.sin(p * Math.PI * 2 - 1) : 1 + 0.12 * Math.sin((i / 7) * Math.PI * 2 + 0.6)
    let level: number
    if (phase === 'before') level = spec.before * (1 + 0.04 * p)
    else {
      // rollout ramp over the first 35% of the period, then compounding improvement
      const ramp = Math.min(1, p / 0.35)
      const eased = ramp * ramp * (3 - 2 * ramp)
      const target = spec.after * (spec.lowerIsBetter ? 1 - 0.1 * p : 1 + 0.12 * p)
      level = spec.before + (target - spec.before) * eased
    }
    const noise = 1 + (rng() - 0.5) * 2 * spec.noise
    out.push(Math.max(0, level * weekly * noise * mult))
  }
  return out
}

export function aggregate(metric: MetricId, values: number[]) {
  const s = values.reduce((a, b) => a + b, 0)
  return METRICS[metric].aggregate === 'sum' ? s : s / Math.max(1, values.length)
}

export function labelsFor(period: PeriodId, lang: 'ru' | 'en') {
  const n = PERIOD_POINTS[period]
  const end = new Date(2026, 10, 30)
  const loc = lang === 'ru' ? 'ru-RU' : 'en-US'
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(end)
    if (period === '12m') {
      d.setMonth(end.getMonth() - (n - 1 - i))
      return d.toLocaleDateString(loc, { month: 'short' })
    }
    d.setDate(end.getDate() - (n - 1 - i) * STEP[period])
    return d.toLocaleDateString(loc, { day: 'numeric', month: 'short' })
  })
}

export const CHANNELS = ['Telegram', 'WhatsApp', 'Web', 'Email', 'Ads'] as const

export function channelSplit(period: PeriodId, after: boolean) {
  const rng = mulberry32(hashStr(`ch-${period}-${after}`))
  const base = after ? [0.34, 0.27, 0.2, 0.1, 0.09] : [0.12, 0.14, 0.38, 0.16, 0.2]
  const raw = base.map((b) => b * (0.85 + rng() * 0.3))
  const s = raw.reduce((a, b) => a + b, 0)
  return raw.map((v) => v / s)
}

export function funnel(period: PeriodId, after: boolean) {
  const days = PERIOD_POINTS[period] * STEP[period]
  const visits = Math.round(1850 * days * (after ? 1.12 : 1))
  const leads = Math.round(visits * (after ? 0.061 : 0.037))
  const qual = Math.round(leads * (after ? 0.58 : 0.41))
  const deals = Math.round(qual * (after ? 0.27 : 0.19))
  return [visits, leads, qual, deals]
}

/** 7×24 activity grid with business-hours and weekday structure */
export function heatmap(period: PeriodId) {
  const rng = mulberry32(hashStr(`hm-${period}`))
  return Array.from({ length: 7 }, (_, d) =>
    Array.from({ length: 24 }, (_, h) => {
      const work = d < 5 ? 1 : 0.45
      const day = Math.exp(-Math.pow((h - 13) / 4.2, 2)) + 0.55 * Math.exp(-Math.pow((h - 20) / 2.2, 2))
      return Math.round((80 + 1500 * day * work) * (0.8 + rng() * 0.4))
    }),
  )
}
