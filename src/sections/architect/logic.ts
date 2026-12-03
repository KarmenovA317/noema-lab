export type ProductType = 'web' | 'webgl' | 'ai' | 'automation' | 'commerce'
export type ModuleId = 'auth' | 'payments' | 'cms' | 'configurator' | 'assistant' | 'crm' | 'bots' | 'dashboard' | 'i18n' | 'pwa' | 'booking' | 'erp'
export type Complexity = 'mvp' | 'growth' | 'enterprise'
export type Deadline = 'urgent' | 'standard' | 'flexible'
export type DesignLevel = 'clean' | 'custom' | 'award'
export type PhaseId = 'discovery' | 'design' | 'core' | 'threed' | 'ai' | 'integrations' | 'qa' | 'launch'
export type RoleId = 'pm' | 'designer' | 'frontend' | 'backend' | 'webgl' | 'ml' | 'qa'

export interface Brief {
  type: ProductType | null
  modules: ModuleId[]
  complexity: Complexity
  deadline: Deadline
  design: DesignLevel
}

export const MODULE_WEIGHT: Record<ModuleId, number> = {
  auth: 2,
  payments: 1.5,
  cms: 2,
  configurator: 4,
  assistant: 3,
  crm: 1.5,
  bots: 2,
  dashboard: 2.5,
  i18n: 1,
  pwa: 3,
  booking: 2,
  erp: 3,
}

export const TYPE_BASE: Record<ProductType, number> = { web: 4, webgl: 5, ai: 4, automation: 3, commerce: 5 }

export const RECOMMENDED: Record<ProductType, ModuleId[]> = {
  web: ['auth', 'cms', 'dashboard'],
  webgl: ['configurator', 'i18n'],
  ai: ['assistant', 'bots', 'crm'],
  automation: ['crm', 'erp', 'bots', 'dashboard'],
  commerce: ['payments', 'cms', 'configurator'],
}

const CX_MULT: Record<Complexity, number> = { mvp: 0.68, growth: 1, enterprise: 1.65 }
const DESIGN_WEEKS: Record<DesignLevel, number> = { clean: 1, custom: 2.2, award: 3.8 }
const DEADLINE: Record<Deadline, { time: number; team: number; budget: number }> = {
  urgent: { time: 0.74, team: 1.5, budget: 1.22 },
  standard: { time: 1, team: 1, budget: 1 },
  flexible: { time: 1.12, team: 1, budget: 0.93 },
}
const RATE: Record<RoleId, number> = { pm: 2400, designer: 2600, frontend: 2800, backend: 3000, webgl: 3600, ml: 3800, qa: 1800 }

export interface Phase {
  id: PhaseId
  start: number
  weeks: number
}

export interface Plan {
  score: number
  totalWeeks: number
  range: [number, number]
  phases: Phase[]
  team: Array<{ role: RoleId; count: number }>
  budget: [number, number]
  stack: string[]
  id: string
}

export function plan(b: Brief): Plan {
  const type = b.type ?? 'web'
  const has = (m: ModuleId) => b.modules.includes(m)
  const points = TYPE_BASE[type] + b.modules.reduce((a, m) => a + MODULE_WEIGHT[m], 0)
  const cx = CX_MULT[b.complexity]
  const dl = DEADLINE[b.deadline]
  const is3d = type === 'webgl' || has('configurator')
  const isAI = type === 'ai' || has('assistant') || has('bots')
  const integ = ['crm', 'erp', 'payments', 'bots', 'booking'].filter((m) => has(m as ModuleId)).length + (type === 'automation' ? 1 : 0)

  const w = (v: number) => Math.max(0.5, Math.round(v * dl.time * 2) / 2)
  const phases: Phase[] = []
  const discovery = w(1 + (b.complexity === 'enterprise' ? 1 : 0))
  phases.push({ id: 'discovery', start: 0, weeks: discovery })
  const design = w(DESIGN_WEEKS[b.design] * Math.sqrt(cx))
  const designStart = discovery * 0.6
  phases.push({ id: 'design', start: designStart, weeks: design })
  const core = w(points * 0.55 * cx)
  const coreStart = designStart + design * 0.5
  phases.push({ id: 'core', start: coreStart, weeks: core })
  if (is3d) phases.push({ id: 'threed', start: coreStart + core * 0.15, weeks: w((2 + (b.design === 'award' ? 2 : 0)) * Math.sqrt(cx)) })
  if (isAI) phases.push({ id: 'ai', start: coreStart + core * 0.4, weeks: w((1.5 + (has('assistant') ? 1 : 0)) * Math.sqrt(cx)) })
  if (integ > 0) phases.push({ id: 'integrations', start: coreStart + core * 0.55, weeks: w(integ * 0.8 * Math.sqrt(cx)) })
  const devEnd = Math.max(...phases.map((p) => p.start + p.weeks))
  const qa = w(1 + points * 0.08 * cx)
  phases.push({ id: 'qa', start: devEnd - qa * 0.4, weeks: qa })
  const qaEnd = devEnd - qa * 0.4 + qa
  phases.push({ id: 'launch', start: qaEnd, weeks: w(1) })
  const totalWeeks = Math.ceil(qaEnd + w(1))

  const frontend = Math.min(3, 1 + Math.floor(points / 9))
  const needsBackend = ['auth', 'payments', 'crm', 'erp', 'booking', 'dashboard', 'assistant'].some((m) => has(m as ModuleId)) || type === 'automation' || type === 'ai'
  const baseTeam: Array<{ role: RoleId; count: number }> = [
    { role: 'pm', count: 1 },
    { role: 'designer', count: b.design === 'award' ? 2 : 1 },
    { role: 'frontend', count: frontend },
  ]
  if (needsBackend) baseTeam.push({ role: 'backend', count: b.complexity === 'enterprise' ? 2 : 1 })
  if (is3d) baseTeam.push({ role: 'webgl', count: 1 })
  if (isAI) baseTeam.push({ role: 'ml', count: 1 })
  if (b.complexity !== 'mvp') baseTeam.push({ role: 'qa', count: 1 })
  const team = baseTeam.map((r) => ({ ...r, count: r.role === 'pm' ? 1 : Math.max(1, Math.round(r.count * dl.team)) }))

  const weekly = team.reduce((a, r) => a + RATE[r.role] * r.count, 0)
  const mid = totalWeeks * weekly * 0.62 * dl.budget
  const budget: [number, number] = [Math.round((mid * 0.85) / 1000) * 1000, Math.round((mid * 1.15) / 1000) * 1000]

  const stack = new Set<string>(['TypeScript', 'React 19'])
  stack.add(type === 'web' || type === 'commerce' ? 'Next.js' : 'Vite')
  stack.add('Tailwind CSS')
  if (is3d) ['Three.js', 'React Three Fiber', 'GLSL', 'GSAP'].forEach((s) => stack.add(s))
  if (needsBackend) ['Node.js · NestJS', 'PostgreSQL'].forEach((s) => stack.add(s))
  if (isAI) ['Claude API', 'RAG · pgvector', 'Agent orchestration'].forEach((s) => stack.add(s))
  if (type === 'automation') ['Temporal / n8n', 'Redis · BullMQ'].forEach((s) => stack.add(s))
  if (has('payments')) stack.add('Stripe / YooKassa')
  if (has('bots')) stack.add('Telegram Bot API · WhatsApp Cloud')
  if (has('dashboard')) stack.add('ClickHouse')
  if (has('i18n')) stack.add('ICU i18n')
  if (has('pwa')) stack.add('PWA · Capacitor')
  if (has('erp')) stack.add('1C OData / REST')
  if (has('cms')) stack.add('Headless CMS')
  if (b.complexity === 'enterprise') ['Kubernetes', 'Terraform', 'SSO · SAML'].forEach((s) => stack.add(s))
  else stack.add('Docker · Vercel')
  stack.add('Sentry · Grafana')

  const now = new Date()
  const seed = Array.from(JSON.stringify(b)).reduce((a, c) => (a * 33 + c.charCodeAt(0)) >>> 0, 5381)
  const id = `NM-${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}-${(seed % 0xffff).toString(16).toUpperCase().padStart(4, '0')}`

  return {
    score: Math.min(100, Math.round(points * cx * 3.2 + (b.design === 'award' ? 10 : b.design === 'custom' ? 5 : 0))),
    totalWeeks,
    range: [Math.max(2, Math.floor(totalWeeks * 0.88)), Math.ceil(totalWeeks * 1.15)],
    phases,
    team,
    budget,
    stack: Array.from(stack),
    id,
  }
}
