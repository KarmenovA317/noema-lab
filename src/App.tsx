import { useEffect } from 'react'
import { PALETTES, SECTIONS, useApp } from './store/app'
import { useLoader } from './store/loader'
import { initScroll, lockScroll, ScrollTrigger } from './lib/scroll'
import { runtime } from './lib/runtime'
import { Preloader } from './components/Preloader'
import { Cursor } from './components/Cursor'
import { Header } from './components/Header'
import { Dock } from './components/Dock'
import { CommandPalette } from './components/CommandPalette'
import { XRay } from './components/XRay'
import { Hero } from './sections/hero/Hero'
import { Lab } from './sections/lab/Lab'
import { Configurator } from './sections/configurator/Configurator'
import { Pipeline } from './sections/pipeline/Pipeline'
import { Analytics } from './sections/analytics/Analytics'
import { Architect } from './sections/architect/Architect'
import { Contact } from './sections/contact/Contact'

const FONTS = ['Unbounded Variable', 'Manrope Variable', 'JetBrains Mono Variable']

function useBoot() {
  // fonts — real loading progress (latin + cyrillic subsets)
  useEffect(() => {
    const L = useLoader.getState()
    let done = 0
    Promise.all(
      FONTS.map((f) =>
        document.fonts
          .load(`500 1em "${f}"`, 'AaZz09ЖжЯя')
          .catch(() => [])
          .finally(() => {
            done++
            L.update('fonts', done / FONTS.length)
          }),
      ),
    ).then(() => {
      L.done('fonts')
      ScrollTrigger.refresh()
    })
    L.done('audio')
    requestAnimationFrame(() => L.done('dom'))
  }, [])

  // smooth scroll (locked until the preloader leaves)
  useEffect(() => {
    initScroll()
    lockScroll(true)
    window.scrollTo(0, 0)
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
  }, [])
  const loaded = useApp((s) => s.loaded)
  useEffect(() => {
    if (loaded) {
      lockScroll(false)
      ScrollTrigger.refresh()
    }
  }, [loaded])

  // pointer + fps telemetry
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      runtime.pointerPx.x = e.clientX
      runtime.pointerPx.y = e.clientY
      runtime.pointer.x = (e.clientX / window.innerWidth) * 2 - 1
      runtime.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1)
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    let raf = 0
    let last = performance.now()
    let frames = 0
    let acc = 0
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      frames++
      acc += now - last
      last = now
      if (acc >= 500) {
        runtime.fps = (frames * 1000) / acc
        frames = 0
        acc = 0
      }
    }
    raf = requestAnimationFrame(loop)
    return () => {
      window.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(raf)
    }
  }, [])

  // theme palette → CSS variables
  const palette = useApp((s) => s.palette)
  useEffect(() => {
    const p = PALETTES[palette]
    const root = document.documentElement.style
    root.setProperty('--accent', p.accent)
    root.setProperty('--accent-2', p.accent2)
    root.setProperty('--chart-a', p.chart[0])
    root.setProperty('--chart-b', p.chart[1])
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', '#060608')
  }, [palette])

  const lang = useApp((s) => s.lang)
  useEffect(() => {
    document.documentElement.lang = lang
    document.title = lang === 'ru' ? 'NOEMA — Лаборатория пространственного интеллекта' : 'NOEMA — Spatial Intelligence Lab'
    // headings re-split on language change → recompute trigger positions
    requestAnimationFrame(() => ScrollTrigger.refresh())
  }, [lang])

  // active section tracking for the dock
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) useApp.getState().setActiveSection(e.target.id as (typeof SECTIONS)[number])
        })
      },
      { rootMargin: '-45% 0px -50% 0px' },
    )
    SECTIONS.forEach((id) => {
      const el = document.getElementById(id)
      if (el) io.observe(el)
    })
    return () => io.disconnect()
  }, [])
}

export default function App() {
  useBoot()
  return (
    <>
      <Preloader />
      <Cursor />
      <Header />
      <main className="relative">
        <Hero />
        <Lab />
        <Configurator />
        <Pipeline />
        <Analytics />
        <Architect />
        <Contact />
      </main>
      <Dock />
      <CommandPalette />
      <XRay />
      <div className="grain" aria-hidden />
    </>
  )
}
