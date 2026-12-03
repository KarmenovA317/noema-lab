import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Atom, Box, Diamond, Smartphone, Sparkles, Zap } from 'lucide-react'
import { PALETTES, useApp, type HeroMode, type PaletteId } from '../../store/app'
import { useT } from '../../i18n'
import { runtime } from '../../lib/runtime'
import { sfx } from '../../lib/audio'
import { clamp, cx, isTouch } from '../../lib/utils'

const MODE_ICONS: Record<HeroMode, typeof Atom> = { chrome: Sparkles, wire: Atom, glass: Diamond, storm: Box }

type OrientationCtor = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> }

export function HeroControls({ onPulse }: { onPulse: () => void }) {
  const t = useT()
  const mode = useApp((s) => s.heroMode)
  const setMode = useApp((s) => s.setHeroMode)
  const palette = useApp((s) => s.palette)
  const setPalette = useApp((s) => s.setPalette)
  const speed = useApp((s) => s.simSpeed)
  const setSpeed = useApp((s) => s.setSimSpeed)
  const [gyroAvail] = useState(() => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window && isTouch())
  const [gyro, setGyro] = useState(false)

  useEffect(() => {
    if (!gyro) return
    const on = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return
      runtime.gyro.x = clamp(e.gamma / 30, -1, 1)
      runtime.gyro.y = clamp(-(e.beta - 50) / 30, -1, 1)
      runtime.gyro.active = true
    }
    window.addEventListener('deviceorientation', on)
    return () => {
      window.removeEventListener('deviceorientation', on)
      runtime.gyro.active = false
    }
  }, [gyro])

  const enableGyro = async () => {
    if (gyro) {
      setGyro(false)
      return
    }
    const C = window.DeviceOrientationEvent as OrientationCtor
    try {
      if (typeof C.requestPermission === 'function') {
        const res = await C.requestPermission()
        if (res !== 'granted') return
      }
      setGyro(true)
      sfx.toggle(true)
    } catch {
      /* permission denied */
    }
  }

  const modes: HeroMode[] = ['chrome', 'wire', 'glass', 'storm']

  return (
    <div className="glass pointer-events-auto relative w-full rounded-[20px] p-3.5 sm:p-4" data-xray="HeroControls" data-cursor="default">
      <div className="mb-3 flex items-center justify-between">
        <span className="tag flex items-center gap-2">
          <span className="live-dot" /> {t.hero.controls.title}
        </span>
        <span className="mono text-[10px] text-mute">M/01</span>
      </div>

      <div className="tag mb-1.5 text-[10px]">{t.hero.controls.mode}</div>
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={t.hero.controls.mode}>
        {modes.map((m) => {
          const Icon = MODE_ICONS[m]
          const active = mode === m
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setMode(m)}
              onPointerEnter={() => sfx.tick()}
              className={cx(
                'relative flex items-center gap-2 overflow-hidden rounded-xl border px-2.5 py-2 text-left text-[12px] leading-tight transition-colors',
                active ? 'border-[var(--accent)] text-fg' : 'border-line text-dim hover:border-line-2 hover:text-fg',
              )}
            >
              {active && <motion.span layoutId="mode-bg" className="absolute inset-0 -z-0 bg-[color-mix(in_srgb,var(--accent)_12%,transparent)]" />}
              <Icon size={14} className={cx('relative shrink-0', active && 'text-[var(--accent)]')} />
              <span className="relative">{t.hero.controls.modes[m]}</span>
            </button>
          )
        })}
      </div>
      <div className="relative mt-2 h-[30px] overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.p
            key={mode + t.hero.controls.modeDesc[mode]}
            initial={{ y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -12, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="mono text-[10px] leading-snug text-mute"
          >
            {t.hero.controls.modeDesc[mode]}
          </motion.p>
        </AnimatePresence>
      </div>

      <div className="mt-3 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-3">
        <span className="tag text-[10px]">{t.hero.controls.palette}</span>
        <div className="flex justify-end gap-1.5" role="radiogroup" aria-label={t.hero.controls.palette}>
          {(Object.keys(PALETTES) as PaletteId[]).map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={palette === p}
              aria-label={t.palettes[p]}
              title={t.palettes[p]}
              onClick={() => setPalette(p)}
              className={cx('grid h-7 w-7 place-items-center rounded-full border transition-transform hover:scale-110', palette === p ? 'border-fg' : 'border-transparent')}
            >
              <span
                className="block h-4 w-4 rounded-full"
                style={{ background: `linear-gradient(135deg, ${PALETTES[p].accent}, ${PALETTES[p].accent2})`, boxShadow: palette === p ? `0 0 14px ${PALETTES[p].accent}` : undefined }}
              />
            </button>
          ))}
        </div>
        <label htmlFor="sim-speed" className="tag text-[10px]">
          {t.hero.controls.speed}
        </label>
        <div className="flex items-center gap-2">
          <input
            id="sim-speed"
            type="range"
            min={0}
            max={3}
            step={0.05}
            value={speed}
            onChange={(e) => {
              setSpeed(+e.target.value)
              sfx.tick()
            }}
            className="slider"
            style={{ ['--fill' as string]: `${(speed / 3) * 100}%` }}
          />
          <span className="mono w-11 shrink-0 text-right text-[11px] tabular-nums text-fg">{speed.toFixed(2)}×</span>
        </div>
      </div>

      <div className="mt-3 flex gap-1.5">
        <button
          type="button"
          onClick={onPulse}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-3 py-2 text-[12px] font-semibold text-[var(--accent-ink)] transition-transform active:scale-95"
        >
          <Zap size={14} /> {t.hero.controls.pulse}
        </button>
        {gyroAvail && (
          <button
            type="button"
            onClick={enableGyro}
            aria-pressed={gyro}
            className={cx('flex items-center gap-2 rounded-xl border px-3 py-2 text-[12px]', gyro ? 'border-[var(--accent)] text-[var(--accent)]' : 'border-line text-dim')}
          >
            <Smartphone size={14} /> {gyro ? t.hero.controls.gyroOn : t.hero.controls.gyro}
          </button>
        )}
      </div>
      <p className="mono mt-2.5 hidden text-[10px] text-mute sm:block">{t.hero.controls.hint}</p>
    </div>
  )
}
