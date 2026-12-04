import { z } from 'zod'

import { hasAnyRole } from '@/features/auth'
import {
  estadoSolicitudSchema,
  type FiltrosHistorialBusqueda,
  type HistorialAprobacionItem,
} from '@/features/aprobaciones/api/aprobaciones.contract'

export const HISTORIAL_APROBACIONES_ROLES: readonly string[] = ['ADMIN', 'SUPERVISOR', 'AUDITOR']
export const MAX_DIAS_RANGO = 366

const opcionalId = (mensaje: string) =>
  z.string().trim().refine((v) => v === '' || /^[1-9]\d{0,9}$/.test(v), mensaje)

export function puedeVerHistorialAprobaciones(roles?: readonly string[] | null): boolean {
  return !!roles && hasAnyRole(roles, HISTORIAL_APROBACIONES_ROLES)
}

export const esquemaFiltrosHistorial = z
  .object({
    estado: z.union([z.literal(''), estadoSolicitudSchema]),
    operacion: z.string().trim().max(64, 'Máximo 64 caracteres.'),
    agencia: z.string().trim().max(20, 'Máximo 20 caracteres.'),
    solicitante: opcionalId('El ID de solicitante debe ser un entero positivo.'),
    aprobador: opcionalId('El ID de aprobador debe ser un entero positivo.'),
    desde: z.string().trim(),
    hasta: z.string().trim(),
  })
  .superRefine((d, ctx) => {
    const pendienteSinFechas = d.estado === 'Pendiente' && !d.desde && !d.hasta
    if (pendienteSinFechas) return

    if (!d.desde) {
      ctx.addIssue({ code: 'custom', path: ['desde'], message: 'Indica la fecha de inicio.' })
    }
    if (!d.hasta) {
      ctx.addIssue({ code: 'custom', path: ['hasta'], message: 'Indica la fecha de fin.' })
    }
    if (d.desde && d.hasta) {
      if (d.hasta < d.desde) {
        ctx.addIssue({
          code: 'custom',
          path: ['hasta'],
          message: 'La fecha de fin no puede ser anterior a la de inicio.',
        })
        return
      }
      const dias = Math.round((Date.parse(d.hasta) - Date.parse(d.desde)) / 86_400_000)
      if (dias > MAX_DIAS_RANGO) {
        ctx.addIssue({
          code: 'custom',
          path: ['hasta'],
          message: `El rango máximo permitido es de ${MAX_DIAS_RANGO} días.`,
        })
      }
    }
  })

export type FormularioFiltrosHistorial = z.infer<typeof esquemaFiltrosHistorial>
export type FiltrosHistorial = Omit<FiltrosHistorialBusqueda, 'page' | 'pageSize'>

/** Solo viajan los filtros con valor, siempre en el cuerpo de la petición. */
export function aFiltrosHistorial(form: FormularioFiltrosHistorial): FiltrosHistorial {
  const filtros: FiltrosHistorial = {}
  if (form.estado) filtros.estado = form.estado
  if (form.operacion) filtros.operacion = form.operacion
  if (form.agencia) filtros.agencia = form.agencia
  if (form.solicitante) filtros.solicitante = Number(form.solicitante)
  if (form.aprobador) filtros.aprobador = Number(form.aprobador)
  if (form.desde) filtros.desde = form.desde
  if (form.hasta) filtros.hasta = form.hasta
  return filtros
}

/** Información visual y no cromática para resaltar solicitudes vencidas por antigüedad. */
export function resumenAntiguedad(item: Pick<HistorialAprobacionItem, 'antiguedadDias' | 'vencida'>) {
  const diasTexto = `${item.antiguedadDias} ${item.antiguedadDias === 1 ? 'día' : 'días'}`
  return {
    resaltada: item.vencida,
    diasTexto,
    etiquetaAlerta: item.vencida ? 'Vencida' : null,
  }
}

export function fechaEcuador(dias = 0, ahora = new Date()): string {
  const fecha = new Date(ahora.getTime() + dias * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(fecha)
}
