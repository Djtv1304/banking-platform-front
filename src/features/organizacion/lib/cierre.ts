import { z } from 'zod'

import type { CierreAgencia, SituacionCierre } from '@/features/organizacion/api/agencias.contract'

/** Lo que la reasignación resuelve; cualquier otro bloqueo se atiende antes */
const RESUELTOS_AL_REASIGNAR = ['créditos vigentes', 'créditos con provisión']

export const bloqueosPrevios = (situacion: SituacionCierre) =>
  situacion.bloqueos.filter((bloqueo) => !RESUELTOS_AL_REASIGNAR.includes(bloqueo))

export const faltaReasignar = (situacion: SituacionCierre) => situacion.totalCuentas > 0 || situacion.totalCreditos > 0

const DIA = 86_400_000
export const restarDias = (fecha: string, dias: number) => new Date(Date.parse(fecha) - dias * DIA).toISOString().slice(0, 10)

const linea = (max: number) => z.string().trim().min(1, 'Completa este campo.').max(max, `Usa ${max} caracteres como máximo.`)
  .refine((valor) => [...valor].every((c) => c.charCodeAt(0) > 0x1f && c.charCodeAt(0) !== 0x7f), 'Escribe en una sola línea.')

export const reasignacionSchema = z.object({
  idAgenciaDestino: z.string().min(1, 'Elige la oficina de destino.'),
  motivo: linea(300),
})
export type ReasignacionForm = z.infer<typeof reasignacionSchema>

/** `hoy` es la fecha de Ecuador; `creada`, la de alta de la oficina (ambas AAAA-MM-DD) */
export function cierreSchema(hoy: string, creada: string) {
  const treinta = restarDias(hoy, 30)
  const minima = creada > treinta ? creada : treinta
  return z.object({
    fechaCierre: z.iso.date('Ingresa una fecha válida.'),
    resolucionCierre: linea(100),
    motivo: linea(300),
    fechaAvisoCierre: z.string(),
    cierreDispuestoPorControl: z.boolean(),
    fechaInformeAsambleaCierre: z.string(),
  }).superRefine((v, ctx) => {
    const error = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
    if (v.fechaCierre > hoy) error('fechaCierre', 'Solicita el cierre en la fecha en que la oficina deja de atender.')
    else if (v.fechaCierre < minima) error('fechaCierre', 'La fecha de cierre es demasiado antigua: hasta 30 días atrás y no antes del alta.')
    if (!v.cierreDispuestoPorControl) {
      if (!v.fechaAvisoCierre) error('fechaAvisoCierre', 'Registra la fecha del aviso a la Superintendencia y al público.')
      else if (v.fechaAvisoCierre > restarDias(v.fechaCierre, 5)) error('fechaAvisoCierre', 'El aviso a la Superintendencia y al público exige 5 días de anticipación.')
    }
  })
}
export type CierreForm = z.infer<ReturnType<typeof cierreSchema>>

export function payloadCierre(v: CierreForm): CierreAgencia {
  return {
    fechaCierre: v.fechaCierre,
    resolucionCierre: v.resolucionCierre,
    motivo: v.motivo,
    cierreDispuestoPorControl: v.cierreDispuestoPorControl,
    ...(v.fechaAvisoCierre ? { fechaAvisoCierre: v.fechaAvisoCierre } : {}),
    ...(v.fechaInformeAsambleaCierre ? { fechaInformeAsambleaCierre: v.fechaInformeAsambleaCierre } : {}),
  }
}
