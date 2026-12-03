import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { motion } from 'framer-motion'
import { ArrowDownRight, Command } from 'lucide-react'
import { useApp } from '../../store/app'
import { useLoader } from '../../store/loader'
import { useT } from '../../i18n'
import { KineticText } from '../../components/Kinetic'
import { Magnetic } from '../../components/Magnetic'
import { ErrorBoundary } from '../../components/ErrorBoundary'
import { HeroControls } from './HeroControls'
import { heroInput } from './heroInput'
import { runtime } from '../../lib/runtime'
import { ScrollTrigger, gsap, scrollToId } from '../../lib/scroll'
import { sfx } from '../../lib/audio'
import { clamp } from '../../lib/utils'

const HeroScene = lazy(() => import('./HeroScene'))

function Telemetry() {
  const ref = useRef<HTMLDivElement>(null)
  const t = useT()
  const mode = useApp((s) => s.heroMode)
  useEffect(() => {
    let raf = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const el = ref.current
      if (!el) return
      const g = runtime.gl.hero
      const set = (k: string, v: string) => {
        const n = el.querySelector<HTMLElement>(`[data-t="${k}"]`)
        if (n && n.textContent !== v) n.textContent = v
      }
      set('fps', runtime.fps.toFixed(0))
      set('calls', g ? String(g.calls) : '—')
      set('tris', g ? (g.triangles + g.points).toLocaleString('en-US') : '—')
      set('scroll', runtime.heroProgress.toFixed(3))
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div ref={ref} className="mono hidden text-right text-[10.5px] leading-[1.7] text-mute md:block" data-xray="Telemetry">
      <div>
        MODE <span className="text-fg">{t.hero.controls.modes[mode].toUpperCase()}</span>
      </div>
      <div>
        FPS <span data-t="fps" className="text-[var(--accent)] tabular-nums" />
      </div>
      <div>
        DRAW <span data-t="calls" className="text-fg tabular-nums" /> · PRIM <span data-t="tris" className="text-fg tabular-nums" />
      </div>
      <div>
        SCROLL <span data-t="scroll" className="text-fg tabular-nums" />
      </div>
    </div>
  )
}

export function Hero() {
  const t = useT()
  const loaded = useApp((s) => s.loaded)
  const [active, setActive] = useState(true)
  const [failed, setFailed] = useState(false)
  const section = useRef<HTMLElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; sx: number; sy: number; moved: boolean; type: string } | null>(null)

  // run the render loop only while the hero is on screen
  useEffect(() => {
    const el = section.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => {
      setActive(e.isIntersecting)
      if (!e.isIntersecting) delete runtime.gl.hero
    })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // scroll choreography
  useEffect(() => {
    const el = section.current
    if (!el) return
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: el,
        start: 'top top',
        end: 'bottom top',
        onUpdate: (self) => (runtime.heroProgress = self.progress),
      })
      gsap.to('[data-hero-parallax]', {
        yPercent: -35,
        opacity: 0,
        ease: 'none',
        scrollTrigger: { trigger: el, start: 'top top', end: 'bottom 20%', scrub: true },
      })
    }, el)
    return () => ctx.revert()
  }, [])

  const pulse = () => {
    runtime.heroPulseRequest = true
    sfx.blip(5)
  }

  const onDown = (e: RPointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, type: e.pointerType }
    heroInput.dragging = true
    if (e.pointerType === 'mouse') (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const onMove = (e: RPointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    d.x = e.clientX
    d.y = e.clientY
    heroInput.velY = dx * 0.006
    heroInput.rotY += dx * 0.006
    if (d.type === 'mouse') {
      heroInput.velX = dy * 0.004
      heroInput.rotX = clamp(heroInput.rotX + dy * 0.004, -0.9, 0.9)
    }
    if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 6) d.moved = true
  }
  const onUp = () => {
    if (drag.current && !drag.current.moved) pulse()
    drag.current = null
    heroInput.dragging = false
  }
  const onCancel = () => {
    drag.current = null
    heroInput.dragging = false
  }

  return (
    <section ref={section} id="hero" className="relative min-h-[100svh] w-full overflow-hidden md:h-[100svh] md:min-h-[680px]" data-xray="HeroSection">
      <div
        className="absolute inset-x-0 top-0 h-[82svh] md:h-full"
        style={{ touchAction: 'pan-y' }}
        data-cursor="drag"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onCancel}
        data-xray="R3F Canvas · HeroScene"
      >
        <motion.div
          className="absolute inset-0"
          initial={{ opacity: 0, scale: 1.08 }}
          animate={loaded ? { opacity: 1, scale: 1 } : {}}
          transition={{ duration: 2.2, ease: [0.16, 1, 0.3, 1] }}
        >
          {failed ? (
            <div className="absolute inset-0" style={{ background: 'radial-gradient(60% 50% at 60% 45%, color-mix(in srgb, var(--accent) 25%, transparent), transparent 70%)' }} />
          ) : (
            <ErrorBoundary
              fallback={null}
              onError={() => {
                setFailed(true)
                const L = useLoader.getState()
                ;['webgl', 'shaders', 'scene'].forEach((k) => L.done(k))
              }}
            >
              <Suspense fallback={null}>
                <HeroScene active={active} />
              </Suspense>
            </ErrorBoundary>
          )}
        </motion.div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[var(--bg)] to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[var(--bg)]/70 to-transparent" />
      </div>

      <div ref={content} className="container-x pointer-events-none relative z-10 flex min-h-[100svh] flex-col pb-24 pt-20 md:h-full md:min-h-0 md:pb-24 md:pt-28">
        <div className="flex items-start justify-between gap-6" data-hero-parallax>
          <div className="min-w-0">
            <motion.div
              className="tag mb-4 flex items-center gap-2 md:mb-6"
              initial={{ opacity: 0, x: -12 }}
              animate={loaded ? { opacity: 1, x: 0 } : {}}
              transition={{ duration: 0.8, delay: 0.2 }}
            >
              <span className="h-px w-8 bg-[var(--accent)]" /> {t.hero.index}
            </motion.div>
            <KineticText
              as="h1"
              lines={t.hero.title}
              trigger="load"
              ready={loaded}
              delay={0.15}
              scrub={false}
              proximity
              baseWeight={480}
              className="font-display text-[clamp(40px,min(7.4vw,12svh),118px)] leading-[0.94] tracking-[-0.02em] [text-shadow:0_1px_10px_rgb(6_6_8/0.6)] md:[text-shadow:none]"
              lineClassName={(i) => (i === 1 ? 'md:pl-[0.9em]' : i === 2 ? 'text-[var(--accent)]' : '')}
            />
          </div>
          <motion.div initial={{ opacity: 0 }} animate={loaded ? { opacity: 1 } : {}} transition={{ delay: 1.2 }}>
            <Telemetry />
          </motion.div>
        </div>

        <div className="min-h-[46svh] flex-1 md:min-h-4" />

        <div className="grid items-end gap-6 md:grid-cols-12 md:gap-8">
          <motion.div
            className="md:col-span-6 lg:col-span-5"
            initial={{ opacity: 0, y: 30 }}
            animate={loaded ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 1, delay: 0.7, ease: [0.16, 1, 0.3, 1] }}
            data-hero-parallax
          >
            <p className="max-w-xl text-pretty text-[15px] leading-relaxed text-dim [text-shadow:0_1px_18px_rgb(6_6_8/0.9)] md:text-[17px] md:[text-shadow:none]">{t.hero.lead}</p>
            <div className="pointer-events-auto mt-6 flex flex-wrap items-center gap-3">
              <Magnetic>
                <button
                  type="button"
                  onClick={() => {
                    sfx.click()
                    scrollToId('lab')
                  }}
                  className="group flex items-center gap-3 rounded-full bg-fg py-3 pl-5 pr-3 text-[14px] font-semibold text-[var(--bg)] transition-colors hover:bg-[var(--accent)]"
                >
                  {t.hero.cta}
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--bg)] text-fg transition-transform group-hover:rotate-[-45deg]">
                    <ArrowDownRight size={15} />
                  </span>
                </button>
              </Magnetic>
              <Magnetic>
                <button
                  type="button"
                  onClick={() => useApp.getState().setCmdk(true)}
                  className="flex items-center gap-2 rounded-full border border-line-2 px-4 py-3 text-[14px] text-fg backdrop-blur-sm transition-colors hover:border-fg"
                >
                  <Command size={15} /> {t.hero.cta2}
                </button>
              </Magnetic>
            </div>
          </motion.div>
          <motion.div
            className="md:col-span-5 md:col-start-8 lg:col-span-4 lg:col-start-9"
            initial={{ opacity: 0, y: 30 }}
            animate={loaded ? { opacity: 1, y: 0 } : {}}
            transition={{ duration: 1, delay: 0.9, ease: [0.16, 1, 0.3, 1] }}
          >
            <HeroControls onPulse={pulse} />
          </motion.div>
        </div>
      </div>
    </section>
  )
}
