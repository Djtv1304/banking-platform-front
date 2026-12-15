import { z } from 'zod'

import type { PiezaDotacion } from '@/features/caja/api/caja.contract'
import {
  MAXIMO_SERIES, type ComprobanteDeposito, type DatosDeposito, type Deposito, type SeriesDeposito,
} from '@/features/caja/api/deposito.contract'
import { errorMontoAporte, type LimitesAporte } from '@/features/caja/lib/certificados'
import { NUMERO_DOCUMENTO, TIPO_DOCUMENTO, validarDesglose } from '@/features/caja/lib/efectivo'
import { centavosDeTexto, dolaresDeCentavos } from '@/shared/lib/monto'

const formulario = z.object({
  monto: z.string(),
  cantidades: z.record(z.string(), z.string()),
  rol: z.enum(['Titular', 'Tercero']),
  tipoDocumento: z.string(),
  numeroDocumento: z.string().trim(),
  nombre: z.string().trim(),
  declaracion: z.string().trim().max(250, 'Usa hasta 250 caracteres.'),
})

export const DEPOSITO_VACIO: z.input<typeof formulario> = {
  monto: '', cantidades: {}, rol: 'Titular', tipoDocumento: '', numeroDocumento: '', nombre: '', declaracion: '',
}

export function formularioDepositoSchema(
  cuenta: { idCuenta: number; idCliente: number },
  valores: ReadonlyMap<number, number>,
  /** Solo en el aporte a certificados (E7-10) */
  limites?: LimitesAporte,
) {
  return formulario.transform((campos, ctx): DatosDeposito => {
    const agregarError = (campo: keyof typeof campos, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message })
    const montoCentavos = centavosDeTexto(campos.monto)
    if (montoCentavos === null || montoCentavos <= 0) agregarError('monto', 'Ingresa un monto mayor que cero.')
    else if (limites) {
      const error = errorMontoAporte(montoCentavos, limites)
      if (error) agregarError('monto', error)
    }

    const desglose = validarDesglose(ctx, campos.cantidades, montoCentavos, valores, {
      vacio: 'Ingresa las cantidades de billetes y monedas recibidos.',
      noCoincide: `El total del desglose debe coincidir con el monto del ${limites ? 'aporte' : 'depósito'}.`,
    })

    if (campos.rol === 'Tercero') {
      if (!TIPO_DOCUMENTO.test(campos.tipoDocumento)) agregarError('tipoDocumento', 'Elige el tipo de documento.')
      if (!NUMERO_DOCUMENTO.test(campos.numeroDocumento)) {
        agregarError('numeroDocumento', 'Usa entre 3 y 20 letras o números.')
      }
      if (campos.nombre.length < 3 || campos.nombre.length > 150) agregarError('nombre', 'Ingresa entre 3 y 150 caracteres.')
    }
    if (campos.declaracion && campos.declaracion.length < 5) agregarError('declaracion', 'Ingresa al menos 5 caracteres.')

    const depositante: DatosDeposito['depositante'] = campos.rol === 'Titular'
      ? { rol: campos.rol, idCliente: cuenta.idCliente }
      : { rol: campos.rol, tipoDocumento: campos.tipoDocumento, numeroDocumento: campos.numeroDocumento, nombre: campos.nombre }

    return {
      idCuenta: cuenta.idCuenta,
      monto: dolaresDeCentavos(montoCentavos ?? 0),
      desglose,
      depositante,
      ...(campos.declaracion ? { declaracionOrigenFondos: campos.declaracion } : {}),
    }
  })
}

/**
 * Series de una denominación, en mayúsculas: una por billete, de 1 a 20 letras o números y sin repetir.
 * «AB12» y «ab12» son la misma serie, como en el backend (CAJ-10).
 */
export function leerSeries(texto: string, cantidad: number) {
  const series = texto.trim().toUpperCase().split(/\s+/)
  if (series.length !== cantidad || series.some((serie) => !/^[A-Z0-9]{1,20}$/.test(serie))) return null
  return new Set(series).size === cantidad ? series : null
}

/**
 * CAJ-10 · Series que el cajero debe digitar antes de confirmar un ingreso de efectivo: las de cada
 * denominación del desglose que el backend indicó en `denominacionesConSerie`. Sin política, ninguna.
 */
export function revisarSeries(
  desglose: readonly PiezaDotacion[],
  denominacionesConSerie: readonly number[] | null | undefined,
  textos: Readonly<Record<number, string>>,
) {
  const requeridas = desglose
    .filter(({ idDenominacion }) => denominacionesConSerie?.includes(idDenominacion))
    .map((pieza) => {
      const texto = textos[pieza.idDenominacion] ?? ''
      return { pieza, texto, series: pieza.cantidad <= MAXIMO_SERIES ? leerSeries(texto, pieza.cantidad) : null }
    })
  const piezas: SeriesDeposito[] = requeridas.flatMap(({ pieza, series }) => series
    ? [{ idDenominacion: pieza.idDenominacion, cantidadDeclarada: pieza.cantidad, series }]
    : [])
  const todas = piezas.flatMap(({ series }) => series)
  return {
    requeridas,
    piezas,
    completas: piezas.length === requeridas.length,
    /** Una misma serie en dos denominaciones */
    repetidas: new Set(todas).size !== todas.length,
  }
}

/**
 * Piezas que todavía admiten el registro posterior de series (`POST /caja/depositos/{id}/series`).
 *
 * - Con `seriesPendientes` el backend dice cuáles faltan: vacía en toda operación registrada en el acto, también
 *   en las repeticiones idempotentes, que devuelven el comprobante original.
 * - Sin `seriesPendientes` y con `denominacionesConSerie` es un comprobante anterior al registro en el acto:
 *   quedan pendientes las que el envío no llevó.
 */
export function seriesPorRegistrar(
  comprobante: Pick<ComprobanteDeposito, 'denominacionesConSerie' | 'seriesPendientes'>,
  enviado: Pick<Deposito, 'desglose' | 'piezas'>,
) {
  const { denominacionesConSerie, seriesPendientes } = comprobante
  if (seriesPendientes) return enviado.desglose.filter(({ idDenominacion }) => seriesPendientes.includes(idDenominacion))
  const enviadas = new Set(enviado.piezas?.map(({ idDenominacion }) => idDenominacion))
  return enviado.desglose.filter(({ idDenominacion }) =>
    denominacionesConSerie?.includes(idDenominacion) && !enviadas.has(idDenominacion))
}
