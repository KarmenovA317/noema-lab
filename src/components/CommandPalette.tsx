import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowUp,
  CornerDownLeft,
  Download,
  Languages,
  Palette,
  Play,
  ScanLine,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react'
import { PALETTES, SECTIONS, useApp, type HeroMode, type PaletteId } from '../store/app'
import { useT } from '../i18n'
import { lockScroll, scrollToId } from '../lib/scroll'
import { SECTION_ICONS } from './Dock'
import { sfx } from '../lib/audio'
import { cx } from '../lib/utils'

interface Cmd {
  id: string
  group: string
  label: string
  hint?: string
  icon: ReactNode
  keywords?: string
  run: () => void
  active?: boolean
}

/** subsequence fuzzy score; higher is better, -1 = no match */
function score(q: string, text: string) {
  if (!q) return 0
  const s = text.toLowerCase()
  const query = q.toLowerCase().trim()
  if (!query) return 0
  if (s.includes(query)) return 100 - s.indexOf(query)
  // every query word is a prefix of some word ("rend gla" → "Render mode: Refraction Glass")
  const words = s.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const tokens = query.split(/\s+/)
  if (tokens.every((tk) => words.some((w) => w.startsWith(tk)))) return 60
  // compact subsequence: letters in order, with limited gaps (stops "glass" matching "lang … russian")
  let qi = 0
  let sc = 0
  let streak = 0
  let first = -1
  let last = -1
  for (let i = 0; i < s.length && qi < query.length; i++) {
    if (s[i] === query[qi]) {
      if (first < 0) first = i
      last = i
      qi++
      streak++
      sc += 1 + streak
    } else streak = 0
  }
  if (qi !== query.length) return -1
  const span = last - first + 1
  return span <= query.length * 2 + 1 ? sc : -1
}

export function CommandPalette() {
  const t = useT()
  const open = useApp((s) => s.cmdk)
  const setOpen = useApp((s) => s.setCmdk)
  const lang = useApp((s) => s.lang)
  const xray = useApp((s) => s.xray)
  const sound = useApp((s) => s.sound)
  const palette = useApp((s) => s.palette)
  const heroMode = useApp((s) => s.heroMode)
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)

  // global shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        const next = !useApp.getState().cmdk
        setOpen(next)
        sfx.click()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setOpen])

  useEffect(() => {
    lockScroll(open)
    if (open) {
      setQ('')
      setSel(0)
      window.setTimeout(() => input.current?.focus(), 30)
    }
  }, [open])

  const commands = useMemo<Cmd[]>(() => {
    const s = useApp.getState()
    const close = () => setOpen(false)
    const nav: Cmd[] = SECTIONS.map((id, i) => {
      const Icon = SECTION_ICONS[id]
      return {
        id: `nav-${id}`,
        group: t.cmdk.groups.navigate,
        label: `${t.cmdk.goTo}: ${t.nav[id]}`,
        hint: String(i + 1).padStart(2, '0'),
        icon: <Icon size={16} />,
        keywords: `${id} section раздел`,
        run: () => {
          close()
          window.setTimeout(() => scrollToId(id), 60)
        },
      }
    })
    const display: Cmd[] = [
      {
        id: 'xray',
        group: t.cmdk.groups.display,
        label: t.cmdk.xray,
        hint: xray ? 'ON' : 'OFF',
        icon: <ScanLine size={16} />,
        keywords: 'xray x-ray wireframe grid debug рентген сетка',
        active: xray,
        run: () => {
          s.toggleXray()
          close()
        },
      },
      ...(Object.keys(PALETTES) as PaletteId[]).map<Cmd>((p) => ({
        id: `theme-${p}`,
        group: t.cmdk.groups.display,
        label: `${t.cmdk.theme}: ${t.palettes[p]}`,
        icon: <span className="block h-3.5 w-3.5 rounded-full" style={{ background: PALETTES[p].accent, boxShadow: `0 0 12px ${PALETTES[p].accent}` }} />,
        keywords: `theme palette color тема цвет ${p}`,
        active: palette === p,
        run: () => s.setPalette(p),
      })),
      {
        id: 'sound',
        group: t.cmdk.groups.display,
        label: t.cmdk.sound,
        hint: sound ? 'ON' : 'OFF',
        icon: <Volume2 size={16} />,
        keywords: 'sound audio music звук музыка',
        active: sound,
        run: () => s.toggleSound(),
      },
    ]
    const scene: Cmd[] = (['chrome', 'wire', 'glass', 'storm'] as HeroMode[]).map((m) => ({
      id: `mode-${m}`,
      group: t.cmdk.groups.scene,
      label: `${t.cmdk.mode}: ${t.hero.controls.modes[m]}`,
      icon: <Sparkles size={16} />,
      keywords: `3d webgl shader mode сцена режим ${m}`,
      active: heroMode === m,
      run: () => {
        s.setHeroMode(m)
        close()
        window.setTimeout(() => scrollToId('hero'), 60)
      },
    }))
    const language: Cmd[] = [
      {
        id: 'lang',
        group: t.cmdk.groups.language,
        label: lang === 'ru' ? t.cmdk.toEn : t.cmdk.toRu,
        hint: lang === 'ru' ? 'EN' : 'RU',
        icon: <Languages size={16} />,
        keywords: 'language lang english russian язык английский русский',
        run: () => s.toggleLang(),
      },
    ]
    const actions: Cmd[] = [
      {
        id: 'run-pipeline',
        group: t.cmdk.groups.actions,
        label: t.cmdk.runPipeline,
        icon: <Play size={16} />,
        keywords: 'run simulate pipeline ai запуск симуляция конвейер',
        run: () => {
          close()
          window.setTimeout(() => {
            scrollToId('pipeline')
            s.requestPipelineRun()
          }, 60)
        },
      },
      {
        id: 'export',
        group: t.cmdk.groups.actions,
        label: t.cmdk.exportSpec,
        icon: <Download size={16} />,
        keywords: 'export download json spec скачать спецификация',
        run: () => {
          s.requestSpecExport()
          close()
        },
      },
      {
        id: 'top',
        group: t.cmdk.groups.actions,
        label: t.cmdk.top,
        icon: <ArrowUp size={16} />,
        keywords: 'top start наверх',
        run: () => {
          close()
          window.setTimeout(() => scrollToId('hero'), 60)
        },
      },
    ]
    return [...nav, ...display, ...scene, ...language, ...actions]
  }, [t, lang, xray, sound, palette, heroMode, setOpen])

  const filtered = useMemo(() => {
    if (!q.trim()) return commands
    return commands
      .map((c) => ({ c, s: Math.max(score(q, c.label), score(q, `${c.keywords ?? ''} ${c.group}`) - 5) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.c)
  }, [q, commands])

  useEffect(() => setSel(0), [q])

  useEffect(() => {
    const el = list.current?.querySelector<HTMLElement>(`[data-idx="${sel}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [sel])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSel((v) => Math.min(filtered.length - 1, v + 1))
      sfx.tick()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSel((v) => Math.max(0, v - 1))
      sfx.tick()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const c = filtered[sel]
      if (c) {
        sfx.click()
        c.run()
      }
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  // group while preserving order
  let lastGroup = ''

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[150] flex items-start justify-center px-3 pt-[12vh] sm:px-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          data-lenis-prevent
        >
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            initial={{ opacity: 0, y: -16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="glass relative w-full max-w-[640px] overflow-hidden rounded-[20px] shadow-[0_40px_120px_-30px_rgba(0,0,0,.9)]"
            style={{ background: 'rgba(14,14,19,.82)' }}
            onKeyDown={onKeyDown}
            data-xray="CommandPalette"
          >
            <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
              <Search size={17} className="shrink-0 text-[var(--accent)]" />
              <input
                ref={input}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t.cmdk.placeholder}
                className="min-w-0 flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-mute"
                aria-label={t.cmdk.placeholder}
                aria-activedescendant={filtered[sel] ? `cmd-${filtered[sel].id}` : undefined}
              />
              <kbd className="mono rounded-md border border-line px-1.5 py-0.5 text-[10px] text-mute">ESC</kbd>
            </div>
            <div ref={list} className="max-h-[min(56vh,460px)] overflow-y-auto overscroll-contain p-2" role="listbox" data-lenis-prevent>
              {filtered.length === 0 && <div className="mono px-3 py-10 text-center text-sm text-mute">{t.cmdk.empty}</div>}
              {filtered.map((c, i) => {
                const header = !q.trim() && c.group !== lastGroup ? c.group : null
                lastGroup = c.group
                return (
                  <div key={c.id}>
                    {header && <div className="tag px-3 pb-1.5 pt-3 text-[10px]">{header}</div>}
                    <button
                      id={`cmd-${c.id}`}
                      type="button"
                      role="option"
                      aria-selected={i === sel}
                      data-idx={i}
                      onPointerMove={() => i !== sel && setSel(i)}
                      onClick={() => {
                        sfx.click()
                        c.run()
                      }}
                      className={cx(
                        'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] transition-colors',
                        i === sel ? 'bg-white/[0.07] text-fg' : 'text-dim',
                      )}
                    >
                      <span className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-lg border', i === sel ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-line')}>
                        {c.icon}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{c.label}</span>
                      {c.active && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)] shadow-[0_0_10px_var(--accent)]" />}
                      {c.hint && <span className="mono shrink-0 text-[10px] text-mute">{c.hint}</span>}
                      {i === sel && <CornerDownLeft size={14} className="shrink-0 text-mute" />}
                    </button>
                  </div>
                )
              })}
            </div>
            <div className="mono flex items-center justify-between border-t border-line px-4 py-2.5 text-[10.5px] text-mute">
              <span className="truncate">{t.cmdk.hint}</span>
              <span className="flex shrink-0 items-center gap-1.5">
                <Palette size={12} /> NOEMA/CMD
              </span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
