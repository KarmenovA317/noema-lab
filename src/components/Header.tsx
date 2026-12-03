import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Command, ScanLine } from 'lucide-react'
import { useApp } from '../store/app'
import { useT } from '../i18n'
import { scrollToId } from '../lib/scroll'
import { SoundEq } from './SoundEq'
import { Magnetic } from './Magnetic'
import { cx, pad } from '../lib/utils'

export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <ellipse cx="16" cy="16" rx="11" ry="4.2" fill="none" stroke="var(--accent)" strokeWidth="1.6">
        <animateTransform attributeName="transform" type="rotate" from="0 16 16" to="360 16 16" dur="9s" repeatCount="indefinite" />
      </ellipse>
      <circle cx="16" cy="16" r="2.6" fill="var(--accent)" />
    </svg>
  )
}

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return (
    <span className="tabular-nums">
      {pad(now.getHours())}:{pad(now.getMinutes())}:{pad(now.getSeconds())}
    </span>
  )
}

export function Header() {
  const t = useT()
  const lang = useApp((s) => s.lang)
  const setLang = useApp((s) => s.setLang)
  const xray = useApp((s) => s.xray)
  const toggleXray = useApp((s) => s.toggleXray)
  const setCmdk = useApp((s) => s.setCmdk)
  const loaded = useApp((s) => s.loaded)
  const [scrolled, setScrolled] = useState(false)
  const isMac = useRef(typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent))

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])

  return (
    <motion.header
      initial={{ y: -80, opacity: 0 }}
      animate={loaded ? { y: 0, opacity: 1 } : {}}
      transition={{ duration: 1, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-x-0 top-0 z-[80]"
      data-xray="Header"
    >
      <div
        className={cx(
          'absolute inset-0 -z-10 transition-opacity duration-500',
          scrolled ? 'opacity-100' : 'opacity-0',
        )}
        style={{
          background: 'linear-gradient(180deg, rgba(6,6,8,.86), rgba(6,6,8,.55))',
          backdropFilter: 'blur(14px) saturate(140%)',
          WebkitBackdropFilter: 'blur(14px) saturate(140%)',
          borderBottom: '1px solid var(--line)',
        }}
      />
      <div className="container-x flex h-14 items-center justify-between gap-3 md:h-16">
        <button
          type="button"
          onClick={() => scrollToId('hero')}
          className="flex items-center gap-2.5"
          aria-label="NOEMA — top"
        >
          <Logo className="h-7 w-7 text-fg" />
          <span className="font-display text-[15px] font-semibold tracking-[0.08em]">NOEMA</span>
          <span className="tag hidden xl:inline">/ {t.brand.lab}</span>
        </button>

        <div className="mono hidden items-center gap-3 rounded-full border border-line px-3 py-1.5 text-[10.5px] uppercase tracking-[0.12em] text-dim lg:flex">
          <span className="live-dot" />
          <span>{t.header.status}</span>
          <span className="text-mute">·</span>
          <span>55.75°N 37.61°E</span>
          <span className="text-mute">·</span>
          <Clock />
        </div>

        <div className="flex items-center gap-1.5 md:gap-2">
          <Magnetic strength={0.25}>
            <button
              type="button"
              onClick={() => setCmdk(true)}
              className="flex h-9 items-center gap-2 rounded-full border border-line px-3 text-dim transition-colors hover:border-line-2 hover:text-fg"
              aria-label={t.header.search}
            >
              <Command size={14} />
              <span className="mono hidden text-[11px] sm:inline">{isMac.current ? '⌘K' : 'Ctrl K'}</span>
            </button>
          </Magnetic>
          <Magnetic strength={0.25}>
            <button
              type="button"
              onClick={toggleXray}
              aria-pressed={xray}
              title={t.header.xray}
              className={cx(
                'flex h-9 items-center gap-2 rounded-full border px-3 transition-colors',
                xray ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]' : 'border-line text-dim hover:border-line-2 hover:text-fg',
              )}
            >
              <ScanLine size={14} />
              <span className="mono hidden text-[11px] uppercase tracking-[0.1em] md:inline">{t.header.xray}</span>
            </button>
          </Magnetic>
          <SoundEq />
          <div
            role="group"
            aria-label={t.header.lang}
            className="relative flex h-9 items-center rounded-full border border-line p-0.5"
          >
            {(['ru', 'en'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className={cx('mono relative z-[1] h-full rounded-full px-2.5 text-[11px] uppercase transition-colors', lang === l ? 'text-[var(--accent-ink)]' : 'text-dim hover:text-fg')}
              >
                {lang === l && (
                  <motion.span
                    layoutId="lang-pill"
                    className="absolute inset-0 -z-[1] rounded-full bg-[var(--accent)]"
                    transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                  />
                )}
                {l}
              </button>
            ))}
          </div>
        </div>
      </div>
    </motion.header>
  )
}
