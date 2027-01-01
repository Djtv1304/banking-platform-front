import { z } from 'zod'

import { toApiError } from '@/shared/api'
import {
  CALIDADES_COMITE,
  CARGOS_INCOMPATIBLES,
  FUNCION_CLIENTE,
  FUNCIONES,
  PUESTOS_COMITE,
  TIPOS_COMITE,
  type AvisoComite,
  type CalidadComite,
  type CargoIncompatible,
  type ComiteAlta,
  type Funcion,
  type Integrante,
  type IntegranteAlta,
  type TipoComite,
} from '@/features/organizacion/api/comites.contract'
import { respuestasSchema } from '@/features/organizacion/lib/expediente'
import { mensajeGobierno } from '@/features/organizacion/lib/gobierno'
import { isMessage, type Message } from '@/shared/i18n/catalog'
import type { TonoInsignia } from '@/shared/ui'

export const NOMBRE_COMITE: Record<TipoComite, Message> = {
  Educacion: 'Comité de Educación', Especial: 'Comisión especial', ResolucionConflictos: 'Comisión de Resolución de Conflictos',
  BuenGobierno: 'Comité de Buen Gobierno', Elecciones: 'Comité de Elecciones', Cumplimiento: 'Comité de Cumplimiento',
  Riesgos: 'Comité de Riesgos', Control: 'Cargos de control',
}
export const NOMBRE_FUNCION: Record<Funcion, Message> = {
  Vocal: 'Vocal', Socio: 'Cliente', Legal: 'Área legal', VocalAdministracion: 'Vocal de Administración', VocalVigilancia: 'Vocal de Vigilancia',
  Gerente: 'Gerente', RepresentanteLegal: 'Representante legal', OficialCumplimiento: 'Oficial de cumplimiento', Operaciones: 'Área de operaciones',
  Tecnica: 'Área técnica', Comercial: 'Área comercial', Riesgos: 'Área de riesgos', AuditorInterno: 'Auditor interno', Secretaria: 'Secretaría',
  ResponsableLavado: 'Responsable de prevención de lavado', ResponsableUnidadRiesgos: 'Responsable de la unidad de riesgos',
  AdministradorRiesgos: 'Administrador de riesgos',
}
export const NOMBRE_CALIDAD: Record<CalidadComite, Message> = { Titular: 'Miembro titular', Suplente: 'Suplente', Delegado: 'Delegado' }
export const NOMBRE_INCOMPATIBLE: Record<CargoIncompatible, Message> = { Vocal: 'Vocal', Gerente: 'Gerente', Representante: 'Representante', Empleado: 'Personal' }
export const ESTADO_INTEGRANTE: Record<Integrante['estado'], { texto: Message; tono: TonoInsignia }> = {
  Vigente: { texto: 'Vigente', tono: 'exito' },
  PeriodoVencido: { texto: 'Período vencido', tono: 'advertencia' },
  SinCargo: { texto: 'Sin el cargo requerido', tono: 'advertencia' },
}

/** Lo que el formulario ofrece según el tipo; la elegibilidad la decide el servidor. */
export const FUNCIONES_DE: Record<TipoComite, readonly Funcion[]> = {
  Educacion: ['Vocal'],
  Especial: ['Vocal'],
  ResolucionConflictos: [FUNCION_CLIENTE, 'Legal'],
  BuenGobierno: [FUNCION_CLIENTE, 'VocalAdministracion', 'VocalVigilancia', 'Gerente'],
  Elecciones: [FUNCION_CLIENTE],
  Cumplimiento: ['VocalAdministracion', 'RepresentanteLegal', 'OficialCumplimiento', 'Operaciones', 'Tecnica', 'Comercial', 'Riesgos', 'Legal', 'AuditorInterno', 'Secretaria'],
  Riesgos: ['VocalAdministracion', 'Gerente', 'Riesgos'],
  Control: ['OficialCumplimiento', 'ResponsableLavado', 'AuditorInterno', 'ResponsableUnidadRiesgos', 'AdministradorRiesgos'],
}
export function calidadesDe(tipo: TipoComite | undefined, funcion: Funcion | ''): readonly CalidadComite[] {
  if (tipo === 'Elecciones' || (tipo === 'Control' && funcion === 'OficialCumplimiento')) return ['Titular', 'Suplente']
  return tipo === 'Cumplimiento' ? ['Titular', 'Delegado'] : ['Titular']
}
export const admiteFin = (tipo: TipoComite | undefined, funcion: Funcion | '') => tipo !== 'Control' && !(tipo === 'BuenGobierno' && funcion === 'Gerente')
/** En los demás tipos el período es fijo o no existe. */
export const admiteAnios = (tipo: string) => tipo === 'Elecciones' || tipo === 'Cumplimiento' || tipo === 'Riesgos'
export const soloCliente = (funcion: string) => funcion === FUNCION_CLIENTE

const OBLIGATORIO = 'Este campo es obligatorio.'
const texto = (max: 120 | 300) => z.string().trim().min(1, OBLIGATORIO).max(max, `Usa como máximo ${max} caracteres.`)
const fechaObligatoria = z.iso.date('Escribe una fecha válida.')

export const esquemaComite = z.object({
  tipo: z.enum(TIPOS_COMITE, 'Elige una opción.'),
  nombre: texto(120),
  aniosPeriodo: z.string(),
  incompatibles: z.array(z.enum(CARGOS_INCOMPATIBLES)),
}).superRefine((v, ctx) => {
  if (!admiteAnios(v.tipo) || (!v.aniosPeriodo && v.tipo !== 'Elecciones')) return
  if (!/^[1-4]$/.test(v.aniosPeriodo.trim())) ctx.addIssue({ code: 'custom', path: ['aniosPeriodo'], message: 'El período va de 1 a 4 años.' })
})

export const cuerpoComite = (v: z.output<typeof esquemaComite>): ComiteAlta => ({
  tipo: v.tipo, nombre: v.nombre, incompatibles: v.incompatibles,
  ...(admiteAnios(v.tipo) && v.aniosPeriodo ? { aniosPeriodo: Number(v.aniosPeriodo) } : {}),
})

export const esquemaIntegrante = z.object({
  idComite: z.string().min(1, 'Elige una opción.'),
  funcion: z.enum(FUNCIONES, 'Elige una opción.'),
  calidad: z.enum(CALIDADES_COMITE),
  idTitular: z.string(),
  origen: z.enum(['', 'cliente', 'usuario']),
  idCliente: z.string(),
  idUsuario: z.string(),
  puesto: z.enum(['', ...PUESTOS_COMITE]),
  desde: fechaObligatoria,
  hasta: z.union([z.literal(''), fechaObligatoria]),
  referenciaResolucion: texto(120),
  respuestas: respuestasSchema.optional(),
}).superRefine((v, ctx) => {
  const falta = (path: keyof typeof v, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
  const origen = soloCliente(v.funcion) ? 'cliente' : v.origen
  if (!origen) falta('origen', 'Elige una opción.')
  if (origen === 'cliente' && !v.idCliente) falta('idCliente', 'Elige un cliente.')
  if (origen === 'usuario' && !v.idUsuario) falta('idUsuario', 'Elige una persona')
  if (v.calidad !== 'Titular' && !v.idTitular) falta('idTitular', 'Elige una opción.')
  if (v.calidad === 'Delegado' && !v.hasta) falta('hasta', 'Un delegado necesita fecha de fin.')
  if (v.hasta && v.hasta <= v.desde) falta('hasta', 'La fecha final debe ser posterior a la inicial.')
})

/** Lo que el formulario dejó de mostrar al cambiar de comité o función no viaja. */
export function cuerpoIntegrante(v: z.output<typeof esquemaIntegrante>, tipo: TipoComite): IntegranteAlta {
  return {
    ...(soloCliente(v.funcion) || v.origen === 'cliente' ? { idCliente: Number(v.idCliente) } : { idUsuario: Number(v.idUsuario) }),
    funcion: v.funcion, calidad: v.calidad,
    ...(v.calidad !== 'Titular' ? { idTitular: Number(v.idTitular) } : {}),
    ...(v.puesto ? { puesto: v.puesto } : {}),
    desde: v.desde,
    ...(v.hasta && admiteFin(tipo, v.funcion) ? { hasta: v.hasta } : {}),
    referenciaResolucion: v.referenciaResolucion,
  }
}

export const esquemaSalida = (desde: string) => z.object({ fechaCese: fechaObligatoria, motivo: texto(300).min(10, 'Escribe un motivo de al menos 10 caracteres.') })
  .refine((v) => v.fechaCese >= desde, { path: ['fechaCese'], message: 'La fecha final no puede ser anterior a la inicial.' })

/** La reelección aquí es la del comité: vale el texto del servidor, no el de los consejos. */
export function mensajeComite(error: unknown): Message | undefined {
  const { code, message } = toApiError(error)
  if (code !== 'REELECCION_NO_PERMITIDA') return mensajeGobierno(error)
  return isMessage(message) ? message : undefined
}

/** El rechazo de una anulación se muestra con la ventana ya cerrada. */
export const mensajeAnulacionComite = (error: unknown): Message | undefined =>
  toApiError(error).code === 'REGISTRO_CAMBIADO' ? 'Otra persona cambió este registro. Revisa los datos actuales y vuelve a intentarlo.' : mensajeComite(error)

const AVISOS: Readonly<Record<string, Message>> = {
  COMITE_FALTANTE: 'Falta registrar: {tipo}.',
  COMPOSICION_INCOMPLETA: '{funcion}: hay {actual} de {minimo}.',
  SUPLENTES_INCOMPLETOS: '{nombre} tiene {actual} de {minimo} suplentes.',
  PERIODO_VENCIDO: 'El período de {nombre} terminó el {hasta}.',
  SIN_CARGO: '{nombre} ya no ocupa el cargo que exige su función ({funcion}).',
  COMITE_RIESGOS_FALTANTE: 'El segmento {segmento} necesita un Comité de Riesgos.',
  RESPONSABLE_UNIDAD_FALTANTE: 'El segmento {segmento} necesita un responsable de la unidad de riesgos.',
  ADMINISTRADOR_RIESGOS_FALTANTE: 'El segmento {segmento} necesita un administrador de riesgos.',
  INCOMPATIBLE_SOBREVENIDO: '{nombre} tiene ahora un cargo incompatible con el comité.',
  EMPLEO_NO_COMPROBADO: '{nombre}: no se pudo comprobar que no forme parte del personal.',
  DECLARACION_PENDIENTE: '{nombre}: falta su declaración de impedimentos.',
  EXPEDIENTE_INCOMPLETO: '{nombre}: faltan papeles o datos en su expediente.',
  PARENTESCO_SIN_AUTORIZACION: '{nombre}: falta la resolución que autorice un parentesco.',
  PARENTESCO_SIN_REGISTRAR: '{nombre}: declaró un parentesco y falta anotarlo en su expediente.',
  IMPEDIMENTO_NO_COMPROBADO: '{nombre}: no se pudo comprobar si tiene impedimentos. Revisa su expediente.',
  PERSONAL_NO_COMPROBADO: '{nombre}: no se pudo comprobar si trabaja en la cooperativa.',
  MORA_NO_COMPROBADA: '{nombre}: no se pudo comprobar si tiene cuotas atrasadas en la cooperativa.',
  IMPEDIMENTO_SOBREVINIENTE: '{nombre}: tiene ahora un impedimento para el cargo. Revisa su expediente.',
}

export const plantillaAvisoComite = ({ codigo }: AvisoComite): Message | undefined => (Object.hasOwn(AVISOS, codigo) ? AVISOS[codigo] : undefined)

/** Los avisos traen el tipo y la función con el valor del contrato. */
export function nombreParametro(clave: string, valor: unknown): Message | undefined {
  if (typeof valor !== 'string') return undefined
  if (clave === 'tipo') return TIPOS_COMITE.filter((tipo) => tipo === valor).map((tipo) => NOMBRE_COMITE[tipo])[0]
  if (clave === 'funcion') return FUNCIONES.filter((funcion) => funcion === valor).map((funcion) => NOMBRE_FUNCION[funcion])[0]
  return undefined
}
