import { useEffect, useRef, useState } from 'react'

/** Eases a number toward its latest value (cubic out). */
export function useTweened(value: number, ms = 650) {
  const [v, setV] = useState(value)
  const cur = useRef(value)
  useEffect(() => {
    const from = cur.current
    const start = performance.now()
    let raf = 0
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / ms)
      const e = 1 - Math.pow(1 - p, 3)
      cur.current = from + (value - from) * e
      setV(cur.current)
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, ms])
  return v
}

/** Tweens a whole numeric series; resamples when the length changes. */
export function useTweenedSeries(values: number[], ms = 750) {
  const [v, setV] = useState(values)
  const cur = useRef(values)
  const key = values.join(',')
  useEffect(() => {
    const target = values
    const prev = cur.current
    const from = target.map((_, i) => {
      if (prev.length === target.length) return prev[i]
      const f = (i / Math.max(1, target.length - 1)) * (prev.length - 1)
      const a = Math.floor(f)
      const b = Math.min(prev.length - 1, a + 1)
      return prev[a] + (prev[b] - prev[a]) * (f - a)
    })
    const start = performance.now()
    let raf = 0
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / ms)
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2
      cur.current = target.map((t, i) => from[i] + (t - from[i]) * e)
      setV(cur.current)
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ms])
  return v
}

export function useInView<T extends Element>(rootMargin = '0px') {
  const ref = useRef<T>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { rootMargin })
    io.observe(el)
    return () => io.disconnect()
  }, [rootMargin])
  return [ref, inView] as const
}
