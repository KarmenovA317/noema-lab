import { useRef, type ReactNode, type PointerEvent as RPointerEvent } from 'react'
import { motion } from 'framer-motion'
import { cx, isTouch } from '../lib/utils'

interface Props {
  children: ReactNode
  className?: string
  tilt?: boolean
  onClick?: () => void
  xray?: string
  cursor?: string
  cursorLabel?: string
  as?: 'div' | 'button'
  ariaLabel?: string
}

/** Card with cursor-tracked spotlight border, inner glow, 3D tilt and tactile press. */
export function SpotlightCard({ children, className, tilt = false, onClick, xray, cursor, cursorLabel, as = 'div', ariaLabel }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const touch = useRef(isTouch())

  const onMove = (e: RPointerEvent) => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const x = e.clientX - r.left
    const y = e.clientY - r.top
    el.style.setProperty('--mx', `${x}px`)
    el.style.setProperty('--my', `${y}px`)
    if (tilt && !touch.current) {
      const rx = ((y / r.height) - 0.5) * -6
      const ry = ((x / r.width) - 0.5) * 8
      el.style.transform = `perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg)`
    }
  }
  const onEnter = () => ref.current?.style.setProperty('--spot-o', '1')
  const onLeave = () => {
    const el = ref.current
    if (!el) return
    el.style.setProperty('--spot-o', '0')
    if (tilt) el.style.transform = 'perspective(900px) rotateX(0deg) rotateY(0deg)'
  }

  const Comp = as === 'button' ? motion.button : motion.div

  return (
    <Comp
      ref={ref as never}
      onPointerMove={onMove}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      onClick={onClick}
      whileTap={onClick ? { scale: 0.985 } : undefined}
      data-xray={xray}
      data-cursor={cursor}
      data-cursor-label={cursorLabel}
      aria-label={ariaLabel}
      className={cx('spot panel relative overflow-hidden text-left', className)}
      style={{ transition: 'transform .5s cubic-bezier(.2,.8,.2,1)', transformStyle: 'preserve-3d' }}
    >
      <span className="spot-glow" aria-hidden />
      <span className="spot-border" aria-hidden />
      <div className="relative z-[1] h-full">{children}</div>
    </Comp>
  )
}
