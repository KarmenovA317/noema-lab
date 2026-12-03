import { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'
import { useApp } from '../store/app'
import { useT } from '../i18n'
import { runtime } from '../lib/runtime'

/** X-Ray / Architecture view: grid overlay, crosshair, live render telemetry HUD. */
export function XRay() {
  const xray = useApp((s) => s.xray)
  const toggle = useApp((s) => s.toggleXray)
  const t = useT()
  const hud = useRef<HTMLDivElement>(null)
  const crossX = useRef<HTMLDivElement>(null)
  const crossY = useRef<HTMLDivElement>(null)
  const coord = useRef<HTMLDivElement>(null)

  // Esc leaves X-Ray (unless the command palette is open — it handles Esc itself)
  useEffect(() => {
    if (!xray) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !useApp.getState().cmdk) toggle()
    }
    // capture phase: read the palette state before its own Esc handler closes it
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [xray, toggle])

  useEffect(() => {
    document.documentElement.classList.toggle('xray', xray)
    if (!xray) return
    let raf = 0
    const fields = () => hud.current?.querySelectorAll<HTMLElement>('[data-f]')
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const { x, y } = runtime.pointerPx
      if (crossX.current) crossX.current.style.transform = `translate3d(0, ${y}px, 0)`
      if (crossY.current) crossY.current.style.transform = `translate3d(${x}px, 0, 0)`
      if (coord.current) {
        coord.current.style.transform = `translate3d(${x + 12}px, ${y + 12}px, 0)`
        coord.current.textContent = `x:${Math.round(x)} y:${Math.round(y)}`
      }
      const gl = Object.values(runtime.gl)
      const calls = gl.reduce((a, g) => a + g.calls, 0)
      const tris = gl.reduce((a, g) => a + g.triangles, 0)
      const pts = gl.reduce((a, g) => a + g.points, 0)
      const geos = gl.reduce((a, g) => a + g.geometries, 0)
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
      const values: Record<string, string> = {
        fps: runtime.fps.toFixed(0),
        calls: String(calls),
        tris: tris.toLocaleString('en-US'),
        pts: pts.toLocaleString('en-US'),
        geos: String(geos),
        cursor: `${Math.round(x)}, ${Math.round(y)}`,
        viewport: `${window.innerWidth}×${window.innerHeight}`,
        scroll: `${(runtime.scrollProgress * 100).toFixed(1)}%`,
        section: useApp.getState().activeSection,
        dpr: window.devicePixelRatio.toFixed(2),
        memory: mem ? `${(mem.usedJSHeapSize / 1048576).toFixed(1)} MB` : 'n/a',
      }
      fields()?.forEach((el) => {
        const k = el.dataset.f!
        if (el.textContent !== values[k]) el.textContent = values[k]
      })
      const bar = hud.current?.querySelector<HTMLElement>('[data-fpsbar]')
      if (bar) bar.style.transform = `scaleX(${Math.min(1, runtime.fps / 120).toFixed(3)})`
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [xray])

  const rows: Array<[string, string]> = [
    [t.xray.fps, 'fps'],
    [t.xray.calls, 'calls'],
    [t.xray.tris, 'tris'],
    ['points', 'pts'],
    ['geometries', 'geos'],
    [t.xray.cursor, 'cursor'],
    [t.xray.viewport, 'viewport'],
    [t.xray.scroll, 'scroll'],
    [t.xray.section, 'section'],
    [t.xray.dpr, 'dpr'],
    [t.xray.memory, 'memory'],
  ]

  return (
    <AnimatePresence>
      {xray && (
        <motion.div
          key="xray"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="pointer-events-none fixed inset-0 z-[120]"
        >
          {/* 12 column grid */}
          <div className="container-x absolute inset-0 grid h-full grid-cols-4 gap-4 md:grid-cols-12 md:gap-8">
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className={i >= 4 ? 'hidden md:block' : ''}
                style={{
                  background: 'color-mix(in srgb, var(--accent) 5%, transparent)',
                  borderInline: '1px solid color-mix(in srgb, var(--accent) 22%, transparent)',
                }}
              />
            ))}
          </div>
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: 'linear-gradient(to bottom, color-mix(in srgb, var(--accent) 10%, transparent) 1px, transparent 1px)',
              backgroundSize: '100% 8px',
              opacity: 0.35,
            }}
          />
          {/* crosshair */}
          <div ref={crossX} className="absolute left-0 top-0 h-px w-full bg-[var(--accent)] opacity-50" />
          <div ref={crossY} className="absolute left-0 top-0 h-full w-px bg-[var(--accent)] opacity-50" />
          <div ref={coord} className="mono absolute left-0 top-0 rounded bg-[var(--accent)] px-1.5 py-0.5 text-[10px] text-[var(--accent-ink)]" />

          {/* HUD */}
          <div
            ref={hud}
            className="pointer-events-auto absolute left-3 top-20 w-[230px] rounded-xl border border-[var(--accent)] bg-black/80 p-3 backdrop-blur-md sm:left-5"
            data-lenis-prevent
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="mono text-[10px] tracking-[0.12em] text-[var(--accent)]">{t.xray.title}</span>
              <button type="button" onClick={toggle} aria-label={t.xray.exit} className="grid h-5 w-5 place-items-center rounded text-[var(--accent)] hover:bg-white/10">
                <X size={12} />
              </button>
            </div>
            <div className="mb-2 h-1 overflow-hidden rounded bg-white/10">
              <div data-fpsbar className="h-full origin-left bg-[var(--accent)]" />
            </div>
            <dl className="mono grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[10.5px]">
              {rows.map(([label, key]) => (
                <div key={key} className="contents">
                  <dt className="text-mute">{label}</dt>
                  <dd data-f={key} className="text-right tabular-nums text-fg" />
                </div>
              ))}
            </dl>
            <div className="mono mt-2 border-t border-white/10 pt-2 text-[9.5px] text-mute">{t.xray.grid}</div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
