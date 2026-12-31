import { z } from 'zod'

import { GRAVEDADES, MOTIVOS_DECLARACION, NIVELES, VINCULOS, type DocumentoAlta, type ImpedimentoAlta, type ParentescoAlta } from '@/features/organizacion/api/expediente.contract'
import type { Message } from '@/shared/i18n/catalog'

export const PREGUNTA: Readonly<Record<string, Message>> = {
  EnExclusion: '¿Está en un proceso para sacarle de la cooperativa?',
  Litigio: '¿Tiene un juicio pendiente contra la cooperativa?',
  VinculoContractual: '¿Tiene con la cooperativa algún contrato distinto de los que tiene como cliente?',
  ProhibicionEstatutaria: '¿Le alcanza alguna prohibición del estatuto?',
  DestituidoCooperativa: '¿Le destituyeron por una infracción de un cargo en cualquier cooperativa?',
  ApoderadoOAuditor: '¿Es apoderado o auditor de la cooperativa?',
  CargoEnOtraEntidad: '¿Es director, vocal, representante legal, apoderado o auditor de otra cooperativa de ahorro y crédito?',
  MoraSistemaFinanciero: '¿Tiene pagos con más de 60 días de atraso en alguna entidad financiera?',
  IncapacidadLegal: '¿Tiene alguna incapacidad legal para contratar o ha perdido sus derechos políticos?',
  CondenaPendiente: '¿Tiene una condena penal que aún no termina de cumplir?',
  DeudaFirme: '¿Tiene, o tuvo en los últimos 60 días, deudas en firme con el SRI o el IESS?',
  CastigoCartera: '¿Alguna entidad dio por perdida una deuda suya?',
  RemocionControl: '¿Un organismo de control le ha retirado de un cargo?',
  CondenaCumplida: '¿Ha cumplido una condena penal?',
  LiquidacionForzosa: '¿Una sentencia le declaró responsable de la liquidación forzosa de una entidad financiera?',
  EntidadLiquidada: '¿Administraba una entidad financiera cuando la suspendieron, liquidaron, fusionaron de forma extraordinaria o le excluyeron activos y pasivos, o en los 2 años anteriores?',
  EmpresaQuiebra: '¿Fue administrador o dueño mayoritario de una empresa que quebró o dejó de pagar sus deudas?',
  RemovidoSeps: '¿La Superintendencia le ha retirado de un cargo?',
  SancionSeps: '¿Ha recibido una sanción de la Superintendencia?',
  Proveedor: '¿Fue proveedor de la cooperativa o tuvo negocios con ella en los 2 años anteriores a su elección?',
  Candidato: '¿Es candidato en estas elecciones?',
  ParienteDeCandidato: '¿Es pariente de algún candidato?',
  ConflictoInteres: '¿Tiene algún conflicto de interés con esta función?',
  ParienteDirectivo: '¿Es cónyuge, conviviente o pariente (hasta primos hermanos, suegros o cuñados) de un representante, vocal, gerente o responsable de control de la cooperativa?',
  ParienteEmpleado: '¿Es cónyuge, conviviente o pariente (hasta primos hermanos, suegros o cuñados) de un empleado de la cooperativa?',
  ConyugeDeDirectivo: '¿Es cónyuge o conviviente de un vocal, del gerente o de un empleado de la cooperativa?',
}
const CUMPLIMIENTO = 'Fecha en que terminó de cumplirla (si aún no termina, la de hoy)'
export const ETIQUETA_FECHA: Readonly<Record<string, Message>> = {
  LiquidacionForzosa: CUMPLIMIENTO, CondenaCumplida: CUMPLIMIENTO, EntidadLiquidada: 'Fecha en que ocurrió', Proveedor: 'Última fecha de esa relación',
}
/** Las de parentesco no llevan fecha. */
export const SIN_FECHA: ReadonlySet<string> = new Set(['ParienteDirectivo', 'ParienteEmpleado', 'ConyugeDeDirectivo'])

export const NO_COMPROBADO: Readonly<Record<string, Message>> = {
  PERSONAL_COOPERATIVA: 'si trabaja en la cooperativa', MORA_COOPERATIVA: 'si tiene cuotas atrasadas en la cooperativa',
  SEGMENTO_NO_REGISTRADO: 'el segmento de la cooperativa',
}
/** Lo que falta, por código. `{detalle}` es lo que precisa el servidor (qué documento, cuántas horas). */
export const FALTANTE: Readonly<Record<string, Message>> = {
  DECLARACION_PENDIENTE: 'La declaración de impedimentos.',
  DECLARACION_VENCIDA: 'Una declaración de impedimentos de los últimos 6 meses.',
  PARENTESCO_SIN_REGISTRAR: 'Anotar en «Parentescos» el parentesco que declaró.',
  IMPEDIMENTO: 'Tiene un impedimento: {detalle}.',
  PERSONAL_COOPERATIVA: 'Es personal de la cooperativa.',
  MORA_COOPERATIVA: 'Tiene cuotas atrasadas en la cooperativa.',
  PARENTESCO_PROHIBIDO: 'Tiene un parentesco no admitido con quien ocupa un cargo.',
  ANTIGUEDAD_INSUFICIENTE: 'Antigüedad como cliente: {detalle}.',
  TITULO_AFIN: 'Un título en un área afín.',
  CAPACITACION_INSUFICIENTE: 'Horas de capacitación: {detalle}.',
  DOCUMENTO_FALTANTE: 'Un documento: {detalle}.',
}

export const NOMBRE_GRAVEDAD: Record<(typeof GRAVEDADES)[number], Message> = { MuyGrave: 'Muy grave', Grave: 'Grave', Leve: 'Leve' }
export const NOMBRE_MOTIVO: Record<(typeof MOTIVOS_DECLARACION)[number], Message> = { Alta: 'Al asumir el cargo', Semestral: 'Revisión semestral', Sobreviniente: 'Cambió su situación' }
export const NOMBRE_VINCULO: Record<(typeof VINCULOS)[number], Message> = { Consanguinidad: 'De sangre', Afinidad: 'Por matrimonio o unión', Conyuge: 'Cónyuge', Conviviente: 'Conviviente' }
export const NOMBRE_NIVEL: Record<(typeof NIVELES)[number], Message> = { Tercer: 'Tercer nivel', Cuarto: 'Cuarto nivel' }
export const NOMBRE_CLASE: Readonly<Record<string, Message>> = {
  Titulo: 'Título', Capacitacion: 'Capacitación', CertificadoAlDia: 'Certificado de estar al día', DeclaracionJuramentada: 'Declaración juramentada',
  Formulario: 'Formulario', Ficha: 'Ficha de datos', Convocatoria: 'Convocatoria', ActaEleccion: 'Acta de elección', ActaDirectivos: 'Acta de directivos',
  AutorizacionSeps: 'Autorización de la Superintendencia', Otro: 'Otro documento',
}

export interface Respuesta { declarado: '' | 'si' | 'no'; fechaHecho: string; gravedad: string }
export type Respuestas = Record<string, Respuesta>
export const respuestasSchema = z.record(z.string(), z.object({ declarado: z.enum(['', 'si', 'no']), fechaHecho: z.string(), gravedad: z.string() }))

/** Cada pregunta se contesta: sin respuesta nunca se toma como «No». */
export function revisarRespuestas(codigos: readonly string[], respuestas: Respuestas = {}) {
  const errores: Record<string, Message> = {}
  const impedimentos = codigos.map((codigo): ImpedimentoAlta => {
    const r = respuestas[codigo]
    if (!r?.declarado) errores[codigo] = 'Responde sí o no.'
    if (r?.declarado !== 'si') return { codigo, declarado: false }
    if (SIN_FECHA.has(codigo)) return { codigo, declarado: true }
    const conGravedad = codigo === 'SancionSeps'
    if (!r.fechaHecho) errores[codigo] = 'Escribe la fecha del hecho.'
    else if (conGravedad && !r.gravedad) errores[codigo] = 'Elige la gravedad de la sanción.'
    return { codigo, declarado: true, fechaHecho: r.fechaHecho, ...(conGravedad ? { gravedad: r.gravedad } : {}) }
  })
  return { errores, impedimentos: Object.keys(errores).length ? null : impedimentos }
}

export const MAX_BYTES_DOCUMENTO = 5 * 1024 * 1024
const MAX_HORAS = 2000
export const TIPOS_DOCUMENTO = ['application/pdf', 'image/jpeg', 'image/png']

const fecha = z.iso.date('Escribe una fecha válida.')

export const esquemaDocumento = z.object({
  clase: z.string().min(1, 'Elige una opción.'),
  archivo: z.custom<File>((valor) => valor instanceof Blob, 'Elige un archivo.')
    .refine((a) => !(a instanceof Blob) || TIPOS_DOCUMENTO.includes(a.type), 'Selecciona un archivo PDF, JPG o PNG.')
    .refine((a) => !(a instanceof Blob) || (a.size > 0 && a.size <= MAX_BYTES_DOCUMENTO), 'El archivo debe pesar como máximo 5 MB.'),
  fecha,
  horas: z.string(),
  nivel: z.string(),
  afin: z.boolean(),
}).superRefine((v, ctx) => {
  if (v.clase === 'Capacitacion' && (!/^[1-9]\d{0,3}$/.test(v.horas.trim()) || Number(v.horas) > MAX_HORAS)) ctx.addIssue({ code: 'custom', path: ['horas'], message: 'Escribe las horas en números enteros, de 1 a 2000.' })
  if (v.clase === 'Titulo' && !v.nivel) ctx.addIssue({ code: 'custom', path: ['nivel'], message: 'Elige una opción.' })
})

export const cuerpoDocumento = (v: z.output<typeof esquemaDocumento>): DocumentoAlta => ({
  archivo: v.archivo, clase: v.clase, fecha: v.fecha,
  ...(v.clase === 'Capacitacion' ? { horas: Number(v.horas) } : {}),
  ...(v.clase === 'Titulo' ? { nivel: v.nivel, afin: v.afin } : {}),
})

export const conGrado = (vinculo: string) => vinculo === 'Consanguinidad' || vinculo === 'Afinidad'

export const esquemaParentesco = z.object({
  persona: z.string().min(1, 'Elige una persona'),
  vinculo: z.enum(VINCULOS, 'Elige una opción.'),
  grado: z.string(),
  referenciaAutorizacion: z.string().trim().max(120, 'Usa como máximo 120 caracteres.'),
}).refine((v) => !conGrado(v.vinculo) || v.grado, { path: ['grado'], message: 'Elige una opción.' })

/** `persona` es «miembros:7» o «integrantes:21». */
export function cuerpoParentesco(v: z.output<typeof esquemaParentesco>): ParentescoAlta {
  const [tipo, id] = v.persona.split(':')
  return {
    ...(tipo === 'miembros' ? { idMiembro: Number(id) } : { idIntegrante: Number(id) }),
    vinculo: v.vinculo,
    ...(conGrado(v.vinculo) ? { grado: Number(v.grado) } : {}),
    ...(v.referenciaAutorizacion ? { referenciaAutorizacion: v.referenciaAutorizacion } : {}),
  }
}
