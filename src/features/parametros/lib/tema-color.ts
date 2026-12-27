import { hoyEcuador } from '@/features/parametros/lib/validacion'

export const COLOR_TEMA_DEFECTO = '#660C6B'
export const CLAVE_COLOR_TEMA = 'APARIENCIA_COLOR_TEMA'

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/
const SUPERFICIE_CLARA = '#F8FAFC'
const SUPERFICIE_OSCURA = '#18191B'
const FONDO_SUAVE_OSCURO = '#232427'
const SATURACION_MAXIMA_OSCURA = 58

export function esHexColor(valor: string): boolean {
  return HEX_COLOR_RE.test(valor.trim())
}

export function normalizarHexColor(valor: string): string {
  const limpio = valor.trim().toUpperCase()
  return HEX_COLOR_RE.test(limpio) ? limpio : COLOR_TEMA_DEFECTO
}

export function hoyYYYYMMDD(): string {
  return hoyEcuador().replace(/-/g, '')
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizarHexColor(hex).slice(1)
  return {
    r: Number.parseInt(clean.slice(0, 2), 16),
    g: Number.parseInt(clean.slice(2, 4), 16),
    b: Number.parseInt(clean.slice(4, 6), 16),
  }
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const d = max - min
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1))
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60
    else if (max === gn) h = ((bn - rn) / d + 2) * 60
    else h = ((rn - gn) / d + 4) * 60
  }
  return { h, s: s * 100, l: l * 100 }
}

function hslToHex(h: number, s: number, l: number): string {
  const sn = Math.max(0, Math.min(100, s)) / 100
  const ln = Math.max(0, Math.min(100, l)) / 100
  const c = (1 - Math.abs(2 * ln - 1)) * sn
  const hp = ((h % 360) + 360) % 360 / 60
  const x = c * (1 - Math.abs((hp % 2) - 1))
  const [r1, g1, b1] =
    hp < 1 ? [c, x, 0]
    : hp < 2 ? [x, c, 0]
    : hp < 3 ? [0, c, x]
    : hp < 4 ? [0, x, c]
    : hp < 5 ? [x, 0, c]
    : [c, 0, x]
  const m = ln - c / 2
  const toByte = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0').toUpperCase()
  return `#${toByte(r1)}${toByte(g1)}${toByte(b1)}`
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex)
  const linearize = (channel: number) => {
    const srgb = channel / 255
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b)
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA)
  const l2 = relativeLuminance(hexB)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

/** Variante más oscura en HSL que garantiza contraste AA (>= 4.5:1) sobre fondos claros. */
export function calcularVarianteInk(hex: string): string {
  const { r, g, b } = hexToRgb(hex)
  const { h, s, l } = rgbToHsl(r, g, b)
  let targetL = Math.min(Math.max(l - 8, 8), 38)
  let candidate = hslToHex(h, s, targetL)
  while (contrastRatio(candidate, SUPERFICIE_CLARA) < 4.5 && targetL > 4) {
    targetL = Math.max(4, targetL - 2)
    candidate = hslToHex(h, s, targetL)
  }
  return candidate
}

/** Variante más clara en HSL para enlaces en modo oscuro (.dark) con contraste AA. */
export function calcularVarianteClara(hex: string): string {
  const { r, g, b } = hexToRgb(hex)
  const { h, s, l } = rgbToHsl(r, g, b)
  let targetL = Math.max(l, 66)
  let candidate = hslToHex(h, s, targetL)
  while (contrastRatio(candidate, SUPERFICIE_OSCURA) < 4.5 && targetL < 92) {
    targetL = Math.min(92, targetL + 2)
    candidate = hslToHex(h, s, targetL)
  }
  return candidate
}

/**
 * Color primario para el modo oscuro: el institucional, aclarado sólo lo necesario para que un botón
 * se distinga de cualquier fondo oscuro (>= 3:1) y su texto se lea (>= 4.5:1). Al aclararlo se limita
 * la saturación: un tono intenso sobre fondo casi negro deslumbra.
 */
export function calcularPrimarioOscuro(hex: string): string {
  const { r, g, b } = hexToRgb(hex)
  const { h, s: saturacion, l } = rgbToHsl(r, g, b)
  const s = Math.min(saturacion, SATURACION_MAXIMA_OSCURA)
  let candidate = normalizarHexColor(hex)
  let targetL = l
  while (
    targetL < 96 &&
    (contrastRatio(candidate, FONDO_SUAVE_OSCURO) < 3 ||
      contrastRatio(candidate, calcularTextoSobrePrimario(candidate)) < 4.5)
  ) {
    targetL += 0.5
    candidate = hslToHex(h, s, targetL)
  }
  return candidate
}

/** Texto legible (#FFFFFF o #0F172A) sobre el color primario elegido. */
export function calcularTextoSobrePrimario(hex: string): '#FFFFFF' | '#0F172A' {
  const normalized = normalizarHexColor(hex)
  return contrastRatio(normalized, '#FFFFFF') >= contrastRatio(normalized, '#0F172A') ? '#FFFFFF' : '#0F172A'
}

export function aplicarTemaInstitucional(colorHex: string, target: HTMLElement = document.documentElement) {
  const color = normalizarHexColor(colorHex)
  target.style.setProperty('--brand-amber', color)
  target.style.setProperty('--brand-amber-ink', calcularVarianteInk(color))
  target.style.setProperty('--brand-amber-light', calcularVarianteClara(color))
  target.style.setProperty('--brand-on-primary', calcularTextoSobrePrimario(color))
  const primarioOscuro = calcularPrimarioOscuro(color)
  target.style.setProperty('--brand-amber-night', primarioOscuro)
  target.style.setProperty('--brand-on-primary-night', calcularTextoSobrePrimario(primarioOscuro))
}

export function limpiarTemaInstitucional(target: HTMLElement = document.documentElement) {
  target.style.removeProperty('--brand-amber')
  target.style.removeProperty('--brand-amber-ink')
  target.style.removeProperty('--brand-amber-light')
  target.style.removeProperty('--brand-on-primary')
  target.style.removeProperty('--brand-amber-night')
  target.style.removeProperty('--brand-on-primary-night')
}
