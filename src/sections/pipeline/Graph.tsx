import { useEffect, useMemo, useRef } from 'react'
import { BarChart3, Bot, Database, FileCog, GitBranch, Send, Webhook, Zap, type LucideIcon } from 'lucide-react'
import type { FlowEdge, FlowNode, NodeType } from './scenarios'
import type { NodeStatus, PipelineSim } from './sim'
import { cx } from '../../lib/utils'

const ICONS: Record<NodeType, LucideIcon> = {
  trigger: Webhook,
  parser: FileCog,
  ai: Bot,
  kb: Database,
  logic: GitBranch,
  action: Zap,
  output: Send,
  analytics: BarChart3,
}

interface Layout {
  w: number
  h: number
  nw: number
  nh: number
  pos: Map<string, { x: number; y: number }>
}

export function computeLayout(nodes: FlowNode[], vertical: boolean): Layout {
  const maxCol = Math.max(...nodes.map((n) => n.col))
  const pos = new Map<string, { x: number; y: number }>()
  if (vertical) {
    const colH = 112
    nodes.forEach((n) => pos.set(n.id, { x: 210 + n.row * 136, y: 46 + n.col * colH }))
    return { w: 420, h: 92 + maxCol * colH, nw: 126, nh: 54, pos }
  }
  const W = 1300
  const padX = 92
  const colW = (W - padX * 2) / maxCol
  nodes.forEach((n) => pos.set(n.id, { x: padX + n.col * colW, y: 220 + n.row * 132 }))
  return { w: W, h: 440, nw: 152, nh: 58, pos }
}

function edgePath(a: { x: number; y: number }, b: { x: number; y: number }, L: Layout, vertical: boolean) {
  if (vertical) {
    const y1 = a.y + L.nh / 2
    const y2 = b.y - L.nh / 2
    const m = (y2 - y1) / 2
    return `M ${a.x} ${y1} C ${a.x} ${y1 + m}, ${b.x} ${y2 - m}, ${b.x} ${y2}`
  }
  const x1 = a.x + L.nw / 2
  const x2 = b.x - L.nw / 2
  const m = (x2 - x1) / 2
  return `M ${x1} ${a.y} C ${x1 + m} ${a.y}, ${x2 - m} ${b.y}, ${x2} ${b.y}`
}

interface Props {
  nodes: FlowNode[]
  edges: FlowEdge[]
  status: Record<string, NodeStatus>
  selected: string | null
  onSelect: (id: string) => void
  simRef: React.RefObject<PipelineSim | null>
  vertical: boolean
  lang: 'ru' | 'en'
  typeLabels: Record<NodeType, string>
}

const SVGNS = 'http://www.w3.org/2000/svg'

export function Graph({ nodes, edges, status, selected, onSelect, simRef, vertical, lang, typeLabels }: Props) {
  const L = useMemo(() => computeLayout(nodes, vertical), [nodes, vertical])
  const pathRefs = useRef<Array<SVGPathElement | null>>([])
  const packetLayer = useRef<SVGGElement>(null)

  // packets: imperative SVG updated every frame from the simulator's hop table
  useEffect(() => {
    const layer = packetLayer.current
    if (!layer) return
    const els = new Map<number, SVGGElement>()
    const lens = new Map<number, number>()
    let raf = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const sim = simRef.current
      const hops = sim?.hops
      const t = performance.now()
      const seen = new Set<number>()
      hops?.forEach((h) => {
        const path = pathRefs.current[h.edge]
        if (!path) return
        seen.add(h.id)
        let g = els.get(h.id)
        if (!g) {
          g = document.createElementNS(SVGNS, 'g') as SVGGElement
          const halo = document.createElementNS(SVGNS, 'circle')
          halo.setAttribute('r', '9')
          halo.setAttribute('fill', 'var(--accent)')
          halo.setAttribute('opacity', '0.18')
          const core = document.createElementNS(SVGNS, 'circle')
          core.setAttribute('r', '4')
          core.setAttribute('fill', 'var(--accent)')
          g.append(halo, core)
          layer.appendChild(g)
          els.set(h.id, g)
        }
        let len = lens.get(h.edge)
        if (len == null) {
          len = path.getTotalLength()
          lens.set(h.edge, len)
        }
        const p = Math.min(1, Math.max(0, (t - h.start) / h.dur))
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2
        const pt = path.getPointAtLength(e * len)
        g.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`)
      })
      els.forEach((g, id) => {
        if (!seen.has(id)) {
          g.remove()
          els.delete(id)
        }
      })
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      els.forEach((g) => g.remove())
    }
  }, [simRef, L])

  return (
    <svg viewBox={`0 0 ${L.w} ${L.h}`} className="block h-auto w-full select-none" role="img" aria-label="Pipeline graph">
      <defs>
        <filter id="node-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="7" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--line-2)" />
        </marker>
      </defs>

      {edges.map((e, i) => {
        const a = L.pos.get(e.from)!
        const b = L.pos.get(e.to)!
        const d = edgePath(a, b, L, vertical)
        const live = status[e.from] === 'done' || status[e.from] === 'active'
        return (
          <g key={`${e.from}-${e.to}`}>
            <path ref={(el) => void (pathRefs.current[i] = el)} d={d} fill="none" stroke="var(--line-2)" strokeWidth="1.4" markerEnd="url(#arrow)" />
            <path
              d={d}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="1.4"
              strokeDasharray="3 9"
              opacity={live ? 0.75 : 0}
              style={{ animation: 'dash 0.9s linear infinite', transition: 'opacity .4s' }}
            />
            {e.label && (
              <text
                x={(a.x + b.x) / 2 + (vertical ? (b.x > a.x ? 8 : -8) : 0)}
                y={(a.y + b.y) / 2 + (vertical ? 0 : b.y < a.y ? -10 : 16)}
                textAnchor="middle"
                fontSize={vertical ? 9 : 10}
                fill={e.branch === 'primary' ? 'var(--accent)' : 'var(--fg-mute)'}
                style={{ fontFamily: 'var(--font-mono)', letterSpacing: '.1em' }}
              >
                {e.label[lang]}
              </text>
            )}
          </g>
        )
      })}

      {nodes.map((n) => {
        const p = L.pos.get(n.id)!
        const s = status[n.id] ?? 'idle'
        const Icon = ICONS[n.type]
        const isSel = selected === n.id
        const stroke = s === 'fail' ? 'var(--danger)' : s === 'active' ? 'var(--accent)' : isSel ? 'var(--fg)' : 'var(--line-2)'
        const len = n.label[lang].length
        const fs = vertical ? (len > 15 ? 8.8 : len > 12 ? 9.6 : 11) : len > 15 ? 11.4 : 12.5
        const ix = vertical ? 7 : 9
        const isz = vertical ? 22 : 26
        const tx = vertical ? 35 : 43
        return (
          <g
            key={n.id}
            transform={`translate(${p.x - L.nw / 2} ${p.y - L.nh / 2})`}
            onClick={() => onSelect(n.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(n.id)}
            tabIndex={0}
            role="button"
            aria-label={`${n.label[lang]} · ${typeLabels[n.type]}`}
            aria-pressed={isSel}
            data-cursor="link"
            className={cx('outline-none', !n.params.enabled && 'opacity-40')}
            style={{ cursor: 'pointer' }}
          >
            {s === 'active' && <rect width={L.nw} height={L.nh} rx="13" fill="var(--accent)" opacity="0.22" filter="url(#node-glow)" />}
            {isSel && <rect x="-5" y="-5" width={L.nw + 10} height={L.nh + 10} rx="16" fill="none" stroke="var(--accent)" strokeDasharray="4 4" />}
            <rect width={L.nw} height={L.nh} rx="12" fill="var(--bg-2)" stroke={stroke} strokeWidth={s === 'active' || s === 'fail' ? 1.6 : 1} style={{ transition: 'stroke .25s' }} />
            <rect x={ix} y={L.nh / 2 - isz / 2} width={isz} height={isz} rx="7" fill={s === 'active' ? 'var(--accent)' : 'rgba(255,255,255,.05)'} style={{ transition: 'fill .25s' }} />
            <Icon x={ix + isz / 2 - 7} y={L.nh / 2 - 7} width={14} height={14} color={s === 'active' ? 'var(--accent-ink)' : 'var(--accent)'} strokeWidth={1.8} />
            <text x={tx} y={L.nh / 2 - 2} fontSize={fs} fill="var(--fg)" style={{ fontFamily: 'var(--font-sans)', fontWeight: 600 }}>
              {n.label[lang]}
            </text>
            <text x={tx} y={L.nh / 2 + 13} fontSize={vertical ? 8.5 : 9.5} fill="var(--fg-mute)" style={{ fontFamily: 'var(--font-mono)' }}>
              {n.sub}
            </text>
            <circle
              cx={L.nw - 9}
              cy="9"
              r="3"
              fill={s === 'fail' ? 'var(--danger)' : s === 'done' ? 'var(--ok)' : s === 'active' ? 'var(--accent)' : s === 'skip' ? 'var(--fg-mute)' : 'var(--line-2)'}
            />
            {s === 'active' && (
              <circle cx={L.nw - 9} cy="9" r="7" fill="none" stroke="var(--accent)" strokeWidth="1.2" strokeDasharray="10 34" style={{ transformOrigin: `${L.nw - 9}px 9px`, animation: 'spin 0.9s linear infinite' }} />
            )}
          </g>
        )
      })}
      <g ref={packetLayer} pointerEvents="none" />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </svg>
  )
}
