import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Braces, Gauge, MousePointerClick, Play, RotateCcw, Square, Terminal } from 'lucide-react'
import { useApp } from '../../store/app'
import { RUB_RATE, fmtNumber, useLang, useT } from '../../i18n'
import { Reveal, SectionHeader } from '../../components/Kinetic'
import { sfx } from '../../lib/audio'
import { cx } from '../../lib/utils'
import { Graph } from './Graph'
import { MODELS, SCENARIOS, cloneNodes, type FlowNode, type ModelId, type NodeParams, type ScenarioId } from './scenarios'
import { PipelineSim, type LogEntry, type Metrics, type NodeStatus } from './sim'

const SPEEDS = [0.5, 1, 2, 4]

function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
function highlight(json: string) {
  return escapeHtml(json).replace(
    /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/gi,
    (m, str, colon, bool, num) => {
      if (str) return colon ? `<span style="color:var(--accent-2)">${str}</span>${colon}` : `<span style="color:var(--accent)">${str}</span>`
      if (bool) return `<span style="color:#ff9f6e">${bool}</span>`
      if (num) return `<span style="color:var(--fg)">${num}</span>`
      return m
    },
  )
}

function ParamControl({ node, k, onChange }: { node: FlowNode; k: keyof NodeParams; onChange: (k: keyof NodeParams, v: NodeParams[keyof NodeParams]) => void }) {
  const t = useT()
  const v = node.params[k]
  const label = t.pipeline.params[k as keyof typeof t.pipeline.params]
  if (k === 'model')
    return (
      <div>
        <div className="mb-1.5 text-[12.5px] text-dim">{label}</div>
        <div className="grid grid-cols-3 gap-1">
          {(Object.keys(MODELS) as ModelId[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onChange('model', m)}
              aria-pressed={v === m}
              className={cx('mono rounded-lg border px-1 py-1.5 text-[10.5px]', v === m ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-line text-mute hover:text-fg')}
            >
              {m.replace('noema-', '')}
            </button>
          ))}
        </div>
      </div>
    )
  if (k === 'strict' || k === 'enabled')
    return (
      <button type="button" onClick={() => onChange(k, !v)} aria-pressed={!!v} className="flex w-full items-center justify-between rounded-lg border border-line px-3 py-2 text-[12.5px] text-dim">
        {label}
        <span className={cx('relative h-4 w-7 rounded-full transition-colors', v ? 'bg-[var(--accent)]' : 'bg-white/15')}>
          <span className={cx('absolute top-0.5 h-3 w-3 rounded-full bg-[var(--bg)] transition-all', v ? 'left-3.5' : 'left-0.5')} />
        </span>
      </button>
    )
  const range: Record<string, [number, number, number]> = { temperature: [0, 1, 0.05], rate: [2, 16, 1], threshold: [0, 100, 1], retries: [0, 3, 1], topK: [1, 12, 1] }
  const [min, max, step] = range[k]
  const num = v as number
  return (
    <div>
      <div className="mb-1 flex justify-between text-[12.5px]">
        <span className="text-dim">{label}</span>
        <span className="mono tabular-nums text-fg">{k === 'temperature' ? num.toFixed(2) : num}</span>
      </div>
      <input
        type="range"
        className="slider"
        min={min}
        max={max}
        step={step}
        value={num}
        aria-label={label}
        onChange={(e) => {
          onChange(k, +e.target.value)
          sfx.tick()
        }}
        style={{ ['--fill' as string]: `${((num - min) / (max - min)) * 100}%` }}
      />
    </div>
  )
}

export function Pipeline() {
  const t = useT()
  const lang = useLang()
  const runToken = useApp((s) => s.pipelineRunToken)
  const [scenarioId, setScenarioId] = useState<ScenarioId>('leadgen')
  const scenario = SCENARIOS[scenarioId]
  const [nodes, setNodes] = useState<FlowNode[]>(() => cloneNodes(SCENARIOS.leadgen))
  const [selected, setSelected] = useState<string | null>(null)
  const [status, setStatus] = useState<Record<string, NodeStatus>>({})
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [payload, setPayload] = useState<{ data: Record<string, unknown>; node: string } | null>(null)
  const [metrics, setMetrics] = useState<Metrics | null>(null)
  const [prev, setPrev] = useState<Metrics | null>(null)
  const [running, setRunning] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [vertical, setVertical] = useState(false)
  const [dirty, setDirty] = useState(false)
  const simRef = useRef<PipelineSim | null>(null)
  const graphBox = useRef<HTMLDivElement>(null)
  const logBox = useRef<HTMLDivElement>(null)
  const lastMetrics = useRef<Metrics | null>(null)

  useEffect(() => {
    const el = graphBox.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setVertical(e.contentRect.width < 620))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const el = logBox.current
    if (el) el.scrollTop = el.scrollHeight
  }, [logs])

  const stop = useCallback(() => {
    simRef.current?.stop()
    setRunning(false)
  }, [])

  const run = useCallback(
    (nodeList: FlowNode[] = nodes) => {
      simRef.current?.stop(false)
      if (lastMetrics.current) setPrev(lastMetrics.current)
      setLogs([])
      setPayload(null)
      setDirty(false)
      const sim = new PipelineSim(scenario, nodeList, speed, t.pipeline.events, {
        onStatus: (id, s) => setStatus((st) => (st[id] === s ? st : { ...st, [id]: s })),
        onLog: (e) => setLogs((l) => (l.length > 160 ? [...l.slice(-120), e] : [...l, e])),
        onPayload: (data, node) => setPayload({ data, node }),
        onMetrics: (m) => setMetrics(m),
        onDone: (m) => {
          setRunning(false)
          lastMetrics.current = m
          sfx.success()
        },
      })
      simRef.current = sim
      setRunning(true)
      sim.start()
      sfx.click()
    },
    [nodes, scenario, speed, t],
  )

  // external run request (Cmd+K)
  const firstToken = useRef(runToken)
  useEffect(() => {
    if (runToken === firstToken.current) return
    window.setTimeout(() => run(), 900)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runToken])

  useEffect(() => () => simRef.current?.stop(false), [])
  useEffect(() => simRef.current?.setSpeed(speed), [speed])

  const switchScenario = (id: ScenarioId) => {
    if (id === scenarioId) return
    stop()
    setScenarioId(id)
    setNodes(cloneNodes(SCENARIOS[id]))
    setSelected(null)
    setStatus({})
    setLogs([])
    setPayload(null)
    setMetrics(null)
    setPrev(null)
    lastMetrics.current = null
    sfx.whoosh()
  }

  const reset = () => {
    stop()
    setNodes(cloneNodes(scenario))
    setStatus({})
    setLogs([])
    setPayload(null)
    setMetrics(null)
    setPrev(null)
    lastMetrics.current = null
    setDirty(false)
    sfx.click()
  }

  const sel = nodes.find((n) => n.id === selected) ?? null
  const updateParam = (k: keyof NodeParams, v: NodeParams[keyof NodeParams]) => {
    if (!sel) return
    setNodes((ns) => ns.map((n) => (n.id === sel.id ? { ...n, params: { ...n.params, [k]: v } } : n)))
    setDirty(true)
  }

  const derived = useMemo(() => {
    if (!metrics) return null
    const trig = nodes.find((n) => n.type === 'trigger')!
    const done = metrics.processed + metrics.failed
    const success = done ? metrics.processed / done : 0
    const avg = metrics.processed ? metrics.latencySum / metrics.processed : 0
    const throughput = avg ? (60000 / avg) * 4 : 0
    const hours = ((trig.params.rate ?? 8) * 2200 * success * scenario.manualMin) / 60
    const cost = metrics.processed ? metrics.cost / metrics.processed : 0
    return { success, avg, throughput, hours, cost, done }
  }, [metrics, nodes, scenario])

  const prevDerived = useMemo(() => {
    if (!prev) return null
    const done = prev.processed + prev.failed
    const success = done ? prev.processed / done : 0
    const avg = prev.processed ? prev.latencySum / prev.processed : 0
    return { success, avg, cost: prev.processed ? prev.cost / prev.processed : 0 }
  }, [prev])

  const money = (usd: number) => (lang === 'ru' ? `${(usd * RUB_RATE).toFixed(2)} ₽` : `$${usd.toFixed(4)}`)
  const delta = (curV: number, prevV: number | undefined, lowerIsBetter = false) => {
    if (prevV == null || !isFinite(prevV) || prevV === 0) return null
    const d = (curV - prevV) / prevV
    if (Math.abs(d) < 0.005) return null
    const good = lowerIsBetter ? d < 0 : d > 0
    return (
      <span className={cx('mono text-[10px]', good ? 'text-[var(--ok)]' : 'text-[var(--danger)]')}>
        {d > 0 ? '▲' : '▼'} {Math.abs(d * 100).toFixed(1)}%
      </span>
    )
  }

  const M = t.pipeline.metrics
  const tiles = [
    { k: M.processed, v: metrics ? `${metrics.processed}/${metrics.total}` : '—', d: null },
    { k: M.success, v: derived ? `${(derived.success * 100).toFixed(1)}%` : '—', d: derived && delta(derived.success, prevDerived?.success) },
    { k: M.latency, v: derived?.avg ? `${fmtNumber(derived.avg, lang, 0)} ${lang === 'ru' ? 'мс' : 'ms'}` : '—', d: derived && delta(derived.avg, prevDerived?.avg, true) },
    { k: M.throughput, v: derived?.throughput ? `${fmtNumber(derived.throughput, lang, 0)}/${lang === 'ru' ? 'мин' : 'min'}` : '—', d: null },
    { k: M.saved, v: derived ? fmtNumber(derived.hours, lang, 0) : '—', d: null },
    { k: M.cost, v: derived?.cost ? money(derived.cost) : '—', d: derived && delta(derived.cost, prevDerived?.cost, true) },
  ]

  const levelColor: Record<LogEntry['level'], string> = { sys: 'text-[var(--accent-2)]', info: 'text-fg', ok: 'text-dim', warn: 'text-[#ffb35c]', err: 'text-[var(--danger)]' }

  return (
    <section id="pipeline" className="relative py-24 md:py-36" data-xray="PipelineSection">
      <div className="container-x">
        <SectionHeader index={4} tag={t.sections.pipeline.tag} title={t.sections.pipeline.title} lead={t.sections.pipeline.lead} />

        <Reveal className="mt-12 md:mt-16">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="no-scrollbar -mx-[var(--gutter)] flex gap-1.5 overflow-x-auto px-[var(--gutter)] lg:mx-0 lg:px-0" role="tablist" aria-label="Scenarios">
              {(Object.keys(SCENARIOS) as ScenarioId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={scenarioId === id}
                  onClick={() => switchScenario(id)}
                  className={cx('relative shrink-0 rounded-full border px-4 py-2 text-[13px] transition-colors', scenarioId === id ? 'border-transparent text-[var(--accent-ink)]' : 'border-line text-dim hover:text-fg')}
                >
                  {scenarioId === id && <motion.span layoutId="scenario-pill" className="absolute inset-0 rounded-full bg-[var(--accent)]" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
                  <span className="relative">{t.pipeline.scenarios[id]}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-full border border-line p-1" role="radiogroup" aria-label={t.pipeline.speed}>
                <Gauge size={14} className="mx-1.5 text-mute" />
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={speed === s}
                    onClick={() => setSpeed(s)}
                    className={cx('mono rounded-full px-2.5 py-1 text-[11px]', speed === s ? 'bg-white/10 text-fg' : 'text-mute hover:text-fg')}
                  >
                    {s}×
                  </button>
                ))}
              </div>
              <button type="button" onClick={reset} className="flex items-center gap-2 rounded-full border border-line px-3.5 py-2 text-[13px] text-dim hover:text-fg">
                <RotateCcw size={14} /> {t.pipeline.reset}
              </button>
              <button
                type="button"
                onClick={() => (running ? stop() : run())}
                data-cursor-label={running ? t.pipeline.stop : t.cursor.run}
                className={cx(
                  'flex items-center gap-2 rounded-full px-5 py-2 text-[13px] font-semibold transition-colors',
                  running ? 'border border-[var(--danger)] text-[var(--danger)]' : 'bg-[var(--accent)] text-[var(--accent-ink)]',
                )}
              >
                {running ? <Square size={13} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
                {running ? t.pipeline.stop : t.pipeline.run}
              </button>
            </div>
          </div>
          <AnimatePresence mode="wait">
            <motion.p key={scenarioId + lang} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="mt-3 max-w-3xl text-[13.5px] text-mute">
              {t.pipeline.scenarioDesc[scenarioId]}
            </motion.p>
          </AnimatePresence>
        </Reveal>

        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Reveal className="lg:col-span-8">
            <div ref={graphBox} className="panel grid-bg relative flex h-full flex-col overflow-hidden p-3 sm:p-5" data-xray="SVG · NodeGraph">
              <div className="mono mb-2 flex items-center justify-between text-[10px] uppercase tracking-[0.12em] text-mute">
                <span className="flex items-center gap-2">
                  <span className={running ? 'live-dot' : 'h-1.5 w-1.5 rounded-full bg-[var(--line-2)]'} /> {running ? t.pipeline.running : 'idle'}
                </span>
                <span className="flex items-center gap-1.5">
                  <MousePointerClick size={12} /> {nodes.length} nodes · {scenario.edges.length} edges
                </span>
              </div>
              <div className="flex flex-1 items-center">
              <Graph
                nodes={nodes}
                edges={scenario.edges}
                status={status}
                selected={selected}
                onSelect={(id) => {
                  setSelected(id)
                  sfx.click()
                }}
                simRef={simRef}
                vertical={vertical}
                lang={lang}
                typeLabels={t.pipeline.types}
              />
              </div>
            </div>
          </Reveal>

          <Reveal className="lg:col-span-4" delay={0.05}>
            <div className="grid h-full gap-4">
              <div className="panel relative p-4" data-xray="NodeInspector">
                <div className="mb-3 flex items-center justify-between">
                  <span className="tag text-[10px]">{t.pipeline.inspector}</span>
                  {sel && <span className="mono text-[10px] text-[var(--accent)]">{t.pipeline.types[sel.type]}</span>}
                </div>
                {!sel ? (
                  <p className="text-[13px] leading-relaxed text-mute">{t.pipeline.empty}</p>
                ) : (
                  <div className="grid gap-3">
                    <div>
                      <div className="font-display text-[17px]">{sel.label[lang]}</div>
                      <div className="mono mt-0.5 text-[11px] text-mute">
                        {sel.sub} · {t.pipeline.latency} ~{sel.latency}ms
                      </div>
                    </div>
                    {(Object.keys(sel.params) as Array<keyof NodeParams>)
                      .filter((k) => k !== 'enabled')
                      .map((k) => (
                        <ParamControl key={k} node={sel} k={k} onChange={updateParam} />
                      ))}
                    {sel.type !== 'trigger' && <ParamControl node={sel} k="enabled" onChange={updateParam} />}
                    <button
                      type="button"
                      onClick={() => run()}
                      className={cx('flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition-colors', dirty ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'border border-line text-dim')}
                    >
                      <Play size={13} /> {t.pipeline.apply}
                    </button>
                  </div>
                )}
              </div>
              <div className="panel relative flex min-h-[200px] flex-col overflow-hidden" data-xray="JSONInspector">
                <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                  <span className="tag flex items-center gap-2 text-[10px]">
                    <Braces size={12} /> {t.pipeline.json}
                  </span>
                  {payload && <span className="mono text-[10px] text-mute">@{nodes.find((n) => n.id === payload.node)?.sub}</span>}
                </div>
                <pre
                  className="mono max-h-[260px] flex-1 overflow-auto p-4 text-[11px] leading-[1.6] text-mute"
                  data-lenis-prevent
                  dangerouslySetInnerHTML={{ __html: payload ? highlight(JSON.stringify(payload.data, null, 2)) : escapeHtml(t.pipeline.idle) }}
                />
              </div>
            </div>
          </Reveal>

          <Reveal className="lg:col-span-8" delay={0.05}>
            <div className="panel relative flex h-[300px] flex-col overflow-hidden" data-xray="ExecutionLog">
              <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                <span className="tag flex items-center gap-2 text-[10px]">
                  <Terminal size={12} /> {t.pipeline.log}
                </span>
                <span className="mono text-[10px] text-mute">{logs.length} lines</span>
              </div>
              <div ref={logBox} className="mono flex-1 overflow-y-auto px-4 py-3 text-[11px] leading-[1.75]" data-lenis-prevent>
                {logs.length === 0 && <div className="caret text-mute">{t.pipeline.idle}</div>}
                {logs.map((l) => (
                  <div key={l.id} className="flex gap-3 whitespace-nowrap">
                    <span className="shrink-0 text-mute">{l.time}</span>
                    <span className="w-[92px] shrink-0 truncate text-[var(--accent)]">{l.node}</span>
                    <span className={cx('min-w-0 truncate', levelColor[l.level])}>{l.msg}</span>
                    {l.ms != null && <span className="ml-auto shrink-0 pl-2 text-mute">{l.ms}ms</span>}
                  </div>
                ))}
              </div>
            </div>
          </Reveal>

          <Reveal className="lg:col-span-4" delay={0.1}>
            <div className="grid h-full grid-cols-2 gap-3" data-xray="PipelineMetrics">
              {tiles.map((m) => (
                <div key={m.k} className="panel relative flex flex-col justify-between gap-2 p-3.5">
                  <span className="text-[11.5px] leading-tight text-mute">{m.k}</span>
                  <div>
                    <div className="font-display text-[18px] tabular-nums leading-none sm:text-[20px]">{m.v}</div>
                    <div className="mt-1 h-3.5">{m.d}</div>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
