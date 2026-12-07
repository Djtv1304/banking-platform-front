import { z } from 'zod'

import { armarDesglose, leerCantidad, totalDesglose } from '@/features/boveda'
import { DENOMINACIONES_MAXIMAS, PIEZAS_MAXIMAS } from '@/features/caja/api/caja.contract'
import type { DatosDeposito } from '@/features/caja/api/deposito.contract'
import { centavosDeTexto, dolaresDeCentavos } from '@/shared/lib/monto'

export const MAXIMO_SERIES = 1_000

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
) {
  return formulario.transform((campos, ctx): DatosDeposito => {
    const agregarError = (campo: keyof typeof campos, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message })
    const montoCentavos = centavosDeTexto(campos.monto)
    if (montoCentavos === null || montoCentavos <= 0) agregarError('monto', 'Ingresa un monto mayor que cero.')

    let cantidadesValidas = true
    for (const [clave, texto] of Object.entries(campos.cantidades)) {
      const cantidad = leerCantidad(texto)
      if (cantidad === null || cantidad > PIEZAS_MAXIMAS) {
        cantidadesValidas = false
        ctx.addIssue({ code: 'custom', path: ['cantidades', clave], message: 'Ingresa un entero entre 0 y 100.000.' })
      }
    }
    const desglose = armarDesglose(campos.cantidades)
    if (cantidadesValidas) {
      if (desglose.length === 0) agregarError('cantidades', 'Ingresa las cantidades de billetes y monedas recibidos.')
      else if (desglose.length > DENOMINACIONES_MAXIMAS) agregarError('cantidades', 'Usa hasta 30 denominaciones.')
      else if (desglose.some(({ idDenominacion }) => !valores.has(idDenominacion))) {
        agregarError('cantidades', 'Revisa el desglose con las denominaciones disponibles.')
      } else if (montoCentavos && Math.round(totalDesglose(desglose, valores) * 100) !== montoCentavos) {
        agregarError('cantidades', 'El total del desglose debe coincidir con el monto del depósito.')
      }
    }

    if (campos.rol === 'Tercero') {
      if (!/^[A-Za-z0-9]{1,10}$/.test(campos.tipoDocumento)) agregarError('tipoDocumento', 'Elige el tipo de documento.')
      if (!/^[A-Za-z0-9]{3,20}$/.test(campos.numeroDocumento)) {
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

/** El contrato de CAJ-09 admite exactamente doce caracteres alfanuméricos. */
export function nuevoRegistroDeposito() {
  const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => alfabeto[byte % 32]).join('')
}

export function leerSeries(texto: string, cantidad: number) {
  const series = texto.trim().split(/\s+/)
  if (series.length !== cantidad || series.some((serie) => !/^[A-Za-z0-9]{1,20}$/.test(serie))) return null
  return new Set(series).size === cantidad ? series : null
}
