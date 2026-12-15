import { z } from 'zod'

import type { RedencionPorPagar } from '@/features/caja/api/certificados.contract'
import type { DatosRetiro } from '@/features/caja/api/retiro.contract'
import { NUMERO_DOCUMENTO, TIPO_DOCUMENTO, validarDesglose } from '@/features/caja/lib/efectivo'
import { centavosDeTexto, dolaresDeCentavos } from '@/shared/lib/monto'

const formulario = z.object({
  monto: z.string(),
  cantidades: z.record(z.string(), z.string()),
  idPresentante: z.string(),
  tipoDocumento: z.string(),
  numeroDocumento: z.string().trim(),
})

export const RETIRO_VACIO: z.input<typeof formulario> = {
  monto: '', cantidades: {}, idPresentante: '', tipoDocumento: '', numeroDocumento: '',
}

/** El titular o un autorizado vigente de la cuenta (E6-01): quien retira, transfiere o entrega el efectivo */
export interface Presentante {
  idCliente: number
  nombre: string
}

export function formularioRetiroSchema(
  idCuenta: number,
  presentantes: readonly Presentante[],
  valores: ReadonlyMap<number, number>,
  /** E7-10 · El monto no se escribe: es el autorizado de la redención */
  redencion?: RedencionPorPagar,
) {
  return formulario.transform((campos, ctx): DatosRetiro => {
    const agregarError = (campo: keyof typeof campos, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message })
    const montoCentavos = redencion ? Math.round(redencion.montoAutorizado * 100) : centavosDeTexto(campos.monto)
    if (montoCentavos === null || montoCentavos <= 0) agregarError('monto', 'Ingresa un monto mayor que cero.')

    const desglose = validarDesglose(ctx, campos.cantidades, montoCentavos, valores, {
      vacio: 'Ingresa los billetes y monedas que entregas.',
      noCoincide: `El total del desglose debe coincidir con el monto ${redencion ? 'autorizado' : 'del retiro'}.`,
    })

    const idPresentante = Number(campos.idPresentante)
    if (!presentantes.some(({ idCliente }) => idCliente === idPresentante)) agregarError('idPresentante', redencion ? 'Elige quién cobra.' : 'Elige quién retira.')
    if (!TIPO_DOCUMENTO.test(campos.tipoDocumento)) agregarError('tipoDocumento', 'Elige el tipo de documento.')
    if (!NUMERO_DOCUMENTO.test(campos.numeroDocumento)) agregarError('numeroDocumento', 'Usa entre 3 y 20 letras o números.')

    return {
      idCuenta,
      monto: dolaresDeCentavos(montoCentavos ?? 0),
      desglose,
      idClientePresentante: idPresentante,
      tipoDocumentoVerificado: campos.tipoDocumento,
      numeroDocumentoVerificado: campos.numeroDocumento,
      ...(redencion && { idRedencion: redencion.idRedencion }),
    }
  })
}

/** El titular primero y después los autorizados vigentes, sin repetir al titular */
export function armarPresentantes(
  titular: { idCliente: number; nombreTitular?: string | null },
  autorizados: readonly { idClienteAutorizado: number; nombreAutorizado?: string | null; vigente: boolean }[],
): Presentante[] {
  const lista: Presentante[] = [{ idCliente: titular.idCliente, nombre: titular.nombreTitular || 'Titular de la cuenta' }]
  for (const { idClienteAutorizado, nombreAutorizado, vigente } of autorizados) {
    if (!vigente || lista.some(({ idCliente }) => idCliente === idClienteAutorizado)) continue
    lista.push({ idCliente: idClienteAutorizado, nombre: nombreAutorizado || `Autorizado ${idClienteAutorizado}` })
  }
  return lista
}
