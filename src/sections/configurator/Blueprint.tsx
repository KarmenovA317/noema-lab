import { useEffect, useMemo, useRef, useState } from 'react'
import { useT } from '../../i18n'
import { LEG_H, MATERIALS, layout, type Config } from './model'

interface Size {
  w: number
  h: number
}

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, setSize] = useState<Size>({ w: 600, h: 300 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, size] as const
}

/** horizontal dimension line with architectural ticks */
function DimH({ x1, x2, y, label, k, ext = 0, small = false }: { x1: number; x2: number; y: number; label: string; k: number; ext?: number; small?: boolean }) {
  const tick = 5 / k
  const fs = (small ? 9 : 10.5) / k
  return (
    <g className="bp-dim">
      {ext !== 0 && (
        <>
          <line x1={x1} y1={y - ext} x2={x1} y2={y + Math.sign(ext) * 4 / k} />
          <line x1={x2} y1={y - ext} x2={x2} y2={y + Math.sign(ext) * 4 / k} />
        </>
      )}
      <line x1={x1} y1={y} x2={x2} y2={y} />
      <line x1={x1 - tick} y1={y + tick} x2={x1 + tick} y2={y - tick} className="bp-tick" />
      <line x1={x2 - tick} y1={y + tick} x2={x2 + tick} y2={y - tick} className="bp-tick" />
      <text x={(x1 + x2) / 2} y={y - 4 / k} fontSize={fs} textAnchor="middle" className="bp-text">
        {label}
      </text>
    </g>
  )
}

function DimV({ y1, y2, x, label, k, ext = 0 }: { y1: number; y2: number; x: number; label: string; k: number; ext?: number }) {
  const tick = 5 / k
  const fs = 10.5 / k
  const cy = (y1 + y2) / 2
  return (
    <g className="bp-dim">
      {ext !== 0 && (
        <>
          <line x1={x + ext} y1={y1} x2={x - Math.sign(ext) * 4 / k} y2={y1} />
          <line x1={x + ext} y1={y2} x2={x - Math.sign(ext) * 4 / k} y2={y2} />
        </>
      )}
      <line x1={x} y1={y1} x2={x} y2={y2} />
      <line x1={x - tick} y1={y1 + tick} x2={x + tick} y2={y1 - tick} className="bp-tick" />
      <line x1={x - tick} y1={y2 + tick} x2={x + tick} y2={y2 - tick} className="bp-tick" />
      <text x={x - 5 / k} y={cy} fontSize={fs} textAnchor="middle" transform={`rotate(-90 ${x - 5 / k} ${cy})`} className="bp-text">
        {label}
      </text>
    </g>
  )
}

const SCALES = [5, 10, 20, 25, 50, 100]

/**
 * Live engineering drawing (front + side views) rebuilt from the same parametric
 * layout as the 3D model. Units are millimetres; text and strokes are compensated
 * for the current zoom so they stay crisp at any panel size.
 */
export function Blueprint({ cfg, compact = false }: { cfg: Config; compact?: boolean }) {
  const t = useT()
  const [ref, size] = useSize<HTMLDivElement>()
  const m = MATERIALS[cfg.material]
  const T = m.t
  const W = cfg.width
  const H = cfg.height
  const D = cfg.depth
  const legH = cfg.options.legs ? LEG_H : 0

  const parts = useMemo(() => layout({ ...cfg, t: T }), [cfg, T])

  // fit: px paddings around (W + D) × H
  const padL = 46
  const padR = 18
  const gap = 70
  const padT = 34
  const padB = compact ? 50 : 58
  const kw = (size.w - padL - padR - gap) / (W + D)
  const kh = (size.h - padT - padB) / H
  const k = Math.max(0.01, Math.min(kw, kh))
  const vbW = size.w / k
  const vbH = size.h / k
  const drawingW = W + D + (padL + padR + gap) / k
  const ox = (vbW - drawingW) / 2 + padL / k
  const oy = padT / k
  // y in drawing: floor at oy + H, y up
  const Y = (y: number) => oy + H - y
  const fx = (x: number) => ox + W / 2 + x
  const sx0 = ox + W + gap / k
  const sz = (z: number) => sx0 + D / 2 - z

  // nearest standard scale for an A3 sheet (420mm wide drawing area ~ 380mm)
  const ratio = (W + D + 400) / 380
  const scale = SCALES.find((s) => s >= ratio) ?? 100

  const secW = (W - 2 * T - (cfg.sections - 1) * T) / cfg.sections
  const cH = H - legH
  const innerH = cH - 2 * T
  const shelfGap = (innerH - cfg.shelves * T) / (cfg.shelves + 1)

  const hash = `${W}-${H}-${D}-${cfg.sections}-${cfg.shelves}-${cfg.material}-${Object.values(cfg.options).join('')}`

  return (
    <div ref={ref} className="relative h-full w-full overflow-hidden">
      <svg
        id="blueprint-svg"
        viewBox={`0 0 ${vbW} ${vbH}`}
        className="absolute inset-0 h-full w-full"
        role="img"
        aria-label={`${t.config.bp.front} ${W}×${H}×${D} mm`}
      >
        <defs>
          <pattern id="bp-grid-minor" width={10 / k} height={10 / k} patternUnits="userSpaceOnUse">
            <path d={`M ${10 / k} 0 L 0 0 0 ${10 / k}`} fill="none" stroke="var(--bp-grid, rgba(236,235,230,.05))" strokeWidth={0.6 / k} />
          </pattern>
          <pattern id="bp-grid-major" width={50 / k} height={50 / k} patternUnits="userSpaceOnUse">
            <rect width={50 / k} height={50 / k} fill="url(#bp-grid-minor)" />
            <path d={`M ${50 / k} 0 L 0 0 0 ${50 / k}`} fill="none" stroke="var(--bp-grid-major, rgba(236,235,230,.09))" strokeWidth={0.8 / k} />
          </pattern>
          <style>{`
            .bp-line{fill:none;stroke:var(--bp-ink,#ecebe6);stroke-width:${1.25 / k};vector-effect:none}
            .bp-thin{fill:none;stroke:var(--bp-ink-dim,rgba(236,235,230,.55));stroke-width:${0.8 / k}}
            .bp-fill{fill:var(--bp-fill,rgba(236,235,230,.06));stroke:var(--bp-ink,#ecebe6);stroke-width:${1 / k}}
            .bp-accent{fill:none;stroke:var(--accent);stroke-width:${1.6 / k}}
            .bp-hidden{fill:none;stroke:var(--bp-ink-dim,rgba(236,235,230,.45));stroke-width:${0.8 / k};stroke-dasharray:${5 / k} ${4 / k}}
            .bp-dim line{stroke:var(--accent);stroke-width:${0.8 / k}}
            .bp-dim .bp-tick{stroke-width:${1.3 / k}}
            .bp-text{fill:var(--bp-text,#ecebe6);font-family:var(--font-mono),monospace;letter-spacing:.02em}
            .bp-label{fill:var(--bp-text-dim,rgba(236,235,230,.5));font-family:var(--font-mono),monospace;letter-spacing:.12em}
          `}</style>
        </defs>
        <rect x="0" y="0" width={vbW} height={vbH} fill="url(#bp-grid-major)" />

        {/* ---------------- FRONT VIEW ---------------- */}
        <g>
          {parts.map((p, i) => {
            const x = fx(p.x - p.w / 2)
            const y = Y(p.y + p.h / 2)
            if (p.kind === 'back') return null
            if (p.kind === 'door')
              return (
                <g key={i}>
                  <rect x={x} y={y} width={p.w} height={p.h} className="bp-thin" />
                  <polyline points={`${x + p.w},${y} ${x},${y + p.h / 2} ${x + p.w},${y + p.h}`} className="bp-hidden" />
                </g>
              )
            if (p.kind === 'led') return <line key={i} x1={x} y1={y + p.h} x2={x + p.w} y2={y + p.h} className="bp-accent" />
            if (p.kind === 'leg') {
              if (p.z < 0) return null
              return <rect key={i} x={x} y={y} width={p.w} height={p.h} className="bp-fill" />
            }
            return <rect key={i} x={x} y={y} width={p.w} height={p.h} className="bp-fill" />
          })}
          <rect x={fx(-W / 2)} y={Y(H)} width={W} height={cH} className="bp-line" />
          {/* centre line */}
          <line x1={fx(0)} y1={Y(H) - 14 / k} x2={fx(0)} y2={Y(0) + 6 / k} stroke="var(--accent)" strokeWidth={0.6 / k} strokeDasharray={`${12 / k} ${3 / k} ${2 / k} ${3 / k}`} opacity="0.6" />
          {/* floor */}
          <line x1={fx(-W / 2) - 20 / k} y1={Y(0)} x2={fx(W / 2) + 20 / k} y2={Y(0)} className="bp-thin" />
          {/* overall width */}
          <DimH x1={fx(-W / 2)} x2={fx(W / 2)} y={Y(H) - 16 / k} label={`${Math.round(W)}`} k={k} ext={14 / k} />
          {/* overall height */}
          <DimV y1={Y(H)} y2={Y(0)} x={fx(-W / 2) - 22 / k} label={`${Math.round(H)}`} k={k} ext={-20 / k} />
          {/* section chain */}
          {!compact &&
            Array.from({ length: cfg.sections }).map((_, i) => {
              const x1 = fx(-W / 2 + T + i * (secW + T))
              return <DimH key={i} x1={x1} x2={x1 + secW} y={Y(0) + 18 / k} label={`${Math.round(secW)}`} k={k} small />
            })}
          {/* shelf pitch on the last section */}
          {cfg.shelves > 0 && (
            <DimV
              y1={Y(legH + T + shelfGap + T)}
              y2={Y(legH + T)}
              x={fx(W / 2) + 12 / k}
              label={`${Math.round(shelfGap)}`}
              k={k}
            />
          )}
          <text x={fx(-W / 2)} y={Y(0) + (compact ? 22 : 40) / k} fontSize={9.5 / k} className="bp-label">
            {t.config.bp.front} · 1:{scale}
          </text>
        </g>

        {/* ---------------- SIDE VIEW ---------------- */}
        <g>
          <rect x={sz(D / 2)} y={Y(H)} width={D} height={cH} className="bp-fill" />
          {cfg.options.back && <rect x={sz(-D / 2)} y={Y(H)} width={6} height={cH} className="bp-line" />}
          {cfg.options.doors && <rect x={sz(D / 2 + 8)} y={Y(H - 2)} width={6} height={cH - 4} className="bp-thin" />}
          {Array.from({ length: cfg.shelves }).map((_, j) => {
            const y = legH + T + ((j + 1) * innerH) / (cfg.shelves + 1)
            return <line key={j} x1={sz(D / 2 - 10)} y1={Y(y)} x2={sz(-D / 2 + 8)} y2={Y(y)} className="bp-hidden" />
          })}
          {cfg.options.legs && (
            <>
              <rect x={sz(D / 2 - 26)} y={Y(legH)} width={28} height={legH} className="bp-fill" />
              <rect x={sz(-D / 2 + 54)} y={Y(legH)} width={28} height={legH} className="bp-fill" />
            </>
          )}
          <line x1={sz(D / 2) - 14 / k} y1={Y(0)} x2={sz(-D / 2) + 14 / k} y2={Y(0)} className="bp-thin" />
          <DimH x1={sz(D / 2)} x2={sz(-D / 2)} y={Y(H) - 16 / k} label={`${Math.round(D)}`} k={k} ext={14 / k} />
          {legH > 0 && <DimV y1={Y(legH)} y2={Y(0)} x={sz(-D / 2) + 14 / k} label={`${legH}`} k={k} />}
          <text x={sz(D / 2)} y={Y(0) + (compact ? 22 : 40) / k} fontSize={9.5 / k} className="bp-label">
            {t.config.bp.side}
          </text>
        </g>
      </svg>
      {/* scan sweep on every change */}
      <div key={hash} className="pointer-events-none absolute inset-y-0 left-0 w-full" style={{ animation: 'bp-scan 0.9s cubic-bezier(.2,.8,.2,1) forwards' }}>
        <div className="h-full w-px bg-[var(--accent)] shadow-[0_0_18px_var(--accent)]" />
      </div>
      <style>{`@keyframes bp-scan{from{transform:translateX(0);opacity:1}to{transform:translateX(${size.w}px);opacity:0}}`}</style>
    </div>
  )
}
