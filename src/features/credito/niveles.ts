import type { Fila } from '@/features/credito/configuracion.api'
import type { Message } from '@/shared/i18n/catalog'

export type RangoNivel = { fila: number; desde: bigint; hasta: bigint | null; nivel: number; firmas: number; ponderacion: number | null }
type Revision = { error?: Message; fila: number; rangos?: RangoNivel[] }

/** Centavos exactos de «5000.00» o «5000,00»; `null` si no es un monto del contrato. */
function centavos(valor: unknown): bigint | null {
  const partes = /^(\d{1,16})(?:[.,](\d{1,2}))?$/.exec(String(valor ?? '').trim())
  return partes ? BigInt(partes[1]) * 100n + BigInt((partes[2] ?? '').padEnd(2, '0')) : null
}

const vacio = (valor: unknown) => valor == null || String(valor).trim() === ''

function entero(valor: unknown, maximo: number) {
  const texto = String(valor ?? '').trim()
  return /^\d{1,5}$/.test(texto) && Number(texto) >= 1 && Number(texto) <= maximo ? Number(texto) : null
}

function errorFila(fila: number, monto: unknown, nivel: unknown, firmas: unknown, ponderacion?: unknown): Revision | null {
  if (!vacio(monto) && centavos(monto) === null) return { error: 'Fila {fila}. Usa montos sin separador de miles y con hasta dos decimales.', fila }
  if (entero(nivel, 32767) === null) return { error: 'Fila {fila}. El nivel debe estar entre 1 y 32767.', fila }
  const minimas = entero(firmas, 255)
  if (minimas === null) return { error: 'Fila {fila}. Indica entre 1 y 255 firmas.', fila }
  if (vacio(ponderacion)) return null
  const peso = entero(ponderacion, 32767)
  return peso === null || peso < minimas ? { error: 'Fila {fila}. La ponderación requerida debe ser un entero hasta 32767 y no menor que las firmas.', fila } : null
}

/** Primer problema de la tabla, o sus rangos ordenados. Ambos extremos son inclusivos. */
export function revisarNiveles(filas: Fila[]): Revision {
  if (!filas.length) return { error: 'Añade al menos un rango de aprobación.', fila: 0 }
  const rangos: RangoNivel[] = []
  for (const [i, datos] of filas.entries()) {
    const fila = i + 1
    const desde = centavos(datos.montoDesde)
    const hasta = vacio(datos.montoHasta) ? null : centavos(datos.montoHasta)
    if (desde === null || (hasta === null && !vacio(datos.montoHasta))) {
      return { error: 'Fila {fila}. Usa montos sin separador de miles y con hasta dos decimales.', fila }
    }
    if (hasta !== null && hasta < desde) return { error: 'Fila {fila}. El monto final es menor que el inicial.', fila }
    const error = errorFila(fila, null, datos.nivelJerarquiaMinimo, datos.aprobacionesRequeridas, datos.ponderacionRequerida)
    if (error) return error
    rangos.push({
      fila, desde, hasta, nivel: Number(datos.nivelJerarquiaMinimo), firmas: Number(datos.aprobacionesRequeridas),
      ponderacion: vacio(datos.ponderacionRequerida) ? null : Number(datos.ponderacionRequerida),
    })
  }
  rangos.sort((a, b) => a.desde < b.desde ? -1 : a.desde > b.desde ? 1 : a.fila - b.fila)
  let esperado: bigint | null = 0n
  for (const { fila, desde, hasta } of rangos) {
    if (esperado === null || desde < esperado) return { error: 'Fila {fila}. El rango se solapa con otro rango.', fila }
    if (desde > esperado) return { error: 'Fila {fila}. Hay montos sin cubrir antes de este rango.', fila }
    esperado = hasta === null ? null : hasta + 1n
  }
  return { fila: 0, rangos }
}

/** Un criterio por fila (y por oficina); lo demás lo exige el formulario. */
export function revisarEscalamientos(filas: Fila[]): Revision {
  const vistos = new Set<string>()
  for (const [i, datos] of filas.entries()) {
    const fila = i + 1
    const clave = `${String(datos.criterio)}:${datos.criterio === 'OFICINA' ? String(datos.idAgencia ?? '') : ''}`
    if (vistos.has(clave)) return { error: 'Fila {fila}. Este criterio ya está en otra fila.', fila }
    vistos.add(clave)
    const error = errorFila(fila, datos.montoDesde, datos.nivelJerarquiaMinimo, datos.aprobacionesRequeridas, datos.ponderacionRequerida)
    if (error) return error
  }
  return { fila: 0 }
}

/** Una fila por persona; un tope siempre lleva su sustento y la Gerencia requiere ambos. */
export function revisarAprobadores(filas: Fila[]): Revision {
  const vistos = new Set<string>()
  for (const [i, datos] of filas.entries()) {
    const fila = i + 1
    if (vacio(datos.idUsuario)) return { error: 'Fila {fila}. Elige a la persona.', fila }
    if (vistos.has(String(datos.idUsuario))) return { error: 'Fila {fila}. Esta persona ya está en otra fila.', fila }
    vistos.add(String(datos.idUsuario))
    const error = errorFila(fila, datos.montoMaximo, datos.nivelJerarquia, 1)
    if (error) return error
    if (entero(datos.ponderacion, 255) === null) return { error: 'Fila {fila}. La ponderación de la firma debe estar entre 1 y 255.', fila }
    if (!vacio(datos.montoMaximo) && centavos(datos.montoMaximo) === 0n) return { error: 'Fila {fila}. El monto máximo debe ser mayor que cero.', fila }
    if (datos.organo === 'Gerencia' && (vacio(datos.montoMaximo) || vacio(datos.sustento))) {
      return { error: 'Fila {fila}. La Gerencia requiere monto máximo y sustento.', fila }
    }
    if (vacio(datos.montoMaximo) !== vacio(datos.sustento)) return { error: 'Fila {fila}. Registra juntos el monto máximo y su sustento.', fila }
    if (!vacio(datos.sustento) && String(datos.sustento).trim().length < 3) return { error: 'Fila {fila}. Describe el sustento con al menos 3 caracteres.', fila }
  }
  return { fila: 0 }
}

/**
 * Filas que los aprobadores vigentes no podrían completar. Solo orienta: no descuenta topes,
 * órganos ni participantes excluidos, que resuelve el backend al decidir.
 */
export function filasInalcanzables(filas: Fila[], aprobadores: Fila[]) {
  return filas.flatMap((datos, i) => {
    const nivel = entero(datos.nivelJerarquiaMinimo, 32767)
    const firmas = entero(datos.aprobacionesRequeridas, 255)
    if (nivel === null || firmas === null) return []
    const alcanzan = aprobadores.filter(a => Number(a.nivelJerarquia) >= nivel)
    const suma = alcanzan.reduce((total, a) => total + Number(a.ponderacion ?? 1), 0)
    const requerida = entero(datos.ponderacionRequerida, 32767) ?? firmas
    return alcanzan.length < firmas || suma < requerida ? [{ fila: i + 1, personas: alcanzan.length, suma }] : []
  })
}

/** Los montos por encima del último rango con tope los decide el Consejo de Administración. */
export function superaUltimoRango(rangos: RangoNivel[], monto: bigint) {
  const tope = rangos.at(-1)?.hasta
  return tope != null && monto > tope
}

export function rangoPorMonto(rangos: RangoNivel[], monto: bigint) {
  return rangos.find(({ desde, hasta }) => desde <= monto && (hasta === null || monto <= hasta))
}

/** Un centavo después del tope anterior; vacío si el rango anterior no tiene tope. */
export function siguienteDesde(hasta: unknown): string {
  const tope = centavos(hasta)
  if (tope === null) return ''
  const siguiente = tope + 1n
  return `${siguiente / 100n}.${String(siguiente % 100n).padStart(2, '0')}`
}
