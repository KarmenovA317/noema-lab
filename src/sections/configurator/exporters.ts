import type { Dict } from '../../i18n/dict'
import { fmtMoney, fmtNumber, unit } from '../../i18n'
import type { Lang } from '../../store/app'
import { downloadFile } from '../../lib/utils'
import { MATERIALS, type Config, type Results } from './model'

export function specObject(cfg: Config, r: Results, t: Dict, lang: Lang) {
  return {
    product: t.config.product,
    id: `FORMA-${cfg.width}x${cfg.height}x${cfg.depth}-${cfg.sections}S${cfg.shelves}`,
    generatedAt: new Date().toISOString(),
    units: { length: 'mm', weight: 'kg', volume: 'L', currency: lang === 'ru' ? 'RUB' : 'USD' },
    configuration: {
      dimensions: { width: cfg.width, height: cfg.height, depth: cfg.depth },
      sections: cfg.sections,
      shelvesPerSection: cfg.shelves,
      material: { id: cfg.material, name: t.config.materials[cfg.material], thicknessMm: MATERIALS[cfg.material].t },
      tier: { id: cfg.tier, name: t.config.tiers[cfg.tier] },
      options: Object.fromEntries(Object.entries(cfg.options).map(([k, v]) => [k, v])),
    },
    results: {
      price: fmtMoney(r.price, lang),
      breakdown: {
        panels: fmtMoney(r.breakdown.panels, lang),
        hardware: fmtMoney(r.breakdown.hardware, lang),
        options: fmtMoney(r.breakdown.options, lang),
        finish: fmtMoney(r.breakdown.finish, lang),
      },
      weightKg: +r.weight.toFixed(1),
      loadPerShelfKg: +r.loadPerShelf.toFixed(1),
      loadTotalKg: +r.loadTotal.toFixed(0),
      leadTimeDays: r.leadDays,
      panelAreaM2: +r.area.toFixed(2),
      sheets: r.sheets,
      sheetYieldPct: +r.yieldPct.toFixed(1),
      storageVolumeL: +r.volumeL.toFixed(0),
      co2Kg: +r.co2.toFixed(1),
      parts: r.parts,
    },
  }
}

export function exportJSON(cfg: Config, r: Results, t: Dict, lang: Lang) {
  const spec = specObject(cfg, r, t, lang)
  downloadFile(`${spec.id}.json`, JSON.stringify(spec, null, 2), 'application/json')
}

export function specText(cfg: Config, r: Results, t: Dict, lang: Lang) {
  const s = specObject(cfg, r, t, lang)
  const R = t.config.res
  const line = '─'.repeat(44)
  const row = (k: string, v: string) => `${k.padEnd(24, '.')} ${v}`
  return [
    `NOEMA LAB · ${t.config.product}`,
    s.id,
    line,
    row(t.config.width, `${cfg.width} mm`),
    row(t.config.height, `${cfg.height} mm`),
    row(t.config.depth, `${cfg.depth} mm`),
    row(t.config.sections, `${cfg.sections}`),
    row(t.config.shelves, `${cfg.shelves}`),
    row(t.config.groups.material, `${t.config.materials[cfg.material]} (${MATERIALS[cfg.material].t} mm)`),
    row(t.config.groups.tier, t.config.tiers[cfg.tier]),
    row(
      t.config.groups.options,
      (Object.keys(cfg.options) as Array<keyof Config['options']>)
        .filter((k) => cfg.options[k])
        .map((k) => t.config.options[k])
        .join(', ') || '—',
    ),
    line,
    row(R.price, fmtMoney(r.price, lang)),
    row(`  ${R.panels}`, fmtMoney(r.breakdown.panels, lang)),
    row(`  ${R.hardware}`, fmtMoney(r.breakdown.hardware, lang)),
    row(`  ${R.options}`, fmtMoney(r.breakdown.options, lang)),
    row(`  ${R.finish}`, fmtMoney(r.breakdown.finish, lang)),
    row(R.weight, `${fmtNumber(r.weight, lang, 1)} ${unit('kg', lang)}`),
    row(R.load, `${fmtNumber(r.loadPerShelf, lang, 0)} ${unit('kg', lang)} ${R.perShelf}`),
    row(R.lead, `${r.leadDays} ${R.days}`),
    row(R.area, `${fmtNumber(r.area, lang, 2)} m²`),
    row(R.yield, `${fmtNumber(r.yieldPct, lang, 1)} % (${r.sheets} ${R.sheets})`),
    row(R.volume, `${fmtNumber(r.volumeL, lang, 0)} ${R.liters}`),
    row(R.co2, `${fmtNumber(r.co2, lang, 1)} ${unit('co2', lang)}`),
    row(R.parts, `${r.parts}`),
    line,
    s.generatedAt,
  ].join('\n')
}

export function exportTXT(cfg: Config, r: Results, t: Dict, lang: Lang) {
  const s = specObject(cfg, r, t, lang)
  downloadFile(`${s.id}.txt`, specText(cfg, r, t, lang))
}

/** Opens a print-ready A4 card with the live drawing (vector) and the spec table. */
export function printCard(cfg: Config, r: Results, t: Dict, lang: Lang) {
  const svg = document.getElementById('blueprint-svg')
  const svgMarkup = svg ? svg.outerHTML : ''
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#000'
  const text = specText(cfg, r, t, lang)
  const win = window.open('', '_blank', 'width=900,height=1100')
  if (!win) return false
  win.document.write(`<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${t.config.product}</title>
<style>
  :root{--accent:${accent};--bp-ink:#111;--bp-ink-dim:#666;--bp-fill:#f3f3f0;--bp-text:#111;--bp-text-dim:#666;--bp-grid:rgba(0,0,0,.05);--bp-grid-major:rgba(0,0,0,.09);--font-mono:ui-monospace,Menlo,monospace}
  *{box-sizing:border-box} body{margin:0;padding:32px;font:13px/1.5 ui-sans-serif,system-ui,-apple-system,sans-serif;color:#111;background:#fff}
  header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #111;padding-bottom:12px}
  h1{font-size:22px;margin:0;letter-spacing:-.01em} .tag{font:11px ui-monospace,Menlo,monospace;letter-spacing:.12em;text-transform:uppercase;color:#666}
  .bp{height:420px;border:1px solid #111;margin:18px 0;position:relative} .bp svg{width:100%;height:100%}
  pre{font:12px/1.6 ui-monospace,Menlo,monospace;background:#fafaf7;border:1px solid #ddd;padding:16px;white-space:pre-wrap}
  .price{font-size:30px;font-weight:700} @media print{body{padding:12mm}}
</style></head><body>
<header><div><div class="tag">NOEMA LAB · ${t.config.bp.title}</div><h1>${t.config.product}</h1></div><div class="price">${fmtMoney(r.price, lang)}</div></header>
<div class="bp">${svgMarkup}</div>
<pre>${text.replace(/</g, '&lt;')}</pre>
<script>setTimeout(function(){window.focus();window.print()},350)</script>
</body></html>`)
  win.document.close()
  return true
}
