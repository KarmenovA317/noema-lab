import { useEffect, useRef } from 'react'
import { useApp } from '../store/app'
import { useT } from '../i18n'
import { sfx } from '../lib/audio'

/** Animated equalizer toggle. Bars are driven by the real AnalyserNode when sound is on. */
export function SoundEq({ className = '' }: { className?: string }) {
  const sound = useApp((s) => s.sound)
  const toggle = useApp((s) => s.toggleSound)
  const t = useT()
  const bars = useRef<Array<HTMLSpanElement | null>>([])

  useEffect(() => {
    let raf = 0
    const data = new Uint8Array(32)
    const loop = (time: number) => {
      raf = requestAnimationFrame(loop)
      const a = sfx.analyser
      if (sound && a) a.getByteFrequencyData(data)
      bars.current.forEach((b, i) => {
        if (!b) return
        let h: number
        if (sound && a) {
          const v = data[2 + i * 3] / 255
          h = 0.18 + Math.min(1, v * 1.6 + 0.12 * Math.sin(time / 180 + i))
        } else {
          h = 0.18 + 0.06 * Math.sin(time / 600 + i * 0.9)
        }
        b.style.transform = `scaleY(${h.toFixed(3)})`
      })
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [sound])

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={sound}
      aria-label={sound ? t.header.soundOn : t.header.soundOff}
      title={sound ? t.header.soundOn : t.header.soundOff}
      data-cursor-label={sound ? 'MUTE' : 'SOUND'}
      className={`group relative flex h-9 items-center gap-2 rounded-full border border-line px-3 transition-colors hover:border-line-2 ${className}`}
    >
      <span className="flex h-3.5 items-end gap-[2px]" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            ref={(el) => {
              bars.current[i] = el
            }}
            className="block h-full w-[2px] origin-bottom rounded-full"
            style={{ background: sound ? 'var(--accent)' : 'var(--fg-mute)', transform: 'scaleY(.2)' }}
          />
        ))}
      </span>
      <span className="mono hidden text-[10px] uppercase tracking-[0.14em] text-dim lg:inline">{sound ? 'ON' : 'OFF'}</span>
    </button>
  )
}
