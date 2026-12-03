import { lazy, Suspense, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Box, Check, Download, Expand, FileJson, FileText, Grid3x3, Printer, RotateCcw, Shrink } from 'lucide-react'
import { useApp } from '../../store/app'
import { fmtMoney, fmtNumber, unit, useLang, useT } from '../../i18n'
import { Reveal, SectionHeader } from '../../components/Kinetic'
import { ErrorBoundary } from '../../components/ErrorBoundary'
import { useInView, useTweened } from '../../lib/hooks'
import { sfx } from '../../lib/audio'
import { clamp, cx } from '../../lib/utils'
import { Blueprint } from './Blueprint'
import { LIMITS, MATERIALS, TIERS, calculate, useConfig, type MaterialId, type OptionId, type TierId } from './model'
import { exportJSON, exportTXT, printCard } from './exporters'
import { configInput } from './configInput'

const ConfigScene = lazy(() => import('./ConfigScene'))

function Group({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="border-t border-line pt-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="tag text-[10px]">{title}</span>
        {right}
      </div>
      {children}
    </div>
  )
}

function Slider({ id, label, value, min, max, step, unit, onChange }: { id: string; label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void }) {
  return (
    <div className="mb-3 last:mb-0">
      <div className="mb-1 flex items-baseline justify-between">
        <label htmlFor={id} className="text-[13px] text-dim">
          {label}
        </label>
        <span className="mono text-[13px] tabular-nums text-fg">
          {value}
          <span className="ml-1 text-[10px] text-mute">{unit}</span>
        </span>
      </div>
      <input
        id={id}
        type="range"
        className="slider"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          onChange(+e.target.value)
          sfx.tick()
        }}
        style={{ ['--fill' as string]: `${((value - min) / (max - min)) * 100}%` }}
      />
    </div>
  )
}

function Segments({ value, count, onChange, label }: { value: number; count: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="mb-3 last:mb-0">
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-[13px] text-dim">{label}</span>
        <span className="mono text-[13px] text-fg">{value}</span>
      </div>
      <div className="grid grid-cols-6 gap-1" role="radiogroup" aria-label={label}>
        {Array.from({ length: count }).map((_, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={value === i + 1}
            onClick={() => {
              onChange(i + 1)
              sfx.blip(i)
            }}
            className={cx(
              'mono h-8 rounded-lg border text-[12px] transition-colors',
              value === i + 1 ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]' : value > i + 1 ? 'border-line-2 text-fg' : 'border-line text-mute hover:text-fg',
            )}
          >
            {i + 1}
          </button>
        ))}
      </div>
    </div>
  )
}

function Metric({ label, value, sub, big = false, className }: { label: string; value: string; sub?: string; big?: boolean; className?: string }) {
  return (
    <div className={cx('panel relative flex flex-col justify-between gap-2 p-4', className)} data-xray={`Metric · ${label}`}>
      <span className="tag text-[10px]">{label}</span>
      <div>
        <div className={cx('font-display tabular-nums leading-none', big ? 'text-[clamp(28px,3.2vw,44px)]' : 'text-[22px]')}>{value}</div>
        {sub && <div className="mono mt-1.5 text-[11px] text-mute">{sub}</div>}
      </div>
    </div>
  )
}

export function Configurator() {
  const t = useT()
  const lang = useLang()
  const cfg = useConfig((s) => s.cfg)
  const set = useConfig((s) => s.set)
  const toggleOption = useConfig((s) => s.toggleOption)
  const explode = useConfig((s) => s.explode)
  const setExplode = useConfig((s) => s.setExplode)
  const wire = useConfig((s) => s.wire)
  const setWire = useConfig((s) => s.setWire)
  const resetView = useConfig((s) => s.resetView)
  const specToken = useApp((s) => s.specExportToken)
  const [tab, setTab] = useState<'model' | 'drawing'>('model')
  const [flash, setFlash] = useState<string | null>(null)
  const [viewRef, viewIn] = useInView<HTMLDivElement>('120px')
  const [mounted, setMounted] = useState(false)
  const drag = useRef<{ x: number; y: number; type: string } | null>(null)

  const res = useMemo(() => calculate(cfg), [cfg])
  const price = useTweened(res.price)
  const weight = useTweened(res.weight)
  const load = useTweened(res.loadPerShelf)
  const lead = useTweened(res.leadDays)

  // mount the 3D scene lazily the first time it approaches the viewport
  useEffect(() => {
    if (viewIn) setMounted(true)
  }, [viewIn])

  // Cmd+K → download spec
  const firstToken = useRef(specToken)
  useEffect(() => {
    if (specToken === firstToken.current) return
    exportJSON(useConfig.getState().cfg, calculate(useConfig.getState().cfg), t, lang)
    sfx.success()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specToken])

  const done = (id: string) => {
    setFlash(id)
    sfx.success()
    window.setTimeout(() => setFlash(null), 1600)
  }

  const onDown = (e: RPointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, type: e.pointerType }
    configInput.dragging = true
    if (e.pointerType === 'mouse') (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const onMove = (e: RPointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    d.x = e.clientX
    d.y = e.clientY
    configInput.angle -= dx * 0.008
    configInput.vel = -dx * 0.008
    if (d.type === 'mouse') configInput.tilt = clamp(configInput.tilt + dy * 0.004, -0.25, 0.7)
  }
  const onUp = () => {
    drag.current = null
    configInput.dragging = false
  }

  const R = t.config.res
  const bd = res.breakdown
  const bdTotal = bd.panels + bd.hardware + bd.options + bd.finish
  const bdColors = ['var(--accent)', 'var(--accent-2)', 'var(--fg-dim)', 'var(--fg-mute)']

  const viewer = (
    <div
      ref={viewRef}
      className={cx('panel relative overflow-hidden', tab === 'drawing' && 'hidden lg:block')}
      style={{ height: 'clamp(280px, 50vh, 540px)' }}
      data-xray="R3F Canvas · ConfigScene"
    >
      <div
        className="absolute inset-0"
        style={{ touchAction: 'pan-y' }}
        data-cursor="drag"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {mounted && (
          <ErrorBoundary fallback={<div className="grid h-full place-items-center text-mute">WebGL unavailable</div>}>
            <Suspense fallback={<div className="mono grid h-full place-items-center text-[11px] text-mute">loading scene…</div>}>
              <ConfigScene active={viewIn} />
            </Suspense>
          </ErrorBoundary>
        )}
      </div>
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        {(['w', 'h', 'd'] as const).map((k) => (
          <div
            key={k}
            ref={(el) => void (configInput.labels[k] = el)}
            className="mono absolute left-0 top-0 whitespace-nowrap rounded-md border border-[var(--accent)] bg-black/70 px-1.5 py-0.5 text-[10px] text-[var(--accent)] opacity-0"
          />
        ))}
      </div>
      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5 pr-28 sm:left-4 sm:top-4">
        {[
          [R.price, fmtMoney(price, lang)],
          [R.weight, `${fmtNumber(weight, lang, 1)} ${unit('kg', lang)}`],
          [R.load, `${fmtNumber(load, lang, 0)} ${unit('kg', lang)}`],
          [R.lead, `${Math.round(lead)} ${R.days}`],
        ].map(([k, v], i) => (
          <div key={k} className={cx('glass rounded-lg px-2.5 py-1.5', i > 1 && 'hidden sm:block')}>
            <div className="mono text-[9px] uppercase tracking-[0.12em] text-mute">{k}</div>
            <div className="mono text-[13px] tabular-nums text-fg">{v}</div>
          </div>
        ))}
      </div>
      <div className="absolute right-3 top-3 flex flex-col gap-1.5 sm:right-4 sm:top-4">
        {[
          { on: explode, icon: explode ? Shrink : Expand, label: t.config.view.explode, fn: () => setExplode(!explode) },
          { on: wire, icon: Grid3x3, label: t.config.view.wire, fn: () => setWire(!wire) },
          { on: false, icon: RotateCcw, label: t.config.view.reset, fn: resetView },
        ].map(({ on, icon: Icon, label, fn }) => (
          <button
            key={label}
            type="button"
            onClick={() => {
              fn()
              sfx.toggle(!on)
            }}
            aria-pressed={on}
            title={label}
            className={cx('glass flex h-9 items-center gap-2 rounded-lg px-2.5 text-[12px] transition-colors', on ? 'border-[var(--accent)] text-[var(--accent)]' : 'text-dim hover:text-fg')}
          >
            <Icon size={14} />
            <span className="hidden xl:inline">{label}</span>
          </button>
        ))}
      </div>
      <div className="mono pointer-events-none absolute bottom-3 left-4 text-[10px] uppercase tracking-[0.12em] text-mute">
        {t.config.view.hint} · {t.config.product}
      </div>
    </div>
  )

  const drawing = (
    <div className={cx('panel relative flex flex-col overflow-hidden', tab === 'model' && 'hidden lg:flex')} style={{ height: 'clamp(240px, 30vh, 330px)' }} data-xray="SVG · Blueprint">
      <div className="mono flex items-center justify-between border-b border-line px-4 py-2 text-[10px] uppercase tracking-[0.12em] text-mute">
        <span className="truncate">{t.config.bp.title}</span>
        <span className="hidden sm:inline">{t.config.bp.units}</span>
      </div>
      <div className="relative min-h-0 flex-1">
        <Blueprint cfg={cfg} />
      </div>
      <div className="mono grid grid-cols-4 border-t border-line text-[9.5px] uppercase tracking-[0.08em] text-mute">
        {[
          [t.config.bp.material, t.config.materials[cfg.material]],
          [t.config.bp.sheet, 'A3 · 01/01'],
          [t.config.bp.drawn, 'NOEMA/CAD'],
          [t.config.bp.date, new Date().toLocaleDateString(lang === 'ru' ? 'ru-RU' : 'en-GB')],
        ].map(([k, v]) => (
          <div key={k} className="truncate border-r border-line px-3 py-1.5 last:border-r-0">
            <span className="block text-[8.5px]">{k}</span>
            <span className="block truncate text-fg">{v}</span>
          </div>
        ))}
      </div>
    </div>
  )

  return (
    <section id="configurator" className="relative py-24 md:py-36" data-xray="ConfiguratorSection">
      <div className="container-x">
        <SectionHeader index={3} tag={t.sections.configurator.tag} title={t.sections.configurator.title} lead={t.sections.configurator.lead} />

        <div className="mt-12 grid grid-cols-1 gap-4 md:mt-16 lg:grid-cols-12 lg:gap-5">
          {/* viewer (sticky) */}
          <div className="sticky top-14 z-20 -mx-[var(--gutter)] bg-[var(--bg)]/85 px-[var(--gutter)] pb-3 pt-2 backdrop-blur-md lg:top-20 lg:order-2 lg:col-span-8 lg:mx-0 lg:self-start lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
            <div className="mb-2 flex gap-1 lg:hidden" role="tablist">
              {(['model', 'drawing'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  onClick={() => setTab(k)}
                  className={cx('mono flex-1 rounded-lg border py-2 text-[11px] uppercase tracking-[0.1em]', tab === k ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-line text-mute')}
                >
                  {k === 'model' ? t.config.view.model : t.config.view.drawing}
                </button>
              ))}
            </div>
            <div className="grid gap-3 lg:gap-4">
              {viewer}
              {drawing}
            </div>
          </div>

          {/* controls */}
          <Reveal className="lg:order-1 lg:col-span-4">
            <div className="panel relative p-4 sm:p-5" data-xray="ConfiguratorControls">
              <div className="mb-4 flex items-center justify-between">
                <span className="font-display text-[15px]">{t.config.product}</span>
                <Box size={16} className="text-[var(--accent)]" />
              </div>
              <Group title={t.config.groups.dims}>
                <Slider id="cfg-w" label={t.config.width} unit={unit('mm', lang)} value={cfg.width} min={LIMITS.width[0]} max={LIMITS.width[1]} step={LIMITS.width[2]} onChange={(v) => set('width', v)} />
                <Slider id="cfg-h" label={t.config.height} unit={unit('mm', lang)} value={cfg.height} min={LIMITS.height[0]} max={LIMITS.height[1]} step={LIMITS.height[2]} onChange={(v) => set('height', v)} />
                <Slider id="cfg-d" label={t.config.depth} unit={unit('mm', lang)} value={cfg.depth} min={LIMITS.depth[0]} max={LIMITS.depth[1]} step={LIMITS.depth[2]} onChange={(v) => set('depth', v)} />
              </Group>
              <Group title={t.config.groups.layout}>
                <Segments label={t.config.sections} value={cfg.sections} count={6} onChange={(v) => set('sections', v)} />
                <Segments label={t.config.shelves} value={cfg.shelves} count={6} onChange={(v) => set('shelves', v)} />
              </Group>
              <Group title={t.config.groups.material} right={<span className="mono text-[10px] text-mute">{MATERIALS[cfg.material].t} {unit('mm', lang)}</span>}>
                <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label={t.config.groups.material}>
                  {(Object.keys(MATERIALS) as MaterialId[]).map((id) => {
                    const m = MATERIALS[id]
                    const on = cfg.material === id
                    return (
                      <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        aria-label={t.config.materials[id]}
                        title={t.config.materials[id]}
                        onClick={() => {
                          set('material', id)
                          sfx.click()
                        }}
                        className={cx('group relative aspect-square rounded-xl border p-1 transition-colors', on ? 'border-[var(--accent)]' : 'border-line hover:border-line-2')}
                      >
                        <span
                          className="block h-full w-full rounded-lg"
                          style={{
                            background: m.grain
                              ? `repeating-linear-gradient(8deg, ${m.color} 0 5px, ${m.color2} 5px 6px, ${m.color} 6px 11px)`
                              : m.transparent
                                ? `linear-gradient(135deg, ${m.color}88, ${m.color2}33)`
                                : `linear-gradient(135deg, ${m.color}, ${m.color2})`,
                          }}
                        />
                        {on && (
                          <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)]">
                            <Check size={10} strokeWidth={3} />
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
                <div className="mt-2 text-[13px] text-fg">{t.config.materials[cfg.material]}</div>
              </Group>
              <Group title={t.config.groups.tier}>
                <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={t.config.groups.tier}>
                  {(Object.keys(TIERS) as TierId[]).map((id) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={cfg.tier === id}
                      onClick={() => {
                        set('tier', id)
                        sfx.click()
                      }}
                      className={cx('rounded-xl border px-2 py-2 text-left transition-colors', cfg.tier === id ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]' : 'border-line hover:border-line-2')}
                    >
                      <div className="text-[13px] text-fg">{t.config.tiers[id]}</div>
                      <div className="mono mt-0.5 text-[10px] text-mute">×{TIERS[id].mult.toFixed(2)}</div>
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[12px] text-mute">{t.config.tierDesc[cfg.tier]}</p>
              </Group>
              <Group title={t.config.groups.options}>
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(cfg.options) as OptionId[]).map((o) => {
                    const on = cfg.options[o]
                    const disabled = o === 'softclose' && !cfg.options.doors
                    return (
                      <button
                        key={o}
                        type="button"
                        aria-pressed={on}
                        disabled={disabled}
                        onClick={() => {
                          toggleOption(o)
                          sfx.toggle(!on)
                        }}
                        className={cx(
                          'flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12.5px] transition-colors disabled:opacity-35',
                          on ? 'border-[var(--accent)] text-fg' : 'border-line text-dim hover:border-line-2',
                        )}
                      >
                        <span className={cx('relative h-3.5 w-6 rounded-full transition-colors', on ? 'bg-[var(--accent)]' : 'bg-white/15')}>
                          <span className={cx('absolute top-0.5 h-2.5 w-2.5 rounded-full bg-[var(--bg)] transition-all', on ? 'left-3' : 'left-0.5')} />
                        </span>
                        {t.config.options[o]}
                      </button>
                    )
                  })}
                </div>
              </Group>
            </div>
          </Reveal>
        </div>

        {/* results */}
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 lg:mt-5 lg:grid-cols-6 lg:gap-4" data-xray="CalcResults">
          <div className="panel relative col-span-2 flex flex-col justify-between gap-4 p-4 sm:p-5" data-xray="PriceBreakdown">
            <div className="flex items-start justify-between gap-3">
              <span className="tag text-[10px]">{R.price}</span>
              <span className="mono text-[10px] text-mute">{t.config.tiers[cfg.tier]}</span>
            </div>
            <div className="font-display text-[clamp(30px,3.6vw,50px)] leading-none tabular-nums">{fmtMoney(price, lang)}</div>
            <div>
              <div className="flex h-1.5 overflow-hidden rounded-full bg-white/5">
                {[bd.panels, bd.hardware, bd.options, bd.finish].map((v, i) => (
                  <motion.div key={i} animate={{ width: `${(v / bdTotal) * 100}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} style={{ background: bdColors[i] }} />
                ))}
              </div>
              <div className="mono mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px]">
                {[
                  [R.panels, bd.panels],
                  [R.hardware, bd.hardware],
                  [R.options, bd.options],
                  [R.finish, bd.finish],
                ].map(([k, v], i) => (
                  <div key={k as string} className="flex items-center gap-1.5 text-mute">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: bdColors[i] }} />
                    <span className="truncate">{k}</span>
                    <span className="ml-auto tabular-nums text-fg">{fmtMoney(v as number, lang, true)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <Metric label={R.weight} value={`${fmtNumber(weight, lang, 1)}`} sub={unit('kg', lang)} />
          <Metric label={R.load} value={`${fmtNumber(load, lang, 0)} ${unit('kg', lang)}`} sub={`${R.perShelf} · Σ ${fmtNumber(res.loadTotal, lang, 0)} ${unit('kg', lang)}`} />
          <Metric label={R.lead} value={`${Math.round(lead)}`} sub={R.days} />
          <Metric label={R.yield} value={`${fmtNumber(res.yieldPct, lang, 1)}%`} sub={`${res.sheets} ${R.sheets} 2800×2070`} />
          <Metric label={R.volume} value={`${fmtNumber(res.volumeL, lang, 0)}`} sub={R.liters} />
          <Metric label={R.co2} value={`${fmtNumber(res.co2, lang, 0)}`} sub={unit('co2', lang)} />
          <Metric label={R.area} value={`${fmtNumber(res.area, lang, 2)} ${unit('m2', lang)}`} sub={`${R.parts}: ${res.parts}`} className="col-span-2 md:col-span-1" />
          <div className="panel relative col-span-2 flex flex-col justify-between gap-3 p-4 md:col-span-3" data-xray="Export">
            <span className="tag text-[10px]">
              <Download size={11} className="mr-1 inline" />
              Export
            </span>
            <div className="grid gap-1.5 sm:grid-cols-3">
              {[
                { id: 'json', icon: FileJson, label: t.config.export.json, fn: () => exportJSON(cfg, res, t, lang) },
                { id: 'txt', icon: FileText, label: t.config.export.txt, fn: () => exportTXT(cfg, res, t, lang) },
                { id: 'print', icon: Printer, label: t.config.export.print, fn: () => printCard(cfg, res, t, lang) },
              ].map(({ id, icon: Icon, label, fn }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    fn()
                    done(id)
                  }}
                  className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-2 text-left text-[12px] text-dim transition-colors hover:border-[var(--accent)] hover:text-fg"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {flash === id ? (
                      <motion.span key="ok" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                        <Check size={14} className="text-[var(--accent)]" />
                      </motion.span>
                    ) : (
                      <motion.span key="ic" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                        <Icon size={14} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                  <span className="truncate">{flash === id ? t.config.export.done : label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
