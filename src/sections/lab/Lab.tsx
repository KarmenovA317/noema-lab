import type { ReactNode } from 'react'
import { ArrowUpRight, Bot, Boxes, ChartSpline, Cpu, Gauge, Workflow } from 'lucide-react'
import { useApp, type SectionId } from '../../store/app'
import { useT } from '../../i18n'
import { Reveal, SectionHeader } from '../../components/Kinetic'
import { SpotlightCard } from '../../components/SpotlightCard'
import { scrollToId } from '../../lib/scroll'
import { sfx } from '../../lib/audio'
import { cx } from '../../lib/utils'
import { DataPreview, FlowPreview, PerfPreview, SpatialPreview, SpherePreview, TerminalPreview } from './previews'

type CardKey = 'webgl' | 'agents' | 'automation' | 'data' | 'spatial' | 'perf'

const CARDS: Array<{ key: CardKey; icon: typeof Cpu; target: SectionId | 'xray'; className: string; preview: () => ReactNode; previewClass: string }> = [
  { key: 'webgl', icon: Cpu, target: 'hero', className: 'md:col-span-7 md:row-span-2', preview: () => <SpherePreview />, previewClass: 'relative min-h-[220px] flex-1 md:min-h-[300px]' },
  { key: 'agents', icon: Bot, target: 'pipeline', className: 'md:col-span-5', preview: () => <TerminalPreview />, previewClass: 'h-[150px]' },
  { key: 'automation', icon: Workflow, target: 'pipeline', className: 'md:col-span-5', preview: () => <FlowPreview />, previewClass: 'h-[120px]' },
  { key: 'data', icon: ChartSpline, target: 'analytics', className: 'md:col-span-4', preview: () => <DataPreview />, previewClass: 'h-[110px]' },
  { key: 'spatial', icon: Boxes, target: 'configurator', className: 'md:col-span-4', preview: () => <SpatialPreview />, previewClass: 'h-[120px]' },
  { key: 'perf', icon: Gauge, target: 'xray', className: 'md:col-span-4', preview: () => <PerfPreview />, previewClass: 'h-[110px]' },
]

export function Lab() {
  const t = useT()
  const toggleXray = useApp((s) => s.toggleXray)

  return (
    <section id="lab" className="relative py-24 md:py-36" data-xray="LabSection">
      <div className="container-x">
        <SectionHeader index={2} tag={t.sections.lab.tag} title={t.sections.lab.title} lead={t.sections.lab.lead} />

        <div className="mt-12 grid grid-cols-1 gap-3 md:mt-20 md:auto-rows-[minmax(0,auto)] md:grid-cols-12 md:gap-4" data-xray="BentoGrid">
          {CARDS.map((c, i) => {
            const Icon = c.icon
            const copy = t.lab.cards[c.key]
            return (
              <Reveal key={c.key} delay={i * 0.06} className={cx('flex', c.className)}>
                <SpotlightCard
                  tilt
                  className="flex w-full flex-col p-5 md:p-6"
                  xray={`BentoCard · ${c.key}`}
                  cursor="explore"
                  cursorLabel={copy.cta}
                  as="button"
                  ariaLabel={`${copy.title} — ${copy.cta}`}
                  onClick={() => {
                    sfx.click()
                    if (c.target === 'xray') toggleXray()
                    else scrollToId(c.target)
                  }}
                >
                  <div className="flex h-full flex-col gap-4">
                    <div className="flex items-center justify-between">
                      <span className="grid h-9 w-9 place-items-center rounded-xl border border-line text-[var(--accent)]">
                        <Icon size={17} strokeWidth={1.6} />
                      </span>
                      <span className="mono text-[10px] text-mute">{String(i + 1).padStart(2, '0')} / 06</span>
                    </div>
                    <div>
                      <h3 className={cx('font-display leading-tight', c.key === 'webgl' ? 'text-[clamp(22px,2.4vw,34px)]' : 'text-[19px] md:text-[21px]')}>{copy.title}</h3>
                      <p className="mt-2 max-w-md text-pretty text-[14px] leading-relaxed text-dim">{copy.text}</p>
                    </div>
                    <div className={c.previewClass}>{c.preview()}</div>
                    <div className="mt-auto flex items-center gap-2 pt-1 text-[13px] text-fg">
                      <span className="mono uppercase tracking-[0.12em] text-[11px]">{copy.cta}</span>
                      <ArrowUpRight size={15} className="text-[var(--accent)]" />
                    </div>
                  </div>
                </SpotlightCard>
              </Reveal>
            )
          })}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4" data-xray="StatsStrip">
          {t.lab.stats.map((s, i) => (
            <Reveal key={i} delay={0.1 + i * 0.06}>
              <div className="panel relative h-full p-4 md:p-5">
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-[clamp(34px,4vw,56px)] leading-none">{s.v}</span>
                  <span className="mono text-[11px] uppercase text-[var(--accent)]">{s.u}</span>
                </div>
                <p className="mt-2 text-[12.5px] leading-snug text-mute">{s.l}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
