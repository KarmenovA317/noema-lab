import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Bot, Boxes, Check, Copy, Globe, RotateCcw, ShoppingBag, Sparkles, Workflow } from 'lucide-react'
import { fmtMoney, useLang, useT } from '../../i18n'
import { Reveal, SectionHeader } from '../../components/Kinetic'
import { useTweened } from '../../lib/hooks'
import { sfx } from '../../lib/audio'
import { copyText, cx } from '../../lib/utils'
import { MODULE_WEIGHT, RECOMMENDED, plan, type Brief, type Complexity, type Deadline, type DesignLevel, type ModuleId, type ProductType } from './logic'

const TYPE_ICONS: Record<ProductType, typeof Globe> = { web: Globe, webgl: Boxes, ai: Bot, automation: Workflow, commerce: ShoppingBag }

function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div>
      <div className="tag mb-2 text-[10px]">{label}</div>
      <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={label}>
        {options.map(([v, l], i) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => {
              onChange(v)
              sfx.blip(i + 2)
            }}
            className={cx('rounded-xl border px-2 py-3 text-[13px] transition-colors', value === v ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] text-fg' : 'border-line text-dim hover:border-line-2')}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Architect() {
  const t = useT()
  const lang = useLang()
  const A = t.architect
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [copied, setCopied] = useState(false)
  const [brief, setBrief] = useState<Brief>({ type: null, modules: [], complexity: 'growth', deadline: 'standard', design: 'custom' })
  const p = useMemo(() => plan(brief), [brief])
  const weeks = useTweened(p.totalWeeks)
  const score = useTweened(p.score)

  const go = (s: number) => {
    setDir(s > step ? 1 : -1)
    setStep(s)
    sfx.whoosh()
  }

  const chooseType = (tp: ProductType) => {
    setBrief((b) => ({ ...b, type: tp, modules: b.type === tp ? b.modules : RECOMMENDED[tp] }))
    sfx.click()
  }
  const toggleModule = (m: ModuleId) => {
    setBrief((b) => ({ ...b, modules: b.modules.includes(m) ? b.modules.filter((x) => x !== m) : [...b.modules, m] }))
    sfx.tick()
  }

  const cardText = () => {
    const lines = [
      `# ${A.card} ${p.id}`,
      '',
      `**${A.q1}** ${brief.type ? A.types[brief.type].t : '—'}`,
      `**${A.q2}** ${brief.modules.map((m) => A.modules[m]).join(', ') || '—'}`,
      `**${A.complexity}:** ${A.complexityOpts[brief.complexity]} · **${A.deadline}:** ${A.deadlineOpts[brief.deadline]} · **${A.design}:** ${A.designOpts[brief.design]}`,
      '',
      `## ${A.estimate}`,
      `- ${p.range[0]}–${p.range[1]} ${A.weeks}`,
      `- ${A.budget}: ${fmtMoney(p.budget[0], lang)} – ${fmtMoney(p.budget[1], lang)}`,
      `- ${A.team}: ${p.team.map((r) => `${A.roles[r.role]} ×${r.count}`).join(', ')}`,
      `- ${A.score}: ${p.score}/100`,
      '',
      `## ${A.roadmap}`,
      ...p.phases.map((ph) => `- ${A.phases[ph.id]} — ${ph.weeks} ${A.weeks} (${A.wk}${Math.round(ph.start) + 1})`),
      '',
      `## ${A.stack}`,
      p.stack.join(' · '),
      '',
      '— NOEMA Lab · Solution Architect',
    ]
    return lines.join('\n')
  }

  const copy = async () => {
    const ok = await copyText(cardText())
    if (ok) {
      setCopied(true)
      sfx.success()
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  const canNext = step === 0 ? !!brief.type : true
  const variants = {
    enter: (d: number) => ({ x: d * 40, opacity: 0 }),
    center: { x: 0, opacity: 1 },
    exit: (d: number) => ({ x: d * -40, opacity: 0 }),
  }

  return (
    <section id="architect" className="relative py-24 md:py-36" data-xray="ArchitectSection">
      <div className="container-x">
        <SectionHeader index={6} tag={t.sections.architect.tag} title={t.sections.architect.title} lead={t.sections.architect.lead} />

        <Reveal className="mt-12 md:mt-16">
          <div className="panel relative overflow-hidden" data-xray="Wizard">
            {/* stepper */}
            <div className="grid grid-cols-4 border-b border-line">
              {A.steps.map((s, i) => (
                <button
                  key={s}
                  type="button"
                  disabled={i > step && !(i === step + 1 && canNext)}
                  onClick={() => go(i)}
                  className={cx('relative flex items-center gap-2 px-3 py-3.5 text-left text-[12px] transition-colors disabled:cursor-not-allowed sm:px-5 sm:text-[13px]', i === step ? 'text-fg' : i < step ? 'text-dim hover:text-fg' : 'text-mute')}
                >
                  <span className={cx('mono grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[10px]', i < step ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]' : i === step ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-line')}>
                    {i < step ? <Check size={11} strokeWidth={3} /> : i + 1}
                  </span>
                  <span className="hidden truncate sm:inline">{s}</span>
                  {i === step && <motion.span layoutId="step-bar" className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]" />}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="relative min-h-[460px] p-4 sm:p-6 lg:col-span-8 lg:border-r lg:border-line">
                <AnimatePresence mode="wait" custom={dir}>
                  <motion.div key={step} custom={dir} variants={variants} initial="enter" animate="center" exit="exit" transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}>
                    {step === 0 && (
                      <div>
                        <h3 className="font-display mb-5 text-[clamp(20px,2.2vw,28px)]">{A.q1}</h3>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {(Object.keys(A.types) as ProductType[]).map((tp) => {
                            const Icon = TYPE_ICONS[tp]
                            const on = brief.type === tp
                            return (
                              <button
                                key={tp}
                                type="button"
                                aria-pressed={on}
                                onClick={() => chooseType(tp)}
                                className={cx('group flex items-start gap-3 rounded-2xl border p-4 text-left transition-colors', on ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_8%,transparent)]' : 'border-line hover:border-line-2')}
                              >
                                <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-xl border transition-colors', on ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]' : 'border-line text-[var(--accent)]')}>
                                  <Icon size={18} />
                                </span>
                                <span>
                                  <span className="block text-[15px] text-fg">{A.types[tp].t}</span>
                                  <span className="mt-0.5 block text-[12.5px] text-mute">{A.types[tp].d}</span>
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}
                    {step === 1 && (
                      <div>
                        <div className="mb-5 flex items-baseline justify-between gap-3">
                          <h3 className="font-display text-[clamp(20px,2.2vw,28px)]">{A.q2}</h3>
                          <span className="mono shrink-0 text-[11px] text-mute">
                            {brief.modules.length} {A.selected}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2 xs:grid-cols-2 md:grid-cols-3">
                          {(Object.keys(A.modules) as ModuleId[]).map((m) => {
                            const on = brief.modules.includes(m)
                            return (
                              <button
                                key={m}
                                type="button"
                                aria-pressed={on}
                                onClick={() => toggleModule(m)}
                                className={cx('flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-[13px] transition-colors', on ? 'border-[var(--accent)] text-fg' : 'border-line text-dim hover:border-line-2')}
                              >
                                <span className="flex min-w-0 items-center gap-2">
                                  <span className={cx('grid h-4 w-4 shrink-0 place-items-center rounded border', on ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]' : 'border-line-2')}>
                                    {on && <Check size={10} strokeWidth={3} />}
                                  </span>
                                  <span className="truncate">{A.modules[m]}</span>
                                </span>
                                <span className="mono shrink-0 text-[10px] text-mute">+{MODULE_WEIGHT[m]}</span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}
                    {step === 2 && (
                      <div className="grid gap-6">
                        <h3 className="font-display text-[clamp(20px,2.2vw,28px)]">{A.q3}</h3>
                        <Seg<Complexity> label={A.complexity} value={brief.complexity} options={(['mvp', 'growth', 'enterprise'] as Complexity[]).map((v) => [v, A.complexityOpts[v]])} onChange={(v) => setBrief((b) => ({ ...b, complexity: v }))} />
                        <Seg<Deadline> label={A.deadline} value={brief.deadline} options={(['urgent', 'standard', 'flexible'] as Deadline[]).map((v) => [v, A.deadlineOpts[v]])} onChange={(v) => setBrief((b) => ({ ...b, deadline: v }))} />
                        <Seg<DesignLevel> label={A.design} value={brief.design} options={(['clean', 'custom', 'award'] as DesignLevel[]).map((v) => [v, A.designOpts[v]])} onChange={(v) => setBrief((b) => ({ ...b, design: v }))} />
                      </div>
                    )}
                    {step === 3 && (
                      <div>
                        <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="font-display text-[clamp(20px,2.2vw,28px)]">{A.roadmap}</h3>
                          <span className="mono text-[11px] text-mute">{p.id}</span>
                        </div>
                        {/* Gantt */}
                        <div className="grid gap-2" data-xray="Gantt">
                          {p.phases.map((ph, i) => (
                            <div key={ph.id} className="grid grid-cols-[minmax(0,130px)_1fr] items-center gap-3 sm:grid-cols-[180px_1fr]">
                              <span className="truncate text-[12.5px] text-dim">{A.phases[ph.id]}</span>
                              <div className="relative h-7 rounded-lg bg-white/[0.03]">
                                {(() => {
                                  const left = (ph.start / p.totalWeeks) * 100
                                  const width = (ph.weeks / p.totalWeeks) * 100
                                  const narrow = width < 8
                                  return (
                                    <>
                                      <motion.div
                                        className="absolute inset-y-0 flex items-center overflow-hidden rounded-lg px-2"
                                        initial={{ width: 0, left: `${left}%` }}
                                        animate={{ width: `${width}%`, left: `${left}%` }}
                                        transition={{ delay: 0.1 + i * 0.07, type: 'spring', stiffness: 90, damping: 18 }}
                                        style={{ background: i % 2 ? 'color-mix(in srgb, var(--accent) 55%, transparent)' : 'var(--accent)' }}
                                      >
                                        {!narrow && (
                                          <span className="mono whitespace-nowrap text-[10px] text-[var(--accent-ink)]">
                                            {ph.weeks}
                                            {A.wk}
                                          </span>
                                        )}
                                      </motion.div>
                                      {narrow && (
                                        <span className="mono absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-[10px] text-dim" style={left > 80 ? { right: `${100 - left}%`, marginRight: 6 } : { left: `${left + width}%`, marginLeft: 6 }}>
                                          {ph.weeks}
                                          {A.wk}
                                        </span>
                                      )}
                                    </>
                                  )
                                })()}
                              </div>
                            </div>
                          ))}
                          <div className="mono grid grid-cols-[minmax(0,130px)_1fr] gap-3 text-[9.5px] text-mute sm:grid-cols-[180px_1fr]">
                            <span />
                            <div className="flex justify-between">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <span key={i}>
                                  {A.wk}
                                  {Math.round((i / 4) * p.totalWeeks)}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                        <div className="mt-6">
                          <div className="tag mb-2 text-[10px]">{A.stack}</div>
                          <div className="flex flex-wrap gap-1.5">
                            {p.stack.map((s, i) => (
                              <motion.span key={s} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 + i * 0.03 }} className="mono rounded-full border border-line px-2.5 py-1 text-[11px] text-dim">
                                {s}
                              </motion.span>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* live estimate / project card */}
              <aside className="flex flex-col gap-4 border-t border-line p-4 sm:p-6 lg:col-span-4 lg:border-t-0" data-xray="LiveEstimate">
                <div className="flex items-center justify-between">
                  <span className="tag text-[10px]">{step === 3 ? A.card : A.estimate}</span>
                  <Sparkles size={14} className="text-[var(--accent)]" />
                </div>
                <div>
                  <div className="font-display text-[clamp(44px,5vw,68px)] leading-none tabular-nums">
                    {brief.type ? Math.round(weeks) : <span className="text-mute/50">00</span>}
                    <span className="ml-2 align-top text-[14px] text-mute">{A.weeks}</span>
                  </div>
                  {brief.type && (
                    <div className="mono mt-1 text-[11px] text-mute">
                      {p.range[0]}–{p.range[1]} {A.weeks}
                    </div>
                  )}
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[12px]">
                    <span className="text-dim">{A.score}</span>
                    <span className="mono text-fg">{brief.type ? Math.round(score) : 0}/100</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
                    <motion.div className="h-full rounded-full bg-[var(--accent)]" animate={{ width: `${brief.type ? p.score : 0}%` }} />
                  </div>
                </div>
                <div>
                  <div className="mb-1.5 text-[12px] text-dim">{A.team}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {brief.type
                      ? p.team.map((r) => (
                          <span key={r.role} className="mono rounded-md border border-line px-2 py-1 text-[10.5px] text-fg">
                            {A.roles[r.role]} ×{r.count}
                          </span>
                        ))
                      : <span className="text-[12px] text-mute">—</span>}
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-[12px] text-dim">{A.budget}</div>
                  <div className="font-display text-[19px] tabular-nums">{brief.type ? `${fmtMoney(p.budget[0], lang, true)} – ${fmtMoney(p.budget[1], lang, true)}` : <span className="mono text-[13px] text-mute">—</span>}</div>
                </div>
                <div className="mt-auto grid gap-2 pt-2">
                  {step === 3 ? (
                    <>
                      <button type="button" onClick={copy} data-cursor-label={t.cursor.copy} className="flex items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-[13.5px] font-semibold text-[var(--accent-ink)]">
                        {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? A.copied : A.copy}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBrief({ type: null, modules: [], complexity: 'growth', deadline: 'standard', design: 'custom' })
                          go(0)
                        }}
                        className="flex items-center justify-center gap-2 rounded-xl border border-line px-4 py-2.5 text-[13px] text-dim hover:text-fg"
                      >
                        <RotateCcw size={14} /> {A.restart}
                      </button>
                    </>
                  ) : (
                    <div className="flex gap-2">
                      {step > 0 && (
                        <button type="button" onClick={() => go(step - 1)} className="flex items-center justify-center gap-2 rounded-xl border border-line px-4 py-3 text-[13px] text-dim hover:text-fg" aria-label={A.back}>
                          <ArrowLeft size={15} />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!canNext}
                        onClick={() => go(step + 1)}
                        className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-3 text-[13.5px] font-semibold text-[var(--accent-ink)] transition-opacity disabled:opacity-30"
                      >
                        {step === 2 ? A.generate : A.next} <ArrowRight size={15} />
                      </button>
                    </div>
                  )}
                  {!canNext && <p className="text-center text-[11.5px] text-mute">{A.pickOne}</p>}
                </div>
              </aside>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
