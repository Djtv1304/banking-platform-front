import { z } from 'zod'

import { toApiError } from '@/shared/api'
import {
  CALIDADES,
  CARGOS,
  CAUSAS,
  DIGNIDADES,
  MODALIDADES,
  TIPOS_ORGANO,
  type AvisoGobierno,
  type CargoGobierno,
  type CeseAlta,
  type Dignidad,
  type DignidadAlta,
  type Miembro,
  type MiembroAlta,
  type Modalidad,
  type Organo,
  type OrganoAlta,
  type TipoOrgano,
} from '@/features/organizacion/api/gobierno.contract'
import { respuestasSchema } from '@/features/organizacion/lib/expediente'
import { isMessage, type Message } from '@/shared/i18n/catalog'
import type { TonoInsignia } from '@/shared/ui'

export const NOMBRE_TIPO: Record<TipoOrgano, Message> = {
  AsambleaGeneral: 'Asamblea General', ConsejoAdministracion: 'Consejo de Administración', ConsejoVigilancia: 'Consejo de Vigilancia', Gerencia: 'Gerencia',
}
export const NOMBRE_MODALIDAD: Record<Modalidad, Message> = { Socios: 'De todos los clientes', Representantes: 'De representantes' }
export const NOMBRE_CARGO: Record<CargoGobierno, Message> = {
  Representante: 'Representante', Vocal: 'Vocal', Gerente: 'Gerente', GerenteSubrogante: 'Gerente subrogante', Secretario: 'Secretario',
}
export const NOMBRE_CAUSA: Record<(typeof CAUSAS)[number], Message> = {
  Renuncia: 'Renuncia', Fallecimiento: 'Fallecimiento', Remocion: 'Remoción', InasistenciaInjustificada: 'Inasistencia injustificada', FinPeriodo: 'Fin de período', Otra: 'Otra',
}
export const ESTADO: Record<Miembro['estado'], { texto: Message; tono: TonoInsignia }> = {
  Vigente: { texto: 'Vigente', tono: 'exito' },
  EnFuncionesHastaReemplazo: { texto: 'En funciones hasta reemplazo', tono: 'advertencia' },
  PendienteRegistro: { texto: 'Pendiente de registro', tono: 'info' },
}

/** El secretario de Vigilancia sale de sus vocales: se designa desde su fila. */
export function cargosDe({ tipo, modalidadAsamblea }: Organo): readonly CargoGobierno[] {
  if (tipo === 'AsambleaGeneral') return modalidadAsamblea === 'Representantes' ? ['Representante'] : []
  if (tipo === 'Gerencia') return ['Gerente', 'GerenteSubrogante']
  return tipo === 'ConsejoAdministracion' ? ['Vocal', 'Secretario'] : ['Vocal']
}

/** Puestos que un vocal principal puede ocupar en su consejo. */
export const puestosDe = (organo: Organo | undefined): readonly Dignidad[] =>
  organo?.tipo === 'ConsejoAdministracion' ? DIGNIDADES : organo?.tipo === 'ConsejoVigilancia' ? ['Presidente', 'Secretario'] : []
/** Solo un período anterior de vocal principal se registra ya con su puesto; el vigente se designa desde su fila. */
export const admitePuesto = (v: { esHistorico?: boolean; cargo?: string; calidad?: string }) => Boolean(v.esHistorico) && v.cargo === 'Vocal' && v.calidad === 'Principal'

/** Puestos a los que se puede designar a un vocal que está en el cargo; un suplente, solo secretario de Administración. */
export function dignidadesDe(m: Miembro, organo: Organo | undefined): readonly Dignidad[] {
  if (m.idMiembro === null || m.cargo !== 'Vocal' || m.vigenteDesde === null || m.fechaCese !== null) return []
  if (m.calidad === 'Principal') return puestosDe(organo)
  return organo?.tipo === 'ConsejoAdministracion' ? ['Secretario'] : []
}
export const puedeAnotarRegistro = (m: Miembro) => m.idMiembro !== null && m.fechaRegistro === null && m.fechaCese === null
export const conCalidad = (cargo: string) => cargo === 'Vocal' || cargo === 'Representante'

export const claveMiembro = (m: Miembro) => m.idMiembro !== null ? `m${m.idMiembro}` : `d${m.idDignidad}`

export function diaAnterior(iso: string) {
  const dia = new Date(`${iso}T00:00:00Z`)
  dia.setUTCDate(dia.getUTCDate() - 1)
  return dia.toISOString().slice(0, 10)
}

const OBLIGATORIO = 'Este campo es obligatorio.'
const FIN_ANTERIOR = 'La fecha final no puede ser anterior a la inicial.'
const texto = (max: 120 | 2000) => z.string().trim().min(1, OBLIGATORIO).max(max, `Usa como máximo ${max} caracteres.`)
const opcional = (max: 120 | 300) => z.string().trim().max(max, `Usa como máximo ${max} caracteres.`)
const eleccion = z.string().min(1, 'Elige una opción.')
const fechaObligatoria = z.iso.date('Escribe una fecha válida.')
const fechaOpcional = z.union([z.literal(''), fechaObligatoria])
const entero = (min: number, max: number, mensaje: string) => z.string().trim().refine((v) => /^\d{1,3}$/.test(v) && Number(v) >= min && Number(v) <= max, mensaje)

export const esquemaOrgano = z.object({
  tipo: z.enum(TIPOS_ORGANO, 'Elige una opción.'),
  nombre: texto(120),
  atribuciones: texto(2000),
  modalidadAsamblea: z.enum(['', ...MODALIDADES]),
  principalesEstatuto: entero(1, 100, 'Escribe un número del 1 al 100.'),
  aniosPeriodo: entero(1, 4, 'El período va de 1 a 4 años.'),
  antiguedadMinimaAnios: z.string().trim().refine((v) => v === '' || (/^\d{1,2}$/.test(v) && Number(v) <= 20), 'Escribe un número del 0 al 20.').optional(),
}).refine((v) => v.tipo !== 'AsambleaGeneral' || v.modalidadAsamblea, { path: ['modalidadAsamblea'], message: 'Elige una opción.' })

export const cuerpoOrgano = (v: z.output<typeof esquemaOrgano>): OrganoAlta => ({
  tipo: v.tipo, nombre: v.nombre, atribuciones: v.atribuciones,
  modalidadAsamblea: v.tipo === 'AsambleaGeneral' && v.modalidadAsamblea ? v.modalidadAsamblea : null,
  principalesEstatuto: Number(v.principalesEstatuto), aniosPeriodo: Number(v.aniosPeriodo),
  ...(v.antiguedadMinimaAnios ? { antiguedadMinimaAnios: Number(v.antiguedadMinimaAnios) } : {}),
})

export const esquemaMiembro = z.object({
  idOrgano: eleccion,
  cargo: z.enum(CARGOS, 'Elige una opción.'),
  idCliente: z.string().min(1, 'Elige un cliente.'),
  calidad: z.enum(CALIDADES),
  idPrincipal: z.string(),
  fechaEleccion: fechaOpcional,
  fechaRegistro: fechaOpcional,
  referenciaActa: opcional(120),
  referenciaResolucion: opcional(120),
  completaPeriodo: z.boolean(),
  idMiembroOrigen: z.string(),
  esHistorico: z.boolean(),
  dignidad: z.enum(['', ...DIGNIDADES]),
  fechaFin: fechaOpcional,
  fechaCese: fechaOpcional,
  respuestas: respuestasSchema.optional(),
}).superRefine((v, ctx) => {
  const falta = (path: keyof typeof v, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
  if (v.cargo === 'Secretario') {
    if (!v.fechaEleccion) falta('fechaEleccion', 'Escribe una fecha válida.')
    if (!v.referenciaResolucion) falta('referenciaResolucion', OBLIGATORIO)
    return
  }
  if (conCalidad(v.cargo) && v.calidad === 'Suplente' && !v.idPrincipal && !v.esHistorico) falta('idPrincipal', 'Elige una opción.')
  if (v.completaPeriodo && !v.idMiembroOrigen && !v.esHistorico) falta('idMiembroOrigen', 'Elige una opción.')
  if (conCalidad(v.cargo) && !v.fechaEleccion && !v.esHistorico) falta('fechaEleccion', 'Escribe una fecha válida.')
  if (v.fechaRegistro && v.fechaRegistro < v.fechaEleccion) falta('fechaRegistro', 'El registro no puede ser anterior a la elección.')
  if (!v.esHistorico) return
  if (admitePuesto(v) && v.dignidad && !v.referenciaResolucion) falta('referenciaResolucion', OBLIGATORIO)
  if (!v.fechaRegistro) falta('fechaRegistro', 'Escribe una fecha válida.')
  if (!v.fechaFin) falta('fechaFin', 'Escribe una fecha válida.')
  else if (v.fechaFin <= v.fechaRegistro) falta('fechaFin', 'La fecha de fin debe ser posterior a la de registro.')
  if (v.fechaCese && v.fechaCese < v.fechaRegistro) falta('fechaCese', FIN_ANTERIOR)
})

/** Lo que el formulario dejó de mostrar al cambiar de cargo u opción no viaja. */
export function cuerpoMiembro(v: z.output<typeof esquemaMiembro>): MiembroAlta {
  const base = { idOrgano: Number(v.idOrgano), idCliente: Number(v.idCliente), cargo: v.cargo, fechaEleccion: v.fechaEleccion || null }
  if (v.cargo === 'Secretario') {
    return {
      ...base, calidad: null, idPrincipal: null, fechaRegistro: null, idMiembroOrigen: null, completaPeriodo: false,
      referenciaActa: null, esHistorico: false, referenciaResolucion: v.referenciaResolucion,
    }
  }
  const calidad = conCalidad(v.cargo) ? v.calidad : 'Principal'
  return {
    ...base, calidad, idPrincipal: calidad === 'Suplente' && v.idPrincipal ? Number(v.idPrincipal) : null, fechaRegistro: v.fechaRegistro || null,
    idMiembroOrigen: v.idMiembroOrigen && !v.esHistorico ? Number(v.idMiembroOrigen) : null, completaPeriodo: v.completaPeriodo,
    referenciaActa: v.referenciaActa || null, esHistorico: v.esHistorico,
    ...(v.esHistorico ? { fechaFin: v.fechaFin, fechaCese: v.fechaCese || null } : {}),
    ...(admitePuesto(v) && v.dignidad ? { dignidad: v.dignidad, referenciaResolucion: v.referenciaResolucion } : {}),
  }
}

/** Quien asumió tras un cese se registra ante la SEPS desde ese día; los demás, desde su elección. */
export const esquemaRegistro = ({ vigenteDesde, fechaEleccion }: Pick<Miembro, 'vigenteDesde' | 'fechaEleccion'>) => z.object({ fechaRegistro: fechaObligatoria })
  .refine((v) => !vigenteDesde || v.fechaRegistro >= vigenteDesde, { path: ['fechaRegistro'], message: 'El registro es anterior al día en que asumió.' })
  .refine((v) => !fechaEleccion || v.fechaRegistro >= fechaEleccion, { path: ['fechaRegistro'], message: 'El registro no puede ser anterior a la elección.' })

export const esquemaCese = (desde: string | null) => z.object({
  fechaCese: fechaObligatoria,
  causa: z.enum(CAUSAS, 'Elige una opción.'),
  detalle: opcional(300),
}).refine((v) => !desde || v.fechaCese >= desde, { path: ['fechaCese'], message: FIN_ANTERIOR })

export const cuerpoCese = (v: z.output<ReturnType<typeof esquemaCese>>, version: number): CeseAlta => ({ ...v, detalle: v.detalle || null, version })

export const esquemaCeseDignidad = (desde: string | null) => z.object({ hasta: fechaObligatoria })
  .refine((v) => !desde || v.hasta >= desde, { path: ['hasta'], message: FIN_ANTERIOR })

export const esquemaDignidad = z.object({
  dignidad: z.enum(DIGNIDADES, 'Elige una opción.'),
  desde: fechaObligatoria,
  referenciaResolucion: texto(120),
  fechaCapacitacion: fechaOpcional,
}).refine((v) => v.dignidad === 'Secretario' || v.fechaCapacitacion, { path: ['fechaCapacitacion'], message: 'Escribe una fecha válida.' })

export const cuerpoDignidad = (v: z.output<typeof esquemaDignidad>, version: number): DignidadAlta => ({ ...v, fechaCapacitacion: v.fechaCapacitacion || null, version })

const ERRORES: Readonly<Record<string, Message>> = {
  ORGANO_NO_ENCONTRADO: 'El órgano ya no está disponible.',
  MIEMBRO_NO_ENCONTRADO: 'El miembro ya no está disponible.',
  ORGANO_DUPLICADO: 'Ya existe un órgano activo de ese tipo.',
  REELECCION_NO_PERMITIDA: 'La persona ya cumplió dos períodos seguidos en los consejos. Debe pasar un período completo antes de volver a ocupar un cargo.',
  REQUIERE_REPRESENTANTE: 'Para reelegirse como vocal, la persona debe constar como representante elegido.',
  REGISTRO_CAMBIADO: 'Otra persona cambió este registro. Cierra esta ventana y vuelve a abrirla para trabajar con los datos actuales.',
}

/** Mensaje propio de los rechazos conocidos. Un código que reúne varios motivos conserva el del servidor, traducido si está en el catálogo. */
export function mensajeGobierno(error: unknown): Message | undefined {
  const { code, message } = toApiError(error)
  if (Object.hasOwn(ERRORES, code)) return ERRORES[code]
  return isMessage(message) ? message : undefined
}

/** Al designar, la reelección que se rechaza es la del puesto, no la del vocal. */
export const mensajeDesignacion = (error: unknown): Message | undefined =>
  toApiError(error).code === 'REELECCION_NO_PERMITIDA' ? 'Ese puesto admite una sola reelección seguida.' : mensajeGobierno(error)

/** El rechazo de una anulación se muestra con la ventana ya cerrada. */
export const mensajeAnulacion = (error: unknown): Message | undefined =>
  toApiError(error).code === 'REGISTRO_CAMBIADO' ? 'Otra persona cambió este registro. Revisa los datos actuales y vuelve a intentarlo.' : mensajeGobierno(error)

const AVISOS: Readonly<Record<string, Message>> = {
  REPRESENTANTES_FUERA_DE_RANGO: 'Hay {actual} representantes principales; deben ser entre {minimo} y {maximo}.',
  VOCALES_FUERA_DE_RANGO: 'Hay {actual} vocales principales; deben ser entre {minimo} y {maximo}.',
  VOCALES_NUMERO_PAR: 'Hay {actual} vocales principales; el número debe ser impar.',
  PRINCIPAL_SIN_SUPLENTE: '{nombre} no tiene suplente.',
  VACANTE: 'Hay un puesto vacante desde el {fechaCese}.',
  PERIODO_PREVIO_NO_CUENTA: '{nombre}: su paso anterior como suplente o para completar el período de otra persona no cuenta para la reelección.',
  REEMPLAZO_TEMPORAL: '{nombre} reemplaza de forma temporal, como máximo {maximoDias} días: hasta el {fechaFin}.',
  REELECCION_EXCEDIDA: '{nombre} suma {periodos} períodos seguidos en los consejos; el máximo es dos.',
  DECLARACION_PENDIENTE: '{nombre}: falta su declaración de impedimentos.',
  EXPEDIENTE_INCOMPLETO: '{nombre}: faltan papeles o datos en su expediente.',
  PARENTESCO_SIN_AUTORIZACION: '{nombre}: falta la resolución que autorice un parentesco.',
  PARENTESCO_SIN_REGISTRAR: '{nombre}: declaró un parentesco y falta anotarlo en su expediente.',
  IMPEDIMENTO_NO_COMPROBADO: '{nombre}: no se pudo comprobar si tiene impedimentos. Revisa su expediente.',
  PERSONAL_NO_COMPROBADO: '{nombre}: no se pudo comprobar si trabaja en la cooperativa.',
  MORA_NO_COMPROBADA: '{nombre}: no se pudo comprobar si tiene cuotas atrasadas en la cooperativa.',
  IMPEDIMENTO_SOBREVINIENTE: '{nombre}: tiene ahora un impedimento para el cargo. Revisa su expediente.',
  SEGMENTO_NO_REGISTRADO: 'Falta registrar el segmento de la cooperativa: se piden 20 horas de capacitación.',
  TITULADOS_INSUFICIENTES: 'Faltan personas con título de tercer o cuarto nivel en este órgano.',
}

export function plantillaAviso({ codigo, parametros }: AvisoGobierno): Message | undefined {
  if (codigo === 'REELECCION_EXCEDIDA' && parametros.dignidad) return '{nombre} suma {periodos} períodos seguidos como {dignidad}; el máximo es dos.'
  return Object.hasOwn(AVISOS, codigo) ? AVISOS[codigo] : undefined
}
