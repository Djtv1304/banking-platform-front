import { z } from 'zod'

import type {
  FiltroCatalogo,
  FormatoExportacion,
  ReporteCatalogo,
  ValoresFiltros,
} from '@/features/reportes/api/reportes.contract'

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/
const ENTERO = /^-?\d+$/
const MS_POR_DIA = 86_400_000
export const MAX_TEXTO_FILTRO = 100

function esFechaValida(valor: string): boolean {
  if (!FECHA_ISO.test(valor)) return false
  const ms = Date.parse(`${valor}T00:00:00Z`)
  if (Number.isNaN(ms)) return false
  return new Date(ms).toISOString().slice(0, 10) === valor
}

const estadoFiltrosSchema = z.object({
  codigo: z.string().min(1),
  filtros: z.record(z.string(), z.unknown()),
})

function normalizarValorInicial(filtro: FiltroCatalogo, raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  if (typeof raw === 'number' && !Number.isFinite(raw)) return null

  const valor = (typeof raw === 'number' ? String(raw) : raw).trim()
  if (valor === '') return null

  if (filtro.tipo === 'fecha') {
    return esFechaValida(valor) ? valor : null
  }
  if (filtro.tipo === 'entero') {
    return ENTERO.test(valor) && Number.isSafeInteger(Number(valor)) ? valor : null
  }
  if (filtro.tipo === 'texto') {
    return valor.length <= MAX_TEXTO_FILTRO ? valor : null
  }
  if (filtro.tipo === 'opcion') {
    return filtro.opciones.includes(valor) ? valor : null
  }
  return null
}

/**
 * Extrae y valida filtros iniciales desde `location.state` para un reporte específico.
 * Solo conserva claves declaradas en la definición del reporte y valores válidos para su tipo.
 */
export function leerFiltrosInicialesDeEstado(
  state: unknown,
  reporte: Pick<ReporteCatalogo, 'codigo' | 'filtros'>,
): Record<string, string> | undefined {
  const parsed = estadoFiltrosSchema.safeParse(state)
  if (!parsed.success || parsed.data.codigo !== reporte.codigo) return undefined

  const resultado: Record<string, string> = {}
  for (const filtro of reporte.filtros) {
    if (!Object.hasOwn(parsed.data.filtros, filtro.nombre)) continue
    const normalizado = normalizarValorInicial(filtro, parsed.data.filtros[filtro.nombre])
    if (normalizado !== null) {
      resultado[filtro.nombre] = normalizado
    }
  }

  return Object.keys(resultado).length > 0 ? resultado : undefined
}

export function valoresInicialesFiltros(
  definicion: readonly FiltroCatalogo[],
  prellenados?: Readonly<Record<string, string>>,
): Record<string, string> {
  const iniciales: Record<string, string> = {}
  for (const filtro of definicion) {
    iniciales[filtro.nombre] = prellenados?.[filtro.nombre] ?? ''
  }
  return iniciales
}

export function validarFiltros(
  definicion: readonly FiltroCatalogo[],
  valores: Readonly<Record<string, string>>,
  rangoMaximoDias: number,
): Record<string, string> {
  const errores: Record<string, string> = {}

  for (const filtro of definicion) {
    const valor = (valores[filtro.nombre] ?? '').trim()
    if (filtro.obligatorio && valor === '') {
      errores[filtro.nombre] = 'Este campo es obligatorio.'
      continue
    }
    if (valor === '') {
      if (filtro.tipo === 'fecha' && (filtro.nombre === 'desde' || filtro.nombre === 'hasta')) errores[filtro.nombre] = `Indica la fecha «${filtro.etiqueta}» para generar la vista previa.`
      continue
    }

    if (filtro.tipo === 'fecha' && !esFechaValida(valor)) {
      errores[filtro.nombre] = 'Ingresa una fecha válida.'
    } else if (filtro.tipo === 'entero' && (!ENTERO.test(valor) || !Number.isSafeInteger(Number(valor)))) {
      errores[filtro.nombre] = 'Ingresa un número entero válido.'
    } else if (filtro.tipo === 'texto' && valor.length > MAX_TEXTO_FILTRO) {
      errores[filtro.nombre] = `Máximo ${MAX_TEXTO_FILTRO} caracteres.`
    } else if (filtro.tipo === 'opcion' && !filtro.opciones.includes(valor)) {
      errores[filtro.nombre] = 'Selecciona una opción válida.'
    }
  }

  const desde = (valores.desde ?? '').trim()
  const hasta = (valores.hasta ?? '').trim()
  if (desde && hasta && !errores.desde && !errores.hasta && esFechaValida(desde) && esFechaValida(hasta)) {
    const desdeMs = Date.parse(`${desde}T00:00:00Z`)
    const hastaMs = Date.parse(`${hasta}T00:00:00Z`)
    if (hastaMs < desdeMs) {
      errores.hasta = 'La fecha de fin no puede ser anterior a la de inicio.'
    } else if (rangoMaximoDias > 0) {
      const dias = Math.round((hastaMs - desdeMs) / MS_POR_DIA)
      if (dias > rangoMaximoDias) {
        errores.hasta = `El rango máximo permitido es de ${rangoMaximoDias} días.`
      }
    }
  }

  return errores
}

/** Construye el objeto `filtros` para el body de /vista y /exportacion, omitiendo vacíos. */
export function construirFiltros(
  definicion: readonly FiltroCatalogo[],
  valores: Readonly<Record<string, string>>,
): ValoresFiltros {
  const resultado: ValoresFiltros = {}
  for (const filtro of definicion) {
    const valor = (valores[filtro.nombre] ?? '').trim()
    if (valor === '') continue
    resultado[filtro.nombre] = filtro.tipo === 'entero' ? Number(valor) : valor
  }
  return resultado
}

export function formatosDisponibles(formatos: readonly string[]): FormatoExportacion[] {
  const unicos = new Set<FormatoExportacion>()
  for (const formato of formatos) {
    const normalizado = formato.trim().toUpperCase()
    if (normalizado === 'CSV' || normalizado === 'PDF') {
      unicos.add(normalizado)
    }
  }
  return [...unicos]
}

export function agruparReportesPorModulo(
  reportes: readonly ReporteCatalogo[],
): { modulo: string; reportes: ReporteCatalogo[] }[] {
  const grupos = new Map<string, ReporteCatalogo[]>()
  for (const reporte of reportes) {
    const lista = grupos.get(reporte.modulo) ?? []
    lista.push(reporte)
    grupos.set(reporte.modulo, lista)
  }
  return [...grupos.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'es'))
    .map(([modulo, lista]) => ({
      modulo,
      reportes: [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    }))
}
