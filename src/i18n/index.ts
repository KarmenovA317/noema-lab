import { dict } from './dict'
import { useApp } from '../store/app'

export function useT() {
  const lang = useApp((s) => s.lang)
  return dict[lang]
}

export function useLang() {
  return useApp((s) => s.lang)
}

export const fmtNumber = (n: number, lang: 'ru' | 'en', digits = 0) =>
  new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n)

/** Prices are modelled in USD; RU locale shows roubles at a fixed demo rate. */
export const RUB_RATE = 90
export const fmtMoney = (usd: number, lang: 'ru' | 'en', compact = false) =>
  lang === 'ru'
    ? new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0, notation: compact ? 'compact' : 'standard' }).format(usd * RUB_RATE)
    : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0, notation: compact ? 'compact' : 'standard' }).format(usd)

const UNITS = {
  en: { kg: 'kg', mm: 'mm', m2: 'm²', co2: 'kg CO₂e' },
  ru: { kg: 'кг', mm: 'мм', m2: 'м²', co2: 'кг CO₂-экв.' },
} as const

/** Localised unit label (kg → кг, mm → мм). */
export function unit(u: keyof (typeof UNITS)['en'], lang: 'ru' | 'en') {
  return UNITS[lang][u]
}
