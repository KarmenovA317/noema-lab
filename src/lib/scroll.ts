import Lenis from 'lenis'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { runtime } from './runtime'
import { prefersReducedMotion } from './utils'

gsap.registerPlugin(ScrollTrigger)

let lenis: Lenis | null = null

export function initScroll() {
  if (lenis) return lenis
  lenis = new Lenis({
    lerp: prefersReducedMotion() ? 1 : 0.095,
    smoothWheel: !prefersReducedMotion(),
    wheelMultiplier: 1,
    syncTouch: false,
  })
  lenis.on('scroll', (l: Lenis) => {
    runtime.scrollVelocity = l.velocity
    runtime.scrollProgress = l.progress || 0
    ScrollTrigger.update()
  })
  gsap.ticker.add((time) => lenis?.raf(time * 1000))
  gsap.ticker.lagSmoothing(0)
  return lenis
}

export const getLenis = () => lenis

export function scrollToId(id: string, immediate = false) {
  const el = document.getElementById(id)
  if (!el) return
  if (lenis) {
    lenis.scrollTo(el, { offset: id === 'hero' ? -1000 : 0, duration: immediate ? 0 : 1.6, immediate, easing: (t) => 1 - Math.pow(1 - t, 4) })
  } else {
    el.scrollIntoView({ behavior: immediate ? 'auto' : 'smooth' })
  }
}

export function lockScroll(lock: boolean) {
  if (!lenis) return
  if (lock) lenis.stop()
  else lenis.start()
}

export { gsap, ScrollTrigger }
