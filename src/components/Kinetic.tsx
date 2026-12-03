import { useEffect, useLayoutEffect, useRef, type ReactNode, type ElementType } from 'react'
import { motion } from 'framer-motion'
import { gsap } from '../lib/scroll'
import { runtime } from '../lib/runtime'
import { cx, isTouch, pad, prefersReducedMotion } from '../lib/utils'

interface KineticProps {
  lines: string[]
  as?: ElementType
  className?: string
  lineClassName?: (i: number) => string
  trigger?: 'load' | 'scroll'
  delay?: number
  /** variable-font weight follows the cursor */
  proximity?: boolean
  /** weight/tracking scrubbed by scroll position */
  scrub?: boolean
  ready?: boolean
  baseWeight?: number
}

/**
 * Kinetic typography: splits lines → words → chars (React-owned DOM, so language
 * switching re-renders cleanly), reveals chars through line masks and morphs the
 * variable-font weight with scroll and cursor proximity.
 */
export function KineticText({
  lines,
  as: Tag = 'h2',
  className,
  lineClassName,
  trigger = 'scroll',
  delay = 0,
  proximity = false,
  scrub = true,
  ready = true,
  baseWeight = 520,
}: KineticProps) {
  const ref = useRef<HTMLElement>(null)
  const key = lines.join('|')

  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !ready) return
    const chars = el.querySelectorAll('.k-char')
    if (prefersReducedMotion()) return
    const ctx = gsap.context(() => {
      gsap.set(chars, { yPercent: 118, rotate: 7, opacity: 0 })
      const anim = {
        yPercent: 0,
        rotate: 0,
        opacity: 1,
        duration: 1.15,
        ease: 'expo.out',
        stagger: { each: 0.016 },
        delay,
      }
      if (trigger === 'load') gsap.to(chars, anim)
      else gsap.to(chars, { ...anim, scrollTrigger: { trigger: el, start: 'top 90%', once: true } })
      if (scrub) {
        gsap.fromTo(
          el,
          { '--wght': 260, '--track': '0.02em' },
          {
            '--wght': 640,
            '--track': '-0.03em',
            ease: 'none',
            scrollTrigger: { trigger: el, start: 'top bottom', end: 'center 38%', scrub: 0.7 },
          },
        )
      }
    }, el)
    return () => ctx.revert()
  }, [key, ready, trigger, delay, scrub])

  useEffect(() => {
    const el = ref.current
    if (!el || !proximity || isTouch()) return
    const chars = Array.from(el.querySelectorAll<HTMLElement>('.k-char'))
    const weights = chars.map(() => baseWeight)
    let raf = 0
    let inView = true
    const io = new IntersectionObserver(([e]) => (inView = e.isIntersecting))
    io.observe(el)
    const loop = () => {
      raf = requestAnimationFrame(loop)
      if (!inView) return
      const { x, y } = runtime.pointerPx
      const rects = chars.map((c) => c.getBoundingClientRect())
      for (let i = 0; i < chars.length; i++) {
        const r = rects[i]
        const d = Math.hypot(r.left + r.width / 2 - x, r.top + r.height / 2 - y)
        const f = Math.max(0, 1 - d / 280)
        const target = baseWeight + (900 - baseWeight) * f * f - (1 - f) * 0
        const w = weights[i] + (target - weights[i]) * 0.14
        if (Math.abs(w - weights[i]) > 0.5) {
          weights[i] = w
          chars[i].style.fontVariationSettings = `'wght' ${w.toFixed(0)}`
        }
      }
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      chars.forEach((c) => (c.style.fontVariationSettings = ''))
    }
  }, [key, proximity, baseWeight])

  return (
    <Tag
      ref={ref}
      key={key}
      className={cx('relative', className)}
      style={{
        fontVariationSettings: scrub ? `'wght' var(--wght, ${baseWeight})` : `'wght' ${baseWeight}`,
        letterSpacing: scrub ? 'var(--track, -0.02em)' : undefined,
      }}
      aria-label={lines.join(' ')}
    >
      {lines.map((line, li) => (
        <span key={li} className={cx('k-line', lineClassName?.(li))} aria-hidden>
          {line.split(' ').map((word, wi, arr) => (
            <span key={wi} className="k-word">
              {Array.from(word).map((ch, ci) => (
                <span key={ci} className="k-char">
                  {ch}
                </span>
              ))}
              {wi < arr.length - 1 ? ' ' : ''}
            </span>
          ))}
        </span>
      ))}
    </Tag>
  )
}

export function Reveal({ children, delay = 0, className, y = 26 }: { children: ReactNode; delay?: number; className?: string; y?: number }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -8% 0px' }}
      transition={{ duration: 0.9, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  )
}

export function SectionHeader({ index, tag, title, lead }: { index: number; tag: string; title: string; lead: string }) {
  return (
    <div className="relative grid gap-5 md:grid-cols-12 md:gap-8" data-xray="SectionHeader">
      <div className="flex items-center gap-4 md:col-span-3 md:flex-col md:items-start md:gap-3 md:pt-3">
        <span className="mono text-sm text-[var(--accent)]">
          {pad(index)}
          <span className="text-mute">/07</span>
        </span>
        <span className="tag">{tag}</span>
      </div>
      <div className="md:col-span-9">
        <KineticText
          as="h2"
          lines={[title]}
          className="font-display text-balance text-[clamp(30px,5.4vw,80px)] leading-[1.02]"
        />
        <Reveal delay={0.1}>
          <p className="mt-5 max-w-2xl text-pretty text-[15px] leading-relaxed text-dim md:mt-7 md:text-lg">{lead}</p>
        </Reveal>
      </div>
    </div>
  )
}
