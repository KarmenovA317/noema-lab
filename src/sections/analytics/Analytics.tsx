import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { motion } from 'framer-motion'
import { AudioLines, Table2 } from 'lucide-react'
import { useApp } from '../../store/app'
import { fmtMoney, fmtNumber, useLang, useT } from '../../i18n'
import { Reveal, SectionHeader } from '../../components/Kinetic'
import { useTweenedSeries } from '../../lib/hooks'
import { sfx } from '../../lib/audio'
import { cx } from '../../lib/utils'
import { CHANNELS, METRICS, PERIOD_POINTS, aggregate, channelSplit, funnel, heatmap, labelsFor, series, type MetricId, type PeriodId } from './data'

type Lang = 'ru' | 'en'

function fmtMetric(m: MetricId, v: number, lang: Lang, compact = false) {
  switch (m) {
    case 'revenue':
      return fmtMoney(v, lang, compact)
    case 'leads':
      return fmtNumber(v, lang, 0)
    case 'conversion':
      return `${fmtNumber(v, lang, 1)}%`
    case 'response':
      return `${fmtNumber(v, lang, 1)} ${lang === 'ru' ? 'мин' : 'min'}`
  }
}

/** Catmull-Rom → cubic Bézier, clamped to the plot band */
function smoothPath(pts: Array<[number, number]>, minY: number, maxY: number) {
  if (pts.length < 2) return ''
  const c = (v: number) => Math.min(maxY, Math.max(minY, v))
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[i + 2] ?? p2
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = c(p1[1] + (p2[1] - p0[1]) / 6)
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = c(p2[1] - (p3[1] - p1[1]) / 6)
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
  }
  return d
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.getBoundingClientRect().width)
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values)
  const min = Math.min(...values)
  const pts = values.map<[number, number]>((v, i) => [(i / (values.length - 1)) * 100, 28 - ((v - min) / (max - min || 1)) * 24])
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-8 w-full" aria-hidden>
      <path d={smoothPath(pts, 0, 30)} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" />
    </svg>
  )
}

export function Analytics() {
  const t = useT()
  const lang = useLang()
  const sound = useApp((s) => s.sound)
  const toggleSound = useApp((s) => s.toggleSound)
  const [metric, setMetric] = useState<MetricId>('revenue')
  const [period, setPeriod] = useState<PeriodId>('30d')
  const [compare, setCompare] = useState(true)
  const [table, setTable] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [chartRef, width] = useWidth<HTMLDivElement>()
  const playTimer = useRef<number[]>([])

  const A = t.analytics
  const afterRaw = useMemo(() => series(metric, period, 'after'), [metric, period])
  const beforeRaw = useMemo(() => series(metric, period, 'before'), [metric, period])
  const after = useTweenedSeries(afterRaw)
  const before = useTweenedSeries(beforeRaw)
  const labels = useMemo(() => labelsFor(period, lang), [period, lang])

  const kpis = useMemo(
    () =>
      (Object.keys(METRICS) as MetricId[]).map((m) => {
        const a = series(m, period, 'after')
        const b = series(m, period, 'before')
        const av = aggregate(m, a)
        const bv = aggregate(m, b)
        const d = (av - bv) / bv
        const good = METRICS[m].lowerIsBetter ? d < 0 : d > 0
        return { m, a, av, d, good }
      }),
    [period],
  )

  // ---------- main chart geometry
  const H = width < 640 ? 230 : 320
  const compact = width < 640
  const M = { l: compact ? 4 : 60, r: compare ? (compact ? 40 : 64) : 16, t: compact ? 18 : 14, b: 28 }
  const iw = Math.max(10, width - M.l - M.r)
  const ih = H - M.t - M.b
  const n = after.length
  const rawMax = Math.max(...afterRaw, ...(compare ? beforeRaw : [])) * 1.06 || 1
  // "nice" tick step: 1 / 2 / 2.5 / 5 × 10^k so axis labels land on round numbers
  const tickStep = (() => {
    const raw = rawMax / 4
    const p10 = Math.pow(10, Math.floor(Math.log10(raw)))
    const f = raw / p10
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p10
  })()
  const maxV = tickStep * 4
  const x = (i: number) => M.l + (n <= 1 ? 0 : (i / (n - 1)) * iw)
  const y = (v: number) => M.t + ih - (v / maxV) * ih
  const ptsA = after.map<[number, number]>((v, i) => [x(i), y(v)])
  const ptsB = before.map<[number, number]>((v, i) => [x(i), y(v)])
  const pathA = smoothPath(ptsA, M.t, M.t + ih)
  const pathB = smoothPath(ptsB, M.t, M.t + ih)
  const areaA = pathA ? `${pathA} L ${x(n - 1)} ${M.t + ih} L ${x(0)} ${M.t + ih} Z` : ''
  const ticks = [0, 1, 2, 3, 4].map((k) => k * tickStep)
  const xEvery = Math.ceil(n / (width < 640 ? 4 : 7))

  const onMove = (e: RPointerEvent<SVGRectElement>) => {
    const r = (e.currentTarget as SVGRectElement).getBoundingClientRect()
    const px = e.clientX - r.left
    const i = Math.round((px / r.width) * (n - 1))
    const ci = Math.max(0, Math.min(n - 1, i))
    if (ci !== hover) {
      setHover(ci)
      sfx.tick()
    }
  }

  const sonify = async () => {
    if (playing) return
    if (!sound) toggleSound()
    setPlaying(true)
    const vals = afterRaw
    const max = Math.max(...vals)
    const min = Math.min(...vals)
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]
    playTimer.current.forEach((id) => window.clearTimeout(id))
    playTimer.current = vals.map((v, i) =>
      window.setTimeout(() => {
        const k = Math.round(((v - min) / (max - min || 1)) * (scale.length - 1))
        sfx.note(196 * Math.pow(2, scale[k] / 12), 0.22, 0.06)
        setHover(i)
        if (i === vals.length - 1)
          window.setTimeout(() => {
            setPlaying(false)
            setHover(null)
          }, 300)
      }, 260 + i * Math.max(70, 1800 / vals.length)),
    )
  }
  useEffect(() => () => playTimer.current.forEach((id) => window.clearTimeout(id)), [])

  const hv = hover != null && hover < n ? hover : null
  const tipLeft = hv != null ? x(hv) : 0
  const tipFlip = tipLeft > width - 190

  // ---------- secondary charts
  const ch = channelSplit(period, true)
  const chBefore = channelSplit(period, false)
  const fn = funnel(period, true)
  const fnBefore = funnel(period, false)
  const hm = useMemo(() => heatmap(period), [period])
  const hmMax = Math.max(...hm.flat())
  const [hmHover, setHmHover] = useState<{ d: number; h: number } | null>(null)
  const [barHover, setBarHover] = useState<number | null>(null)
  const totalLeads = aggregate('leads', series('leads', period, 'after'))

  return (
    <section id="analytics" className="relative py-24 md:py-36" data-xray="AnalyticsSection">
      <div className="container-x">
        <SectionHeader index={5} tag={t.sections.analytics.tag} title={t.sections.analytics.title} lead={t.sections.analytics.lead} />

        {/* filters — one row above the charts */}
        <Reveal className="mt-12 md:mt-16">
          <div className="flex flex-wrap items-center gap-2" data-xray="Filters">
            <div className="flex rounded-full border border-line p-1" role="radiogroup" aria-label="Period">
              {(Object.keys(PERIOD_POINTS) as PeriodId[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={period === p}
                  onClick={() => {
                    setPeriod(p)
                    sfx.click()
                  }}
                  className={cx('mono relative rounded-full px-3 py-1.5 text-[11.5px]', period === p ? 'text-[var(--accent-ink)]' : 'text-mute hover:text-fg')}
                >
                  {period === p && <motion.span layoutId="period-pill" className="absolute inset-0 rounded-full bg-[var(--accent)]" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
                  <span className="relative">{A.periods[p]}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-pressed={compare}
              onClick={() => {
                setCompare(!compare)
                sfx.toggle(!compare)
              }}
              className={cx('flex items-center gap-2 rounded-full border px-3.5 py-2 text-[12.5px]', compare ? 'border-[var(--accent)] text-fg' : 'border-line text-dim')}
            >
              <span className={cx('relative h-3.5 w-6 rounded-full', compare ? 'bg-[var(--accent)]' : 'bg-white/15')}>
                <span className={cx('absolute top-0.5 h-2.5 w-2.5 rounded-full bg-[var(--bg)] transition-all', compare ? 'left-3' : 'left-0.5')} />
              </span>
              {A.compare}
            </button>
            <button type="button" onClick={sonify} className={cx('flex items-center gap-2 rounded-full border px-3.5 py-2 text-[12.5px]', playing ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-line text-dim hover:text-fg')}>
              <AudioLines size={14} /> {playing ? A.sonifying : A.sonify}
            </button>
            <button type="button" aria-pressed={table} onClick={() => setTable(!table)} className={cx('flex items-center gap-2 rounded-full border px-3.5 py-2 text-[12.5px]', table ? 'border-fg text-fg' : 'border-line text-dim hover:text-fg')}>
              <Table2 size={14} /> {t.analytics.table}
            </button>
          </div>
        </Reveal>

        {/* KPI tiles double as the metric switch */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" role="tablist" aria-label="Metrics">
          {kpis.map((k, i) => (
            <Reveal key={k.m} delay={i * 0.05}>
              <button
                type="button"
                role="tab"
                aria-selected={metric === k.m}
                onClick={() => {
                  setMetric(k.m)
                  sfx.blip(i)
                }}
                className={cx('panel relative block w-full p-4 text-left transition-colors', metric === k.m ? 'border-[var(--accent)]' : 'hover:border-line-2')}
                data-xray={`KPI · ${k.m}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[12.5px] text-dim">{A.metrics[k.m]}</span>
                  <span className={cx('mono shrink-0 text-[10.5px]', k.good ? 'text-[var(--ok)]' : 'text-[var(--danger)]')}>
                    {k.good ? '▲' : '▼'} {Math.abs(k.d * 100).toFixed(0)}%
                  </span>
                </div>
                <div className="font-display mt-2 truncate text-[clamp(20px,2.2vw,30px)] tabular-nums leading-none">{fmtMetric(k.m, k.av, lang, true)}</div>
                <div className="mt-2">
                  <Sparkline values={k.a} color={metric === k.m ? 'var(--chart-a)' : 'var(--fg-mute)'} />
                </div>
              </button>
            </Reveal>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* main chart */}
          <Reveal className="lg:col-span-8">
            <div className="panel relative p-4 sm:p-5" data-xray="SVG · LineChart">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-display text-[17px]">{A.metrics[metric]}</div>
                  <div className="mono text-[10.5px] text-mute">{A.summary}</div>
                </div>
                {compare && (
                  <div className="mono flex items-center gap-4 text-[11px] text-dim" aria-label="Legend">
                    <span className="flex items-center gap-1.5">
                      <svg width="18" height="4" aria-hidden>
                        <line x1="0" y1="2" x2="18" y2="2" stroke="var(--chart-a)" strokeWidth="2" strokeLinecap="round" />
                      </svg>
                      {A.after}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <svg width="18" height="4" aria-hidden>
                        <line x1="0" y1="2" x2="18" y2="2" stroke="var(--chart-b)" strokeWidth="2" strokeDasharray="4 3" />
                      </svg>
                      {A.before}
                    </span>
                  </div>
                )}
              </div>
              <div ref={chartRef} className="relative" style={{ height: H }}>
                <svg width={width} height={H} className="block" role="img" aria-label={`${A.metrics[metric]} — ${A.periods[period]}`}>
                  <defs>
                    <linearGradient id="area-a" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-a)" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="var(--chart-a)" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {ticks.map((v, i) => (
                    <g key={i}>
                      <line x1={M.l} x2={M.l + iw} y1={y(v)} y2={y(v)} stroke="var(--line)" strokeWidth="1" />
                      <text x={compact ? M.l + 2 : M.l - 8} y={compact ? y(v) - 5 : y(v) + 3.5} textAnchor={compact ? 'start' : 'end'} fontSize="10" fill="var(--fg-mute)" style={{ fontFamily: 'var(--font-mono)' }}>
                        {fmtMetric(metric, v, lang, true)}
                      </text>
                    </g>
                  ))}
                  {labels.map((l, i) =>
                    (i % xEvery === 0 && n - 1 - i >= xEvery * 0.9) || i === n - 1 ? (
                      <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'} fontSize="10" fill="var(--fg-mute)" style={{ fontFamily: 'var(--font-mono)' }}>
                        {l}
                      </text>
                    ) : null,
                  )}
                  <path d={areaA} fill="url(#area-a)" />
                  {compare && <path d={pathB} fill="none" stroke="var(--chart-b)" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" />}
                  <path d={pathA} fill="none" stroke="var(--chart-a)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  {compare && n > 1 && (
                    <>
                      <text x={x(n - 1) + 8} y={y(after[n - 1]) + 4} fontSize="10.5" fill="var(--fg)" style={{ fontFamily: 'var(--font-mono)' }}>
                        {A.after}
                      </text>
                      <text x={x(n - 1) + 8} y={y(before[n - 1]) + 4} fontSize="10.5" fill="var(--fg-dim)" style={{ fontFamily: 'var(--font-mono)' }}>
                        {A.before}
                      </text>
                    </>
                  )}
                  {hv != null && (
                    <g pointerEvents="none">
                      <line x1={x(hv)} x2={x(hv)} y1={M.t} y2={M.t + ih} stroke="var(--fg-mute)" strokeWidth="1" strokeDasharray="3 3" />
                      {compare && <circle cx={x(hv)} cy={y(before[hv])} r="4.5" fill="var(--chart-b)" stroke="var(--bg-2)" strokeWidth="2" />}
                      <circle cx={x(hv)} cy={y(after[hv])} r="5" fill="var(--chart-a)" stroke="var(--bg-2)" strokeWidth="2" />
                    </g>
                  )}
                  <rect
                    x={M.l}
                    y={M.t}
                    width={iw}
                    height={ih}
                    fill="transparent"
                    onPointerMove={onMove}
                    onPointerDown={onMove}
                    onPointerLeave={() => !playing && setHover(null)}
                    style={{ touchAction: 'pan-y' }}
                    data-cursor="link"
                  />
                </svg>
                {hv != null && (
                  <div
                    className="glass pointer-events-none absolute top-2 z-10 min-w-[160px] rounded-xl px-3 py-2.5"
                    style={{ left: tipLeft, transform: `translateX(${tipFlip ? 'calc(-100% - 12px)' : '12px'})`, background: 'rgba(12,12,17,.9)' }}
                  >
                    <div className="mono mb-1.5 text-[10.5px] text-mute">{labels[hv]}</div>
                    <div className="flex items-center justify-between gap-4 text-[12.5px]">
                      <span className="flex items-center gap-1.5 text-dim">
                        <span className="h-2 w-2 rounded-full" style={{ background: 'var(--chart-a)' }} /> {A.after}
                      </span>
                      <span className="mono tabular-nums text-fg">{fmtMetric(metric, afterRaw[hv], lang)}</span>
                    </div>
                    {compare && (
                      <>
                        <div className="mt-1 flex items-center justify-between gap-4 text-[12.5px]">
                          <span className="flex items-center gap-1.5 text-dim">
                            <span className="h-2 w-2 rounded-full" style={{ background: 'var(--chart-b)' }} /> {A.before}
                          </span>
                          <span className="mono tabular-nums text-fg">{fmtMetric(metric, beforeRaw[hv], lang)}</span>
                        </div>
                        <div className="mono mt-1.5 border-t border-line pt-1.5 text-[10.5px] text-dim">
                          Δ {(((afterRaw[hv] - beforeRaw[hv]) / beforeRaw[hv]) * 100).toFixed(1)}% {A.delta}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
              {table && (
                <div className="mt-3 max-h-56 overflow-auto rounded-xl border border-line" data-lenis-prevent>
                  <table className="mono w-full text-left text-[11px]">
                    <thead className="sticky top-0 bg-[var(--bg-2)] text-mute">
                      <tr>
                        <th className="px-3 py-2 font-normal">#</th>
                        <th className="px-3 py-2 font-normal">{A.after}</th>
                        <th className="px-3 py-2 font-normal">{A.before}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {labels.map((l, i) => (
                        <tr key={i} className="border-t border-line">
                          <td className="px-3 py-1.5 text-mute">{l}</td>
                          <td className="px-3 py-1.5 text-fg">{fmtMetric(metric, afterRaw[i], lang)}</td>
                          <td className="px-3 py-1.5 text-dim">{fmtMetric(metric, beforeRaw[i], lang)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </Reveal>

          {/* channels + funnel */}
          <div className="grid min-w-0 grid-cols-1 gap-4 lg:col-span-4">
            <Reveal delay={0.05}>
              <div className="panel relative p-4 sm:p-5" data-xray="BarChart · Channels">
                <div className="mb-3 flex items-baseline justify-between">
                  <span className="font-display text-[15px]">{A.channels}</span>
                  <span className="mono text-[10.5px] text-mute">{fmtNumber(totalLeads, lang, 0)} {t.analytics.leads}</span>
                </div>
                <div className="grid gap-2">
                  {CHANNELS.map((c, i) => {
                    const name = c === 'Ads' ? A.ads : c
                    return (
                      <div key={c} className="relative" onPointerEnter={() => setBarHover(i)} onPointerLeave={() => setBarHover(null)}>
                        <div className="mb-1 flex justify-between text-[12px]">
                          <span className="text-dim">{name}</span>
                          <span className="mono tabular-nums text-fg">{(ch[i] * 100).toFixed(1)}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-white/5">
                          <motion.div className="h-full rounded-full" animate={{ width: `${ch[i] * 100 * 2.2}%` }} transition={{ type: 'spring', stiffness: 110, damping: 20 }} style={{ background: 'var(--chart-a)', maxWidth: '100%' }} />
                        </div>
                        {barHover === i && compare && (
                          <div className="mono pointer-events-none absolute -top-1 right-12 rounded-md border border-line bg-[var(--bg-2)] px-2 py-1 text-[10px] text-dim">
                            {A.before}: {(chBefore[i] * 100).toFixed(1)}%
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </Reveal>
            <Reveal delay={0.1}>
              <div className="panel relative p-4 sm:p-5" data-xray="Funnel">
                <div className="mb-3 font-display text-[15px]">{A.funnel}</div>
                <div className="grid gap-1.5">
                  {fn.map((v, i) => (
                    <div key={i} className="grid grid-cols-[72px_1fr_auto] items-center gap-2 text-[12px]">
                      <span className="truncate text-dim">{A.funnelSteps[i]}</span>
                      <div className="h-5 rounded-[4px] bg-white/[0.03]">
                        <motion.div
                          className="h-full rounded-[4px]"
                          animate={{ width: `${Math.max(4, Math.sqrt(v / fn[0]) * 100)}%` }}
                          transition={{ type: 'spring', stiffness: 110, damping: 20, delay: i * 0.05 }}
                          style={{ background: 'var(--chart-a)', opacity: 1 - i * 0.16 }}
                          title={`${A.before}: ${fmtNumber(fnBefore[i], lang, 0)}`}
                        />
                      </div>
                      <span className="mono w-16 text-right tabular-nums text-fg">{fmtNumber(v, lang, 0)}</span>
                    </div>
                  ))}
                </div>
                <div className="mono mt-3 text-[10.5px] text-mute">
                  CR {((fn[3] / fn[0]) * 100).toFixed(2)}% · {A.before} {((fnBefore[3] / fnBefore[0]) * 100).toFixed(2)}%
                </div>
              </div>
            </Reveal>
          </div>

          {/* heatmap */}
          <Reveal className="lg:col-span-12" delay={0.05}>
            <div className="panel relative p-4 sm:p-5" data-xray="Heatmap · 7×24">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <span className="font-display text-[15px]">{A.heatmap}</span>
                <span className="mono text-[10.5px] text-mute">
                  {hmHover ? `${A.days[hmHover.d]} ${String(hmHover.h).padStart(2, '0')}:00 — ${fmtNumber(hm[hmHover.d][hmHover.h], lang, 0)} ${A.requests}` : '00–23h'}
                </span>
              </div>
              <div className="grid grid-cols-[26px_1fr] gap-1.5">
                <div className="grid grid-rows-7 gap-[2px]">
                  {A.days.map((d) => (
                    <span key={d} className="mono flex items-center text-[9.5px] text-mute">
                      {d}
                    </span>
                  ))}
                </div>
                <div className="grid grid-rows-7 gap-[2px]" onPointerLeave={() => setHmHover(null)}>
                  {hm.map((row, d) => (
                    <div key={d} className="grid grid-cols-24 gap-[2px]" style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))' }}>
                      {row.map((v, h) => (
                        <div
                          key={h}
                          onPointerEnter={() => setHmHover({ d, h })}
                          className={cx('aspect-[1.6] rounded-[3px] transition-transform sm:aspect-[2.2]', hmHover?.d === d && hmHover?.h === h && 'scale-125 ring-2 ring-[var(--bg-2)]')}
                          style={{ background: 'var(--chart-a)', opacity: 0.08 + (v / hmMax) * 0.92 }}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
