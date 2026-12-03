import { MODELS, type FlowNode, type Scenario } from './scenarios'
import { pad } from '../../lib/utils'

export type NodeStatus = 'idle' | 'active' | 'done' | 'fail' | 'skip'
export type LogLevel = 'sys' | 'info' | 'ok' | 'warn' | 'err'
export interface LogEntry {
  id: number
  time: string
  node: string
  msg: string
  level: LogLevel
  ms?: number
}
export interface Hop {
  id: number
  edge: number
  start: number
  dur: number
}
export interface Metrics {
  processed: number
  failed: number
  latencySum: number
  cost: number
  total: number
}
export interface SimEvents {
  start: string
  done: string
  fail: string
  retry: string
  routed: string
  disabled: string
}
interface Callbacks {
  onStatus: (id: string, s: NodeStatus) => void
  onLog: (e: LogEntry) => void
  onPayload: (p: Record<string, unknown>, node: string) => void
  onMetrics: (m: Metrics) => void
  onDone: (m: Metrics) => void
}
interface Packet {
  pid: number
  tag: string
  payload: Record<string, unknown>
  latency: number
  cost: number
  score: number
  arrivals: Map<string, number>
  dead: boolean
  completed: boolean
}

const COMPANIES = ['Helio Freight', 'Northwind AI', 'Kappa Retail', 'Orbita Labs', 'Vektor Bank', 'Lumen Health', 'Strata Build', 'Quanta Foods']
const INDUSTRIES = ['logistics', 'saas', 'retail', 'fintech', 'healthcare', 'construction', 'foodtech']
const QUESTIONS = ['price for 3 units?', 'delivery to Almaty?', 'do you have it in walnut?', 'can I get an invoice?', 'is there a discount for B2B?']
const TOPICS = ['spatial computing', 'AI agents in retail', 'WebGPU adoption', 'voice commerce', 'edge inference']
const INTENTS = ['pricing', 'availability', 'delivery', 'invoice', 'discount']

const now = () => {
  const d = new Date()
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`
}
const hex = (n = 4) => Math.floor(Math.random() * 16 ** n).toString(16).toUpperCase().padStart(n, '0')
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
const r2 = (v: number) => Math.round(v * 100) / 100

/**
 * Event-driven pipeline simulator. Packets are spawned by the trigger, processed by
 * nodes with latency/success models derived from node params, routed by thresholds,
 * fanned out / joined across edges, and retried on failure.
 */
export class PipelineSim {
  hops = new Map<number, Hop>()
  running = false
  metrics: Metrics = { processed: 0, failed: 0, latencySum: 0, cost: 0, total: 0 }
  private timers = new Set<number>()
  private hopSeq = 0
  private logSeq = 0
  private inflight = 0
  private spawned = 0
  private active = new Map<string, number>()
  private outEdges = new Map<string, number[]>()
  private inCount = new Map<string, number>()
  private byId = new Map<string, FlowNode>()

  constructor(
    private scenario: Scenario,
    private nodes: FlowNode[],
    private speed: number,
    private ev: SimEvents,
    private cb: Callbacks,
  ) {
    nodes.forEach((n) => this.byId.set(n.id, n))
    scenario.edges.forEach((e, i) => {
      this.outEdges.set(e.from, [...(this.outEdges.get(e.from) ?? []), i])
      this.inCount.set(e.to, (this.inCount.get(e.to) ?? 0) + 1)
    })
  }

  setSpeed(s: number) {
    this.speed = s
  }

  private later(ms: number, fn: () => void) {
    const id = window.setTimeout(() => {
      this.timers.delete(id)
      fn()
    }, ms)
    this.timers.add(id)
  }

  private log(node: string, msg: string, level: LogLevel, ms?: number) {
    this.cb.onLog({ id: ++this.logSeq, time: now(), node, msg, level, ms })
  }

  start() {
    this.stop(false)
    this.running = true
    this.metrics = { processed: 0, failed: 0, latencySum: 0, cost: 0, total: 0 }
    this.spawned = 0
    this.inflight = 0
    this.active.clear()
    this.nodes.forEach((n) => this.cb.onStatus(n.id, 'idle'))
    const trig = this.nodes.find((n) => n.type === 'trigger')!
    const rate = trig.params.rate ?? 8
    this.metrics.total = rate
    this.cb.onMetrics({ ...this.metrics })
    this.log('system', `${this.ev.start} · ${this.scenario.id} · ${rate}× ${this.scenario.entity}`, 'sys')
    for (let i = 0; i < rate; i++) this.later((i * 560) / this.speed, () => this.spawn(trig))
  }

  stop(announce = true) {
    this.timers.forEach((t) => window.clearTimeout(t))
    this.timers.clear()
    this.hops.clear()
    if (this.running && announce) this.log('system', 'halted', 'warn')
    this.running = false
  }

  private spawn(trig: FlowNode) {
    if (!this.running) return
    this.spawned++
    const tag = `${this.scenario.entity}_${hex()}`
    const pkt: Packet = {
      pid: this.spawned,
      tag,
      payload: this.basePayload(tag),
      latency: 0,
      cost: 0,
      score: Math.min(0.99, Math.max(0.05, 0.18 + Math.random() * 0.8)),
      arrivals: new Map(),
      dead: false,
      completed: false,
    }
    this.process(trig, pkt, 0)
  }

  private basePayload(tag: string): Record<string, unknown> {
    const ts = new Date().toISOString()
    switch (this.scenario.id) {
      case 'leadgen':
        return { id: tag, received_at: ts, source: 'website/form', company: pick(COMPANIES), contact: { name: 'A. ' + pick(['Petrova', 'Nurlanov', 'Smith', 'Kim']), email: `${hex(3).toLowerCase()}***@corp.io` } }
      case 'sales':
        return { id: tag, received_at: ts, channel: pick(['telegram', 'whatsapp']), user: `@user_${hex(3).toLowerCase()}`, text: pick(QUESTIONS) }
      default:
        return { id: tag, detected_at: ts, source: 'rss+social', topic: pick(TOPICS), signals: 40 + Math.floor(Math.random() * 400) }
    }
  }

  private setActive(id: string, d: number) {
    const v = (this.active.get(id) ?? 0) + d
    this.active.set(id, v)
    if (v > 0) this.cb.onStatus(id, 'active')
  }

  private latencyOf(n: FlowNode) {
    const p = n.params
    let l = n.latency
    if (n.type === 'ai' && p.model) l *= MODELS[p.model].lat
    if (n.type === 'kb') l *= 0.55 + (p.topK ?? 5) * 0.09
    if (p.strict) l *= 1.15
    return Math.round(l * (0.75 + Math.random() * 0.55))
  }

  private successOf(n: FlowNode) {
    const p = n.params
    let s = n.success
    if (n.type === 'ai' && p.model) s = MODELS[p.model].success - Math.max(0, (p.temperature ?? 0.3) - 0.4) * 0.07
    if (n.type === 'kb') s = Math.min(0.997, 0.88 + (p.topK ?? 5) * 0.019)
    if (p.strict) s -= 0.015
    return s
  }

  private costOf(n: FlowNode) {
    const p = n.params
    if (n.type === 'ai' && p.model) return MODELS[p.model].cost * (1 + (p.temperature ?? 0.3) * 0.2)
    if (n.type === 'kb') return 0.0003 * (p.topK ?? 5)
    if (n.type === 'parser') return 0.0005
    return 0.0002
  }

  private process(n: FlowNode, pkt: Packet, attempt: number) {
    if (!this.running || pkt.dead) return
    if (n.join && attempt === 0) {
      const got = (pkt.arrivals.get(n.id) ?? 0) + 1
      pkt.arrivals.set(n.id, got)
      if (got < (this.inCount.get(n.id) ?? 1)) return
    }
    this.inflight++
    this.setActive(n.id, 1)
    const p = n.params
    const lat = p.enabled ? this.latencyOf(n) : 20
    const realMs = Math.min(1500, Math.max(150, lat * 0.85)) / this.speed

    this.later(p.enabled ? realMs : 120 / this.speed, () => {
      this.setActive(n.id, -1)
      if (!p.enabled) {
        this.log(n.sub, `${pkt.tag} · ${this.ev.disabled}`, 'warn')
        if ((this.active.get(n.id) ?? 0) <= 0) this.cb.onStatus(n.id, 'skip')
        this.forward(n, pkt)
        this.inflight--
        this.check()
        return
      }
      const ok = Math.random() < this.successOf(n)
      if (!ok) {
        if (attempt < (p.retries ?? 0)) {
          this.log(n.sub, `${pkt.tag} · ${this.ev.retry} ${attempt + 1}/${p.retries}`, 'warn', lat)
          this.inflight--
          this.process(n, pkt, attempt + 1)
          return
        }
        this.log(n.sub, `${pkt.tag} · ${this.ev.fail} (${n.type === 'ai' ? 'model timeout' : n.type === 'kb' ? 'low recall' : 'upstream 502'})`, 'err', lat)
        if (!pkt.dead && !pkt.completed) this.metrics.failed++
        pkt.dead = true
        this.cb.onStatus(n.id, 'fail')
        this.cb.onMetrics({ ...this.metrics })
        this.inflight--
        this.check()
        return
      }
      pkt.latency += lat
      pkt.cost += this.costOf(n)
      const summary = this.stage(n, pkt)
      this.log(n.sub, `${pkt.tag} · ${summary}`, n.type === 'logic' ? 'info' : 'ok', lat)
      this.cb.onPayload(structuredClone(pkt.payload), n.id)
      if ((this.active.get(n.id) ?? 0) <= 0) this.cb.onStatus(n.id, 'done')
      this.forward(n, pkt)
      this.inflight--
      this.check()
    })
  }

  private forward(n: FlowNode, pkt: Packet) {
    let edges = this.outEdges.get(n.id) ?? []
    if (n.type === 'logic' && n.params.enabled) {
      const primary = pkt.score * 100 >= (n.params.threshold ?? 50)
      edges = edges.filter((i) => (this.scenario.edges[i].branch === 'primary') === primary)
    }
    if (edges.length === 0) {
      if (!pkt.completed && !pkt.dead) {
        pkt.completed = true
        this.metrics.processed++
        this.metrics.latencySum += pkt.latency
        this.metrics.cost += pkt.cost
        this.cb.onMetrics({ ...this.metrics })
      }
      return
    }
    edges.forEach((ei) => {
      const to = this.byId.get(this.scenario.edges[ei].to)!
      const id = ++this.hopSeq
      const dur = 640 / this.speed
      this.hops.set(id, { id, edge: ei, start: performance.now(), dur })
      this.inflight++
      this.later(dur, () => {
        this.hops.delete(id)
        this.process(to, pkt, 0)
        this.inflight--
        this.check()
      })
    })
  }

  private check() {
    if (this.running && this.spawned >= this.metrics.total && this.inflight <= 0) {
      this.running = false
      this.log('system', `${this.ev.done} · ${this.metrics.processed}/${this.metrics.total} ok`, 'sys')
      this.cb.onDone({ ...this.metrics })
    }
  }

  /** mutates the payload like the real node would and returns a log summary */
  private stage(n: FlowNode, pkt: Packet): string {
    const P = pkt.payload
    const p = n.params
    const jitter = (p.temperature ?? 0.2) * 0.18
    switch (n.sub) {
      case 'webhook.in':
      case 'tg+wa.in':
      case 'rss.trends':
        P.trace_id = `tr_${hex(8).toLowerCase()}`
        return `received (${String(P.company ?? P.channel ?? P.topic)})`
      case 'parser.enrich':
        P.enriched = { industry: pick(INDUSTRIES), employees: 20 + Math.floor(Math.random() * 2400), revenue_band: pick(['$1–5M', '$5–20M', '$20–100M', '$100M+']), geo: pick(['KZ', 'DE', 'UAE', 'US', 'RU']), validated: !!p.strict }
        return `enriched +5 fields`
      case 'calc.quote':
        P.quote = { sku: `FRM-${hex(3)}`, qty: 1 + Math.floor(Math.random() * 5), total_usd: Math.round(400 + Math.random() * 3200) }
        return `quote $${(P.quote as { total_usd: number }).total_usd}`
      case 'rag.search':
      case 'rag.catalog': {
        const sim = r2(0.68 + Math.random() * 0.3)
        P.context = { index: n.sub, top_k: p.topK, top_similarity: sim, chunks: Array.from({ length: Math.min(3, p.topK ?? 3) }, () => `doc_${hex(3).toLowerCase()}`) }
        return `top_k=${p.topK} sim=${sim}`
      }
      case 'ai.score':
        pkt.score = Math.min(0.99, Math.max(0.02, pkt.score + (Math.random() - 0.5) * jitter))
        P.ai = { model: p.model, temperature: p.temperature, score: r2(pkt.score), reasoning: pkt.score > 0.6 ? 'matches ICP: size, industry, intent' : 'weak fit: budget/size outside ICP' }
        return `score=${r2(pkt.score)} (${p.model})`
      case 'ai.intent': {
        pkt.score = Math.min(0.99, Math.max(0.02, pkt.score + (Math.random() - 0.5) * jitter))
        const intent = pick(INTENTS)
        P.nlu = { intent, confidence: r2(pkt.score), lang: pick(['ru', 'en', 'kk']) }
        return `intent=${intent} conf=${r2(pkt.score)}`
      }
      case 'ai.compose': {
        const tokens = 60 + Math.floor(Math.random() * 180)
        P.reply = { tokens, preview: 'Hi! Here is your offer with delivery terms…', model: p.model }
        return `reply ${tokens} tok`
      }
      case 'ai.cluster':
        P.cluster = { id: `c_${hex(2).toLowerCase()}`, size: 3 + Math.floor(Math.random() * 30), momentum: r2(Math.random()) }
        return `cluster size=${(P.cluster as { size: number }).size}`
      case 'ai.brief':
        P.brief = { angle: pick(['how-to', 'case study', 'opinion', 'data story']), keywords: 4 + Math.floor(Math.random() * 6) }
        return `brief "${(P.brief as { angle: string }).angle}"`
      case 'ai.write': {
        pkt.score = Math.min(0.99, Math.max(0.05, pkt.score + (Math.random() - 0.5) * jitter * 1.5))
        const words = 600 + Math.floor(Math.random() * 900)
        P.draft = { words, readability: r2(0.55 + pkt.score * 0.4), model: p.model }
        return `draft ${words} words`
      }
      case 'ai.image':
        P.visual = { file: `gen_${hex(5).toLowerCase()}.webp`, size: '1600x900', model: p.model }
        return `image ${(P.visual as { file: string }).file}`
      case 'route.score':
      case 'route.deal':
      case 'guard.check': {
        const primary = pkt.score * 100 >= (p.threshold ?? 50)
        const edges = this.scenario.edges.filter((e) => e.from === n.id && e.label)
        const label = edges.find((e) => (e.branch === 'primary') === primary)?.label?.en ?? (primary ? 'PRIMARY' : 'SECONDARY')
        P.route = { decision: label, score: r2(pkt.score), threshold: p.threshold }
        return `${this.ev.routed} → ${label} (${Math.round(pkt.score * 100)} vs ${p.threshold})`
      }
      case 'metrics.push':
        P.analytics = { tracked: true, latency_ms: pkt.latency, cost_usd: Math.round(pkt.cost * 10000) / 10000 }
        return `tracked ${pkt.latency}ms`
      default:
        P[n.sub.split('.')[0]] = { status: 'ok', ref: `${n.sub.split('.')[0]}_${hex(5).toLowerCase()}` }
        return `ok ref=${(P[n.sub.split('.')[0]] as { ref: string }).ref}`
    }
  }
}
