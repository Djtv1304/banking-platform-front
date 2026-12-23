import { describe, expect, it } from 'vitest'

import {
  calcularPrimarioOscuro,
  calcularTextoSobrePrimario,
  COLOR_TEMA_DEFECTO,
  contrastRatio,
} from '@/features/parametros/lib/tema-color'
import css from '@/styles/index.css?raw'

/** Variables declaradas en todos los bloques con ese selector; el último gana, como en la hoja de estilos. */
function variables(selector: string) {
  const mapa = new Map<string, string>()
  for (const [, cuerpo] of css.matchAll(new RegExp(`^${selector.replace('.', '\\.')} \\{([^}]*)\\}`, 'gm'))) {
    for (const [, nombre, valor] of cuerpo.matchAll(/--([\w-]+):\s*([^;]+);/g)) mapa.set(nombre, valor.trim())
  }
  return mapa
}

const claro = variables(':root')
const oscuro = new Map([...claro, ...variables('.dark')])

function color(tema: Map<string, string>, nombre: string): string {
  const valor = tema.get(nombre)
  if (!valor) throw new Error(`Falta la variable --${nombre}`)
  const referencia = /^var\(--([\w-]+)\)$/.exec(valor)
  return referencia ? color(tema, referencia[1]) : valor
}

/** Color que resulta de pintar `encima` con esa opacidad sobre `fondo` (utilidades del tipo `bg-primary/15`). */
function mezclar(encima: string, fondo: string, opacidad: number) {
  const canal = (hex: string, i: number) => Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
  return '#' + [0, 1, 2]
    .map(i => Math.round(canal(encima, i) * opacidad + canal(fondo, i) * (1 - opacidad)).toString(16).padStart(2, '0'))
    .join('')
}

const FONDOS = ['card', 'panel', 'field', 'muted', 'popover']

describe.each([['claro', claro], ['oscuro', oscuro]] as const)('contraste del modo %s', (modo, tema) => {
  const de = (nombre: string) => color(tema, nombre)

  it.each(FONDOS)('el texto se lee sobre «%s»', (fondo) => {
    for (const texto of ['foreground', 'heading', 'muted-foreground', 'link', 'destructive']) {
      expect(contrastRatio(de(texto), de(fondo)), texto).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('el texto se lee sobre los fondos suaves de marca y de error', () => {
    for (const fondo of ['card', 'panel']) {
      const marca = mezclar(de('primary'), de(fondo), 0.15)
      for (const texto of ['foreground', 'heading', 'muted-foreground', 'link']) {
        expect(contrastRatio(de(texto), marca), `${texto} sobre marca`).toBeGreaterThanOrEqual(4.5)
      }
      for (const opacidad of modo === 'claro' ? [0.1, 0.15] : [0.1, 0.15, 0.2]) {
        const error = mezclar(de('destructive'), de(fondo), opacidad)
        expect(contrastRatio(de('destructive'), error), `error al ${opacidad}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('el botón principal se distingue del fondo y su texto se lee', () => {
    expect(contrastRatio(de('primary'), de('primary-foreground'))).toBeGreaterThanOrEqual(4.5)
    for (const fondo of ['card', 'panel', 'muted']) {
      expect(contrastRatio(de('primary'), de(fondo)), fondo).toBeGreaterThanOrEqual(3)
    }
  })

  it('el borde de los campos y el foco se distinguen del fondo', () => {
    for (const fondo of FONDOS) {
      expect(contrastRatio(de('input'), de(fondo)), `borde sobre ${fondo}`).toBeGreaterThanOrEqual(3)
      expect(contrastRatio(de('ring'), de(fondo)), `foco sobre ${fondo}`).toBeGreaterThanOrEqual(3)
    }
  })
})

it('la paleta trae la variante oscura del color institucional por defecto', () => {
  expect(color(claro, 'brand-amber')).toBe(COLOR_TEMA_DEFECTO)
  expect(color(claro, 'brand-amber-night')).toBe(calcularPrimarioOscuro(COLOR_TEMA_DEFECTO))
  expect(color(claro, 'brand-on-primary-night')).toBe(calcularTextoSobrePrimario(color(claro, 'brand-amber-night')))
})
