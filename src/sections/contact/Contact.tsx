import { useEffect, useState } from 'react'
import { ArrowUpRight, Command, ScanLine } from 'lucide-react'
import { useT, useLang } from '../../i18n'
import { KineticText } from '../../components/Kinetic'
import { Magnetic } from '../../components/Magnetic'
import { useApp } from '../../store/app'
import { scrollToId } from '../../lib/scroll'
import { sfx } from '../../lib/audio'

function LocalTime() {
  const lang = useLang()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  return <span className="tabular-nums">{now.toLocaleTimeString(lang === 'ru' ? 'ru-RU' : 'en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
}

export function Contact() {
  const t = useT()
  const lang = useLang()
  const C = t.contact
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
  const items = [...C.marquee, ...C.marquee]

  return (
    <section id="contact" className="relative overflow-hidden pt-24 md:pt-36" data-xray="ContactSection">
      {/* glow */}
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[30%] h-[60vmin] w-[90vmin] -translate-x-1/2 rounded-full opacity-25 blur-[120px]" style={{ background: 'radial-gradient(closest-side, var(--accent), transparent)' }} />

      <div className="container-x relative">
        <div className="tag mb-6 flex items-center gap-3">
          <span className="h-px w-8 bg-[var(--accent)]" /> 07/07 — {t.nav.contact}
        </div>
        <KineticText
          lines={C.title}
          proximity
          className="font-display text-[clamp(38px,8.4vw,136px)] leading-[0.95] tracking-[-0.025em]"
          lineClassName={(i) => (i === 1 ? 'text-[var(--accent)]' : '')}
        />
        <div className="mt-10 flex flex-col items-start gap-8 md:mt-14 md:flex-row md:items-end md:justify-between">
          <p className="max-w-[44ch] text-[16px] leading-relaxed text-dim md:text-[18px]">{C.lead}</p>
          <Magnetic strength={0.3}>
            <a
              href={`mailto:${C.email}`}
              data-cursor="link"
              data-cursor-label={C.cta}
              onClick={() => sfx.click()}
              className="group flex items-center gap-4 rounded-full bg-[var(--accent)] py-3 pl-7 pr-3 text-[15px] font-semibold text-[var(--accent-ink)] md:text-[17px]"
              data-xray="CTA"
            >
              {C.cta}
              <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--accent-ink)] text-[var(--accent)] transition-transform duration-500 group-hover:rotate-45">
                <ArrowUpRight size={20} />
              </span>
            </a>
          </Magnetic>
        </div>
        <a href={`mailto:${C.email}`} className="mono mt-6 inline-block text-[13px] text-mute underline-offset-4 hover:text-fg hover:underline">
          {C.email}
        </a>
      </div>

      {/* marquee */}
      <div className="relative mt-20 border-y border-line py-5 md:mt-28" aria-hidden data-xray="Marquee">
        <div className="flex w-max animate-[marquee_38s_linear_infinite] gap-10 whitespace-nowrap hover:[animation-play-state:paused]">
          {items.map((s, i) => (
            <span key={i} className="font-display flex items-center gap-10 text-[clamp(22px,3vw,40px)] text-fg/80">
              {s}
              <span className="h-2 w-2 rotate-45 bg-[var(--accent)]" />
            </span>
          ))}
        </div>
      </div>

      {/* footer */}
      <footer className="container-x grid gap-8 pb-32 pt-10 text-[12.5px] text-mute sm:grid-cols-2 lg:grid-cols-4" data-xray="Footer">
        <div className="flex flex-col gap-2">
          <span className="font-display text-[15px] tracking-[0.18em] text-fg">NOEMA</span>
          <span>{C.rights}</span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="tag text-[10px]">{C.localTime}</span>
          <span className="mono text-fg">
            <LocalTime />
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="tag text-[10px]">{C.build}</span>
          <span className="mono text-fg">v1.0 · {import.meta.env.MODE} · React 19 · three r{__THREE_REV__}</span>
        </div>
        <div className="flex flex-col gap-2">
          <span className="tag text-[10px]">{C.shortcuts}</span>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => useApp.getState().setCmdk(true)} className="mono flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-fg hover:border-line-2">
              {isMac ? <Command size={12} /> : 'Ctrl'} K
            </button>
            <button type="button" onClick={() => useApp.getState().toggleXray()} className="mono flex items-center gap-1.5 rounded-md border border-line px-2 py-1 text-fg hover:border-line-2">
              <ScanLine size={12} /> X-Ray
            </button>
            <button type="button" onClick={() => scrollToId('hero')} className="mono rounded-md border border-line px-2 py-1 text-fg hover:border-line-2">
              ↑ {lang === 'ru' ? 'Наверх' : 'Top'}
            </button>
          </div>
        </div>
      </footer>
    </section>
  )
}
