import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'
import { isTouch } from '../lib/utils'

type Kind = 'default' | 'drag' | 'explore' | 'link' | 'hidden' | 'text'

/**
 * Smart cursor: lerped ring + dot, context states driven by [data-cursor] attributes.
 * data-cursor="drag|explore|link|hidden", optional data-cursor-label="…".
 */
export function Cursor() {
  const t = useT()
  const dot = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const [kind, setKind] = useState<Kind>('default')
  const [label, setLabel] = useState('')
  const [enabled] = useState(() => !isTouch())

  useEffect(() => {
    if (!enabled) return
    document.documentElement.classList.add('has-cursor')
    const target = { x: window.innerWidth / 2, y: window.innerHeight / 2 }
    const ringPos = { ...target }
    let shown = false
    let down = false
    let raf = 0
    let lastKind: Kind = 'default'
    let lastLabel = ''

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      target.x = e.clientX
      target.y = e.clientY
      if (!shown) {
        shown = true
        ringPos.x = target.x
        ringPos.y = target.y
        dot.current?.style.setProperty('opacity', '1')
        ring.current?.style.setProperty('opacity', '1')
      }
    }
    const onOver = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.('[data-cursor], a, button, input, select, textarea, [role="button"]')
      let k: Kind = 'default'
      let l = ''
      if (el) {
        const dc = el.getAttribute('data-cursor') as Kind | null
        if (dc) k = dc
        else if (el.matches('input[type="text"], textarea')) k = 'text'
        else k = 'link'
        l = el.getAttribute('data-cursor-label') ?? ''
      }
      if (k !== lastKind || l !== lastLabel) {
        lastKind = k
        lastLabel = l
        setKind(k)
        setLabel(l)
      }
    }
    const onLeave = () => {
      shown = false
      dot.current?.style.setProperty('opacity', '0')
      ring.current?.style.setProperty('opacity', '0')
    }
    const onDown = () => (down = true)
    const onUp = () => (down = false)

    const loop = () => {
      ringPos.x += (target.x - ringPos.x) * 0.2
      ringPos.y += (target.y - ringPos.y) * 0.2
      if (dot.current) dot.current.style.transform = `translate3d(${target.x}px, ${target.y}px, 0) translate(-50%, -50%)`
      if (ring.current)
        ring.current.style.transform = `translate3d(${ringPos.x}px, ${ringPos.y}px, 0) translate(-50%, -50%) scale(${down ? 0.82 : 1})`
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerover', onOver, { passive: true })
    document.documentElement.addEventListener('pointerleave', onLeave)
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointerup', onUp)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerover', onOver)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      document.documentElement.classList.remove('has-cursor')
    }
  }, [enabled])

  if (!enabled) return null

  const text =
    label ||
    (kind === 'drag' ? t.cursor.drag : kind === 'explore' ? t.cursor.explore : '')

  const size =
    kind === 'drag' ? 104 : kind === 'explore' ? 88 : kind === 'link' ? 52 : kind === 'text' ? 4 : kind === 'hidden' ? 0 : 34
  const filled = kind === 'explore' || kind === 'drag'

  return (
    <>
      <div
        ref={ring}
        aria-hidden
        className="pointer-events-none fixed left-0 top-0 z-[200] grid place-items-center rounded-full opacity-0"
        style={{
          width: size,
          height: kind === 'text' ? 26 : size,
          transition: 'width .35s cubic-bezier(.2,.8,.2,1), height .35s cubic-bezier(.2,.8,.2,1), background .3s, border-color .3s, opacity .3s',
          border: `1px solid ${filled ? 'transparent' : 'color-mix(in srgb, var(--fg) 55%, transparent)'}`,
          background: kind === 'explore' ? 'var(--accent)' : kind === 'drag' ? 'color-mix(in srgb, var(--accent) 16%, transparent)' : 'transparent',
          backdropFilter: kind === 'drag' ? 'blur(4px)' : undefined,
          borderRadius: kind === 'text' ? 2 : 999,
        }}
      >
        {text && (
          <span
            className="mono whitespace-nowrap px-2 text-center text-[9.5px] font-medium uppercase tracking-[0.14em]"
            style={{ color: kind === 'explore' ? 'var(--accent-ink)' : 'var(--accent)' }}
          >
            {text}
          </span>
        )}
      </div>
      <div
        ref={dot}
        aria-hidden
        className="pointer-events-none fixed left-0 top-0 z-[201] h-[6px] w-[6px] rounded-full bg-[var(--accent)] opacity-0"
        style={{ transition: 'opacity .2s, scale .25s', scale: kind === 'link' || kind === 'explore' || kind === 'drag' ? '0' : '1' }}
      />
    </>
  )
}
