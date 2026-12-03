export type NodeType = 'trigger' | 'parser' | 'ai' | 'kb' | 'logic' | 'action' | 'output' | 'analytics'
export type ModelId = 'noema-large' | 'noema-fast' | 'noema-mini'
export type ScenarioId = 'leadgen' | 'sales' | 'content'

export interface NodeParams {
  enabled: boolean
  model?: ModelId
  temperature?: number
  rate?: number
  threshold?: number
  retries?: number
  topK?: number
  strict?: boolean
}

export interface FlowNode {
  id: string
  type: NodeType
  label: { en: string; ru: string }
  sub: string
  col: number
  row: number
  /** base latency, ms */
  latency: number
  /** base success probability */
  success: number
  join?: boolean
  params: NodeParams
}

export interface FlowEdge {
  from: string
  to: string
  /** for router nodes: 'primary' if score ≥ threshold, else 'secondary' */
  branch?: 'primary' | 'secondary'
  label?: { en: string; ru: string }
}

export interface Scenario {
  id: ScenarioId
  nodes: FlowNode[]
  edges: FlowEdge[]
  /** manual handling minutes per item, for the "hours saved" metric */
  manualMin: number
  entity: string
}

const n = (id: string, type: NodeType, en: string, ru: string, sub: string, col: number, row: number, latency: number, success: number, params: Partial<NodeParams> = {}, join = false): FlowNode => ({
  id,
  type,
  label: { en, ru },
  sub,
  col,
  row,
  latency,
  success,
  join,
  params: { enabled: true, ...params },
})

export const MODELS: Record<ModelId, { lat: number; success: number; cost: number }> = {
  'noema-large': { lat: 1.65, success: 0.99, cost: 0.012 },
  'noema-fast': { lat: 1, success: 0.972, cost: 0.003 },
  'noema-mini': { lat: 0.55, success: 0.935, cost: 0.0008 },
}

export const SCENARIOS: Record<ScenarioId, Scenario> = {
  leadgen: {
    id: 'leadgen',
    manualMin: 7,
    entity: 'lead',
    nodes: [
      n('in', 'trigger', 'Web form', 'Веб-форма', 'webhook.in', 0, 0, 40, 1, { rate: 8 }),
      n('enrich', 'parser', 'Enrichment', 'Обогащение', 'parser.enrich', 1, 0, 260, 0.97, { strict: true, retries: 1 }),
      n('icp', 'kb', 'ICP knowledge', 'База ICP', 'rag.search', 2, 0, 180, 0.99, { topK: 6 }),
      n('score', 'ai', 'LLM scorer', 'LLM-скоринг', 'ai.score', 3, 0, 520, 0.97, { model: 'noema-fast', temperature: 0.2 }),
      n('route', 'logic', 'Router', 'Маршрутизатор', 'route.score', 4, 0, 30, 1, { threshold: 62 }),
      n('crm', 'action', 'CRM sync', 'Синхр. CRM', 'crm.upsert', 5, -1, 210, 0.98, { retries: 2 }),
      n('tg', 'output', 'Telegram alert', 'Алерт в Telegram', 'tg.notify', 5, 0, 140, 0.99, { retries: 1 }),
      n('mail', 'action', 'Nurture email', 'Прогрев email', 'mail.drip', 5, 1, 160, 0.99, { retries: 1 }),
      n('stats', 'analytics', 'Analytics', 'Аналитика', 'metrics.push', 6, 0, 60, 1),
    ],
    edges: [
      { from: 'in', to: 'enrich' },
      { from: 'enrich', to: 'icp' },
      { from: 'icp', to: 'score' },
      { from: 'score', to: 'route' },
      { from: 'route', to: 'crm', branch: 'primary', label: { en: 'HOT', ru: 'ГОРЯЧИЙ' } },
      { from: 'route', to: 'tg', branch: 'primary' },
      { from: 'route', to: 'mail', branch: 'secondary', label: { en: 'COLD', ru: 'ХОЛОДНЫЙ' } },
      { from: 'crm', to: 'stats' },
      { from: 'mail', to: 'stats' },
    ],
  },
  sales: {
    id: 'sales',
    manualMin: 5,
    entity: 'msg',
    nodes: [
      n('in', 'trigger', 'Messengers', 'Мессенджеры', 'tg+wa.in', 0, 0, 30, 1, { rate: 10 }),
      n('intent', 'ai', 'Intent NLU', 'Распознавание', 'ai.intent', 1, 0, 240, 0.975, { model: 'noema-mini', temperature: 0.1 }),
      n('catalog', 'kb', 'Product catalog', 'Каталог', 'rag.catalog', 2, -1, 200, 0.99, { topK: 5 }),
      n('quote', 'parser', 'Price engine', 'Расчёт цены', 'calc.quote', 2, 1, 120, 0.995, { strict: true, retries: 1 }),
      n('compose', 'ai', 'Reply composer', 'Генерация ответа', 'ai.compose', 3, 0, 640, 0.97, { model: 'noema-fast', temperature: 0.5 }, true),
      n('route', 'logic', 'Deal router', 'Роутер сделок', 'route.deal', 4, 0, 30, 1, { threshold: 35 }),
      n('reply', 'output', 'Auto reply', 'Автоответ', 'tg.send', 5, -1, 110, 0.995, { retries: 2 }),
      n('handoff', 'action', 'Manager handoff', 'Менеджеру', 'crm.handoff', 5, 1, 260, 0.98, { retries: 1 }),
      n('stats', 'analytics', 'Analytics', 'Аналитика', 'metrics.push', 6, 0, 60, 1),
    ],
    edges: [
      { from: 'in', to: 'intent' },
      { from: 'intent', to: 'catalog' },
      { from: 'intent', to: 'quote' },
      { from: 'catalog', to: 'compose' },
      { from: 'quote', to: 'compose' },
      { from: 'compose', to: 'route' },
      { from: 'route', to: 'reply', branch: 'primary', label: { en: 'AUTO', ru: 'АВТО' } },
      { from: 'route', to: 'handoff', branch: 'secondary', label: { en: 'HUMAN', ru: 'ЧЕЛОВЕК' } },
      { from: 'reply', to: 'stats' },
      { from: 'handoff', to: 'stats' },
    ],
  },
  content: {
    id: 'content',
    manualMin: 55,
    entity: 'post',
    nodes: [
      n('in', 'trigger', 'Trend radar', 'Радар трендов', 'rss.trends', 0, 0, 60, 1, { rate: 6 }),
      n('cluster', 'ai', 'Topic clustering', 'Кластеризация', 'ai.cluster', 1, 0, 380, 0.98, { model: 'noema-mini', temperature: 0.3 }),
      n('brief', 'ai', 'Brief generator', 'Генератор брифа', 'ai.brief', 2, 0, 520, 0.98, { model: 'noema-fast', temperature: 0.6 }),
      n('write', 'ai', 'Copywriter LLM', 'LLM-копирайтер', 'ai.write', 3, -1, 980, 0.965, { model: 'noema-large', temperature: 0.8 }),
      n('visual', 'ai', 'Visual gen', 'Генер. визуала', 'ai.image', 3, 1, 1300, 0.95, { model: 'noema-fast', temperature: 0.7 }),
      n('guard', 'logic', 'Moderation', 'Модерация', 'guard.check', 4, 0, 160, 1, { threshold: 40 }, true),
      n('publish', 'output', 'Publisher', 'Публикация', 'cms.publish', 5, -1, 240, 0.99, { retries: 2 }),
      n('rework', 'action', 'Rework queue', 'На доработку', 'queue.retry', 5, 1, 90, 1, { retries: 0 }),
      n('stats', 'analytics', 'Analytics', 'Аналитика', 'metrics.push', 6, 0, 60, 1),
    ],
    edges: [
      { from: 'in', to: 'cluster' },
      { from: 'cluster', to: 'brief' },
      { from: 'brief', to: 'write' },
      { from: 'brief', to: 'visual' },
      { from: 'write', to: 'guard' },
      { from: 'visual', to: 'guard' },
      { from: 'guard', to: 'publish', branch: 'primary', label: { en: 'PASS', ru: 'ОК' } },
      { from: 'guard', to: 'rework', branch: 'secondary', label: { en: 'REJECT', ru: 'ОТКЛОН' } },
      { from: 'publish', to: 'stats' },
      { from: 'rework', to: 'stats' },
    ],
  },
}

export const cloneNodes = (s: Scenario) => s.nodes.map((x) => ({ ...x, params: { ...x.params } }))
