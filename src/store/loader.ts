import { create } from 'zustand'

export interface LoadTask {
  id: string
  label: string
  weight: number
  progress: number // 0..1
}

interface LoaderState {
  tasks: Record<string, LoadTask>
  register: (id: string, label: string, weight?: number) => void
  update: (id: string, progress: number) => void
  done: (id: string) => void
}

export const useLoader = create<LoaderState>((set) => ({
  tasks: {},
  register: (id, label, weight = 1) =>
    set((s) => (s.tasks[id] ? s : { tasks: { ...s.tasks, [id]: { id, label, weight, progress: 0 } } })),
  update: (id, progress) =>
    set((s) => {
      const t = s.tasks[id]
      if (!t || t.progress >= progress) return s
      return { tasks: { ...s.tasks, [id]: { ...t, progress: Math.min(1, progress) } } }
    }),
  done: (id) =>
    set((s) => {
      const t = s.tasks[id]
      if (!t) return s
      return { tasks: { ...s.tasks, [id]: { ...t, progress: 1 } } }
    }),
}))

// Pre-register boot tasks so the preloader knows the full workload from frame 0.
const boot: Array<[string, string, number]> = [
  ['fonts', 'typeface.unbounded+manrope+jetbrains', 2],
  ['webgl', 'webgl2.context.init', 1],
  ['shaders', 'glsl.compile[chrome,wire,glass,storm]', 3],
  ['scene', 'scene.first-frame', 1],
  ['audio', 'webaudio.synth.graph', 0.5],
  ['dom', 'dom.kinetic-typography', 1],
]
boot.forEach(([id, label, w]) => useLoader.getState().register(id, label, w))

export const loaderProgress = (tasks: Record<string, LoadTask>) => {
  const list = Object.values(tasks)
  const total = list.reduce((a, t) => a + t.weight, 0) || 1
  return list.reduce((a, t) => a + t.weight * t.progress, 0) / total
}
