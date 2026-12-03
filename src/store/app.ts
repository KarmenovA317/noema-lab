import { create } from 'zustand'
import { sfx } from '../lib/audio'

export type Lang = 'ru' | 'en'
export type HeroMode = 'chrome' | 'wire' | 'glass' | 'storm'
export type PaletteId = 'acid' | 'plasma' | 'glacier' | 'ember'
export type SectionId = 'hero' | 'lab' | 'configurator' | 'pipeline' | 'analytics' | 'architect' | 'contact'

export const SECTIONS: SectionId[] = ['hero', 'lab', 'configurator', 'pipeline', 'analytics', 'architect', 'contact']

export interface Palette {
  id: PaletteId
  accent: string
  accent2: string
  /** 3 colors for the WebGL scene */
  gl: [string, string, string]
  /** chart pair [after, before] — validated (OKLCH band, chroma, CVD ΔE) against the dark chart surface */
  chart: [string, string]
}

export const PALETTES: Record<PaletteId, Palette> = {
  acid: { id: 'acid', accent: '#d4ff3a', accent2: '#7c5cff', gl: ['#d4ff3a', '#7c5cff', '#0a0a1a'], chart: ['#86a314', '#7a5cf0'] },
  plasma: { id: 'plasma', accent: '#ff5ad7', accent2: '#5b8cff', gl: ['#ff5ad7', '#5b8cff', '#12061a'], chart: ['#e04bbd', '#5b8cff'] },
  glacier: { id: 'glacier', accent: '#6fe7ff', accent2: '#b49cff', gl: ['#6fe7ff', '#b49cff', '#04101a'], chart: ['#22a3bf', '#8f73f0'] },
  ember: { id: 'ember', accent: '#ff7a2f', accent2: '#ffd36e', gl: ['#ff7a2f', '#ffd36e', '#1a0a04'], chart: ['#e0661f', '#7a6df2'] },
}

interface AppState {
  lang: Lang
  setLang: (l: Lang) => void
  toggleLang: () => void

  palette: PaletteId
  setPalette: (p: PaletteId) => void

  heroMode: HeroMode
  setHeroMode: (m: HeroMode) => void
  simSpeed: number
  setSimSpeed: (v: number) => void

  xray: boolean
  toggleXray: () => void

  sound: boolean
  toggleSound: () => void

  cmdk: boolean
  setCmdk: (v: boolean) => void

  loaded: boolean
  setLoaded: () => void

  activeSection: SectionId
  setActiveSection: (s: SectionId) => void

  /** incremented to request a pipeline run from anywhere (e.g. Cmd+K) */
  pipelineRunToken: number
  requestPipelineRun: () => void
  /** incremented to request a configurator spec download */
  specExportToken: number
  requestSpecExport: () => void
}

const initialLang = (): Lang => {
  try {
    const saved = localStorage.getItem('noema.lang')
    if (saved === 'ru' || saved === 'en') return saved
  } catch {
    /* ignore */
  }
  return navigator.language?.toLowerCase().startsWith('ru') ? 'ru' : 'en'
}

export const useApp = create<AppState>((set, get) => ({
  lang: initialLang(),
  setLang: (lang) => {
    try {
      localStorage.setItem('noema.lang', lang)
    } catch {
      /* ignore */
    }
    document.documentElement.lang = lang
    set({ lang })
    sfx.click()
  },
  toggleLang: () => get().setLang(get().lang === 'ru' ? 'en' : 'ru'),

  palette: 'acid',
  setPalette: (palette) => {
    set({ palette })
    sfx.blip(Object.keys(PALETTES).indexOf(palette) + 2)
  },

  heroMode: 'chrome',
  setHeroMode: (heroMode) => {
    if (heroMode === get().heroMode) return
    set({ heroMode })
    sfx.whoosh()
  },
  simSpeed: 1,
  setSimSpeed: (simSpeed) => set({ simSpeed }),

  xray: false,
  toggleXray: () => {
    const xray = !get().xray
    set({ xray })
    sfx.toggle(xray)
  },

  sound: false,
  toggleSound: () => {
    const sound = !get().sound
    set({ sound })
    if (sound) void sfx.enable()
    else sfx.disable()
  },

  cmdk: false,
  setCmdk: (cmdk) => set({ cmdk }),

  loaded: false,
  setLoaded: () => set({ loaded: true }),

  activeSection: 'hero',
  setActiveSection: (activeSection) => set({ activeSection }),

  pipelineRunToken: 0,
  requestPipelineRun: () => set((s) => ({ pipelineRunToken: s.pipelineRunToken + 1 })),
  specExportToken: 0,
  requestSpecExport: () => set((s) => ({ specExportToken: s.specExportToken + 1 })),
}))
