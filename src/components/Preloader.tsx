import { useEffect, useRef, useState } from 'react'
import { loaderProgress, useLoader } from '../store/loader'
import { useApp } from '../store/app'
import { useT } from '../i18n'
import { gsap } from '../lib/scroll'
import { Logo } from './Header'

const MIN_MS = 1500
const MAX_MS = 12000

/**
 * Real-progress preloader: tracks font loading, WebGL context, async shader compilation
 * and first frame. Dissolves into the hero once everything is warm.
 */
export function Preloader() {
  const t = useT()
  const tasks = useLoader((s) => s.tasks)
  const setLoaded = useApp((s) => s.setLoaded)
  const [gone, setGone] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const counter = useRef<HTMLSpanElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const shown = useRef({ v: 0 })
  const started = useRef(performance.now())
  const leaving = useRef(false)
  const progress = loaderProgress(tasks)

  // smooth counter toward real progress
  useEffect(() => {
    gsap.to(shown.current, {
      v: progress,
      duration: 0.6,
      ease: 'power2.out',
      overwrite: true,
      onUpdate: () => {
        const v = shown.current.v
        if (counter.current) counter.current.textContent = String(Math.round(v * 100)).padStart(3, '0')
        if (bar.current) bar.current.style.transform = `scaleX(${v})`
      },
    })
  }, [progress])

  // safety net — never block the user forever (e.g. WebGL unavailable)
  useEffect(() => {
    const id = window.setTimeout(() => {
      const s = useLoader.getState()
      Object.keys(s.tasks).forEach((k) => s.done(k))
    }, MAX_MS)
    return () => window.clearTimeout(id)
  }, [])

  useEffect(() => {
    if (progress < 1 || leaving.current) return
    leaving.current = true
    const wait = Math.max(0, MIN_MS - (performance.now() - started.current))
    const el = root.current
    const tl = gsap.timeline({ delay: wait / 1000 + 0.35 })
    tl.to(el?.querySelectorAll('[data-pl-fade]') ?? [], { opacity: 0, y: -16, duration: 0.5, stagger: 0.04, ease: 'power2.in' })
      .call(() => setLoaded())
      .to(el, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.1, ease: 'expo.inOut' }, '-=0.1')
      .call(() => setGone(true))
    return () => {
      tl.kill()
    }
  }, [progress, setLoaded])

  if (gone) return null

  const list = Object.values(tasks)

  return (
    <div
      ref={root}
      className="fixed inset-0 z-[300] flex flex-col justify-between bg-[var(--bg)] p-5 sm:p-10"
      style={{ clipPath: 'inset(0% 0% 0% 0%)' }}
      aria-live="polite"
      aria-busy={progress < 1}
    >
      <div className="flex items-center justify-between gap-4" data-pl-fade>
        <div className="flex shrink-0 items-center gap-2.5">
          <Logo className="h-7 w-7 text-fg" />
          <span className="font-display text-sm font-semibold tracking-[0.1em]">NOEMA</span>
        </div>
        <span className="tag min-w-0 truncate text-right">{progress < 1 ? t.preloader.boot : t.preloader.ready}</span>
      </div>

      <div className="grid gap-8 md:grid-cols-12 md:items-end">
        <div className="md:col-span-7" data-pl-fade>
          <span
            ref={counter}
            className="font-display block text-[clamp(96px,22vw,300px)] leading-[0.8] tabular-nums"
            style={{ fontVariationSettings: "'wght' 220" }}
          >
            000
          </span>
        </div>
        <ul className="mono space-y-1.5 text-[11px] md:col-span-5 md:text-[12px]" data-pl-fade>
          {list.map((task) => (
            <li key={task.id} className="flex items-center gap-3">
              <span className={task.progress >= 1 ? 'text-[var(--accent)]' : 'text-mute'}>
                [{task.progress >= 1 ? ' OK ' : ` ${String(Math.round(task.progress * 99)).padStart(2, '0')} `}]
              </span>
              <span className={task.progress >= 1 ? 'text-fg' : 'text-dim'}>{task.label}</span>
            </li>
          ))}
        </ul>
      </div>

      <div data-pl-fade>
        <div className="h-px w-full overflow-hidden bg-line">
          <div ref={bar} className="h-full w-full origin-left bg-[var(--accent)]" style={{ transform: 'scaleX(0)' }} />
        </div>
        <div className="mono mt-3 flex justify-between text-[10px] uppercase tracking-[0.14em] text-mute">
          <span>Spatial Intelligence Lab</span>
          <span>WebGL2 · GLSL · WebAudio</span>
        </div>
      </div>
    </div>
  )
}
