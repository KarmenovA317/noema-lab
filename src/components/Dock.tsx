import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Boxes, ChartSpline, Compass, Hexagon, Orbit, Send, Workflow, type LucideIcon } from 'lucide-react'
import { SECTIONS, useApp, type SectionId } from '../store/app'
import { useT } from '../i18n'
import { scrollToId } from '../lib/scroll'
import { runtime } from '../lib/runtime'
import { sfx } from '../lib/audio'
import { cx } from '../lib/utils'

export const SECTION_ICONS: Record<SectionId, LucideIcon> = {
  hero: Orbit,
  lab: Hexagon,
  configurator: Boxes,
  pipeline: Workflow,
  analytics: ChartSpline,
  architect: Compass,
  contact: Send,
}

/** Floating glass dock: section jump-nav with active indicator and live scroll progress. */
export function Dock() {
  const t = useT()
  const active = useApp((s) => s.activeSection)
  const loaded = useApp((s) => s.loaded)
  const bar = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<SectionId | null>(null)

  useEffect(() => {
    let raf = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      if (bar.current) bar.current.style.transform = `scaleX(${runtime.scrollProgress.toFixed(4)})`
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <motion.nav
      aria-label="Sections"
      initial={{ y: 120, opacity: 0 }}
      animate={loaded ? { y: 0, opacity: 1 } : {}}
      transition={{ duration: 1.1, delay: 0.9, ease: [0.16, 1, 0.3, 1] }}
      className="fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-1/2 z-[80] -translate-x-1/2"
      data-xray="Dock"
    >
      <div className="glass relative flex items-center gap-0.5 overflow-visible rounded-full p-1.5 shadow-[0_20px_60px_-20px_rgba(0,0,0,.8)]">
        <div className="pointer-events-none absolute inset-x-5 top-0 h-px overflow-hidden rounded-full bg-line">
          <div ref={bar} className="h-full w-full origin-left bg-[var(--accent)]" style={{ transform: 'scaleX(0)' }} />
        </div>
        {SECTIONS.map((id, i) => {
          const Icon = SECTION_ICONS[id]
          const isActive = active === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                sfx.blip(i)
                scrollToId(id)
              }}
              onPointerEnter={() => {
                setHover(id)
                sfx.tick()
              }}
              onPointerLeave={() => setHover(null)}
              aria-label={t.nav[id]}
              aria-current={isActive ? 'true' : undefined}
              className={cx(
                'relative grid h-10 w-10 place-items-center rounded-full transition-colors sm:h-11 sm:w-11',
                isActive ? 'text-[var(--accent-ink)]' : 'text-dim hover:text-fg',
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="dock-active"
                  className="absolute inset-0 rounded-full bg-[var(--accent)]"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                />
              )}
              <Icon size={17} strokeWidth={1.7} className="relative" />
              {hover === id && (
                <motion.span
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mono pointer-events-none absolute -top-9 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-line bg-[var(--bg-2)] px-2 py-1 text-[10px] uppercase tracking-[0.12em] text-fg md:block"
                >
                  {String(i + 1).padStart(2, '0')} · {t.nav[id]}
                </motion.span>
              )}
            </button>
          )
        })}
      </div>
    </motion.nav>
  )
}
