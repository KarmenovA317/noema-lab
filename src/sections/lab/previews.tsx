import { useEffect, useRef, useState } from 'react'
import { useT } from '../../i18n'
import { runtime } from '../../lib/runtime'

function useInView<T extends Element>() {
  const ref = useRef<T>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin: '80px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return [ref, inView] as const
}

const accent = () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#d4ff3a'

/** 2D-canvas point sphere with perspective projection — cheap, no extra WebGL context. */
export function SpherePreview() {
  const [wrap, inView] = useInView<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = canvas.current
    const w = wrap.current
    if (!c || !w || !inView) return
    const ctx = c.getContext('2d')!
    const N = 900
    const pts: Array<[number, number, number]> = []
    const golden = Math.PI * (3 - Math.sqrt(5))
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2
      const r = Math.sqrt(1 - y * y)
      const th = golden * i
      pts.push([Math.cos(th) * r, y, Math.sin(th) * r])
    }
    let raf = 0
    let col = accent()
    let frame = 0
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      c.width = w.clientWidth * dpr
      c.height = w.clientHeight * dpr
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(w)
    const loop = (time: number) => {
      raf = requestAnimationFrame(loop)
      if (++frame % 30 === 0) col = accent()
      const W = c.width
      const H = c.height
      ctx.clearRect(0, 0, W, H)
      const t = time * 0.00035
      const R = Math.min(W, H) * 0.36
      const mx = runtime.pointer.x * 0.6
      const my = runtime.pointer.y * 0.4
      const cy = Math.cos(t + mx)
      const sy = Math.sin(t + mx)
      const cx = Math.cos(0.4 + my)
      const sx = Math.sin(0.4 + my)
      ctx.fillStyle = col
      for (let i = 0; i < N; i++) {
        let [x, y, z] = pts[i]
        const wob = 1 + 0.12 * Math.sin(y * 6 + time * 0.002) * Math.cos(x * 5 + time * 0.0015)
        x *= wob
        y *= wob
        z *= wob
        const x1 = x * cy - z * sy
        const z1 = x * sy + z * cy
        const y1 = y * cx - z1 * sx
        const z2 = y * sx + z1 * cx
        const p = 2.6 / (2.6 + z2)
        const a = Math.max(0.06, (1 - z2) * 0.5)
        ctx.globalAlpha = a
        const s = (z2 < 0 ? 2.2 : 1.2) * p * (W / 400)
        ctx.fillRect(W / 2 + x1 * R * p - s / 2, H / 2 + y1 * R * p - s / 2, s, s)
      }
      ctx.globalAlpha = 1
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [inView, wrap])
  return (
    <div ref={wrap} className="absolute inset-0">
      <canvas ref={canvas} className="h-full w-full" />
    </div>
  )
}

/** Self-typing agent trace. */
export function TerminalPreview() {
  const t = useT()
  const [wrap, inView] = useInView<HTMLDivElement>()
  const [shown, setShown] = useState<string[]>([])
  const [cur, setCur] = useState('')
  useEffect(() => {
    if (!inView) return
    const lines = t.lab.terminal
    let li = 0
    let ci = 0
    let acc: string[] = []
    setShown([])
    setCur('')
    const id = window.setInterval(() => {
      const line = lines[li]
      if (ci <= line.length) {
        setCur(line.slice(0, ci))
        ci += 2
      } else {
        acc = [...acc, line].slice(-5)
        setShown(acc)
        setCur('')
        li = (li + 1) % lines.length
        ci = 0
        if (li === 0) acc = []
      }
    }, 38)
    return () => window.clearInterval(id)
  }, [inView, t])
  return (
    <div ref={wrap} className="mono h-full overflow-hidden rounded-xl border border-line bg-black/40 p-3 text-[11px] leading-[1.7]">
      {shown.map((l, i) => (
        <div key={i} className={l.includes('✓') ? 'text-dim' : l.includes('HOT') ? 'text-[var(--accent)]' : 'text-fg'}>
          {l}
        </div>
      ))}
      <div className="caret text-fg">{cur}</div>
    </div>
  )
}

/** Event flow with SMIL-animated packets. */
export function FlowPreview() {
  const paths = ['M30 60 C 90 60, 110 30, 170 30', 'M30 60 C 90 60, 110 90, 170 90', 'M190 30 C 230 30, 240 60, 290 60', 'M190 90 C 230 90, 240 60, 290 60']
  return (
    <svg viewBox="0 0 320 120" className="h-full w-full" aria-hidden>
      {paths.map((d, i) => (
        <g key={i}>
          <path d={d} fill="none" stroke="var(--line-2)" strokeWidth="1.2" />
          <path d={d} fill="none" stroke="var(--accent)" strokeWidth="1.2" strokeDasharray="4 8" style={{ animation: `dash 1.2s linear infinite` }} opacity="0.7" />
          <circle r="3" fill="var(--accent)">
            <animateMotion dur={`${1.6 + i * 0.3}s`} repeatCount="indefinite" path={d} begin={`${i * 0.4}s`} />
          </circle>
        </g>
      ))}
      {[
        [20, 60],
        [180, 30],
        [180, 90],
        [300, 60],
      ].map(([x, y], i) => (
        <g key={i}>
          <rect x={x - 12} y={y - 12} width="24" height="24" rx="7" fill="var(--bg-2)" stroke="var(--line-2)" />
          <circle cx={x} cy={y} r="3.5" fill={i === 3 ? 'var(--accent)' : 'var(--fg-dim)'} />
        </g>
      ))}
    </svg>
  )
}

/** Mini dashboard: bars + self-drawing sparkline. */
export function DataPreview() {
  const bars = [0.42, 0.58, 0.36, 0.72, 0.64, 0.88, 0.7, 0.95, 0.82]
  return (
    <div className="relative flex h-full items-end gap-1.5">
      {bars.map((b, i) => (
        <div
          key={i}
          className="flex-1 origin-bottom rounded-t-[4px]"
          style={{
            height: `${b * 100}%`,
            background: i === bars.length - 2 ? 'var(--accent)' : 'color-mix(in srgb, var(--fg) 14%, transparent)',
            animation: `bar-breathe ${2.4 + (i % 3) * 0.5}s ease-in-out ${i * 0.12}s infinite alternate`,
          }}
        />
      ))}
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
        <path d="M0 34 L12 30 L25 31 L37 22 L50 24 L62 14 L75 17 L87 7 L100 9" fill="none" stroke="var(--accent-2)" strokeWidth="1.4" vectorEffect="non-scaling-stroke" strokeDasharray="200" style={{ animation: 'draw 3.2s ease-in-out infinite alternate' }} />
      </svg>
      <style>{`@keyframes bar-breathe{from{transform:scaleY(.82)}to{transform:scaleY(1)}}@keyframes draw{from{stroke-dashoffset:200}to{stroke-dashoffset:0}}`}</style>
    </div>
  )
}

/** Isometric exploded module. */
export function SpatialPreview() {
  const layer = (y: number, i: number) => (
    <g key={i} style={{ animation: `iso-float 3s ease-in-out ${i * 0.18}s infinite alternate` }}>
      <path d={`M80 ${y} L130 ${y + 25} L80 ${y + 50} L30 ${y + 25} Z`} fill={i === 1 ? 'color-mix(in srgb, var(--accent) 22%, transparent)' : 'rgba(255,255,255,.03)'} stroke={i === 1 ? 'var(--accent)' : 'var(--line-2)'} strokeWidth="1" />
    </g>
  )
  return (
    <svg viewBox="0 0 160 130" className="h-full w-full" aria-hidden>
      {[10, 38, 66].map((y, i) => layer(y, i))}
      <line x1="80" y1="60" x2="80" y2="88" stroke="var(--accent)" strokeDasharray="2 3" />
      <text x="134" y="40" fill="var(--fg-mute)" fontSize="7" fontFamily="var(--font-mono)">W 1800</text>
      <text x="134" y="52" fill="var(--fg-mute)" fontSize="7" fontFamily="var(--font-mono)">H 2100</text>
      <style>{`@keyframes iso-float{from{transform:translateY(-4px)}to{transform:translateY(4px)}}`}</style>
    </svg>
  )
}

/** Live FPS gauge from the global telemetry loop. */
export function PerfPreview() {
  const t = useT()
  const num = useRef<HTMLSpanElement>(null)
  const arc = useRef<SVGCircleElement>(null)
  useEffect(() => {
    let raf = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const f = Math.round(runtime.fps)
      if (num.current && num.current.textContent !== String(f)) num.current.textContent = String(f)
      if (arc.current) arc.current.style.strokeDashoffset = String(251 * (1 - Math.min(1, runtime.fps / 120)))
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div className="flex h-full items-center gap-5">
      <div className="relative h-24 w-24 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r="40" fill="none" stroke="var(--line)" strokeWidth="6" />
          <circle ref={arc} cx="50" cy="50" r="40" fill="none" stroke="var(--accent)" strokeWidth="6" strokeLinecap="round" strokeDasharray="251" strokeDashoffset="125" style={{ transition: 'stroke-dashoffset .3s' }} />
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <span ref={num} className="font-display block text-2xl leading-none tabular-nums">60</span>
            <span className="mono text-[9px] uppercase text-mute">{t.lab.fpsLabel}</span>
          </div>
        </div>
      </div>
      <div className="mono grid gap-1.5 text-[10.5px] text-dim">
        {[
          ['LCP', '0.9s'],
          ['CLS', '0.00'],
          ['INP', '38ms'],
          ['DPR', 'adaptive'],
        ].map(([k, v]) => (
          <div key={k} className="flex gap-3">
            <span className="w-8 text-mute">{k}</span>
            <span className="text-fg">{v}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
