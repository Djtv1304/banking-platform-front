import { translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'
import type { Verificacion } from '@/features/auditoria/api/auditoria.contract'
import type { TonoInsignia } from '@/shared/ui'

export function tonoResultado(resultado: string | null): TonoInsignia {
  if (resultado === 'Exitoso') return 'exito'
  if (resultado === 'Fallido') return 'peligro'
  return 'neutro'
}

export function tonoSeveridad(severidad: string | null): TonoInsignia {
  if (severidad === 'Sensible') return 'advertencia'
  if (severidad === 'Seguridad') return 'info'
  return 'neutro'
}

/** La bitácora guarda UTC; el servidor envía también la hora de Ecuador con su desfase (-05:00). */
export function textoFechaLocal(fechaHoraLocal: string | null): string {
  if (!fechaHoraLocal) return '—'
  return fechaHoraLocal.slice(0, 19).replace('T', ' ') + ' (hora de Ecuador)'
}

/** Fecha de hoy (o desplazada en días) en el calendario de Ecuador, como YYYY-MM-DD. */
export function fechaEcuador(dias = 0, ahora = new Date()): string {
  const fecha = new Date(ahora.getTime() + dias * 86_400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(fecha)
}

/** Texto del resultado: la primera secuencia rota es lo que el auditor necesita investigar. */
export function textoResultado(v: Pick<Verificacion, 'resultado' | 'primeraRota'>, idioma: Language = 'es'): string {
  return v.resultado === 'Integra' ? translate(idioma, 'Íntegra') : translate(idioma, 'Rota desde la secuencia {numero}', { numero: v.primeraRota ?? '—' })
}

const MODULOS = {
  aprobaciones: 'Aprobaciones', atm: 'ATM', auditoria: 'Auditoría', boveda: 'Bóveda', caja: 'Caja', canales: 'Canales', catalogos: 'Catálogos',
  clientes: 'Clientes', contabilidad: 'Contabilidad', creditos: 'Créditos', cuentas: 'Cuentas', general: 'General', organizacion: 'Organización',
  parametros: 'Parámetros', productos: 'Productos', reportes: 'Reportes', seguridad: 'Seguridad', sistema: 'Sistema', tarjetas: 'Tarjetas', transacciones: 'Transacciones',
} as const
const SIGLAS: Record<string, string> = {
  APR: 'Aprobación', ATM: 'ATM', REP: 'Reporte', SEG: 'Seguridad', SIS: 'Sistema', AUD: 'Auditoría', CLI: 'Cliente', CTA: 'Cuenta', TAR: 'Tarjeta',
  CAJ: 'Caja', PRD: 'Producto', CRE: 'Crédito', CON: 'Contabilidad', APO: 'Aportes', PAR: 'Parámetros', ORG: 'Organización', TIB: 'Interbancaria',
  TRX: 'Transacción', USR: 'Usuario',
}

/** Palabras de códigos de evento que en español llevan acento (o sigla); solo presentación. */
const PALABRAS: Record<string, string> = {
  EJECUCION: 'ejecución', AUTENTICACION: 'autenticación', AUTH: 'autenticación', PIN: 'PIN', ATM: 'ATM', AUD: 'auditoría', APR: 'aprobación', CON: 'contabilidad', CRE: 'crédito',
  DEPOSITO: 'depósito', TRANSACCION: 'transacción', SESION: 'sesión', CONFIGURACION: 'configuración', VERIFICACION: 'verificación', CREACION: 'creación',
  MODIFICACION: 'modificación', ELIMINACION: 'eliminación', APROBACION: 'aprobación', ACTIVACION: 'activación', DESACTIVACION: 'desactivación',
  EXPORTACION: 'exportación', LIMITE: 'límite', OPERACION: 'operación', AUTOMATICO: 'automático', SITUACION: 'situación', BURO: 'buró',
  LEIDO: 'leído', DEVOLUCION: 'devolución', DOTACION: 'dotación', COMISION: 'comisión', REFINANCIACION: 'refinanciación',
  CALIFICACION: 'calificación', DEBITO: 'débito', CANCELACION: 'cancelación', DECISION: 'decisión', RECUPERACION: 'recuperación',
  CONCILIACION: 'conciliación', NUMERACION: 'numeración', PROGRAMACION: 'programación', RESTRICCION: 'restricción', CONDICION: 'condición', CATALOGO: 'catálogo',
  MAYORIA: 'mayoría', REEVALUACION: 'reevaluación', RELACION: 'relación', INACTIVACION: 'inactivación', ANULACION: 'anulación', REACTIVACION: 'reactivación',
  LIBERACION: 'liberación', RETENCION: 'retención', RETENCIONES: 'retenciones', REDENCION: 'redención', LIQUIDACION: 'liquidación', ASIGNACION: 'asignación',
  RAFAGA: 'ráfaga', BOVEDA: 'bóveda', EVALUACION: 'evaluación', HUERFANOS: 'huérfanos', BITACORA: 'bitácora', DEPOSITOS: 'depósitos', CATALOGOS: 'catálogos',
  PESTANAS: 'pestañas', FUNCION: 'función', AUTOAPROBACION: 'autoaprobación', LIMITES: 'límites', DIA: 'día', INTERES: 'interés', DEPURACION: 'depuración',
  NOTIFICACION: 'notificación', GENERACION: 'generación', TRANSITO: 'tránsito', APROBACIONES: 'aprobaciones', INACTIVIDAD: 'inactividad',
}

const OPERACIONES = {
  insert: 'Alta', crear: 'Alta', alta: 'Alta', update: 'Modificación', actualizar: 'Modificación', editar: 'Modificación', delete: 'Baja', eliminar: 'Baja',
  cancelar: 'Cancelación', vincular: 'Vinculación', desvincular: 'Desvinculación', aprobar: 'Aprobación', rechazar: 'Rechazo', activar: 'Activación', desactivar: 'Desactivación',
  condicion: 'Condición', programar: 'Programación', registrar: 'Registro', anular: 'Anulación', reversar: 'Reverso', consultar: 'Consulta', exportar: 'Exportación',
} as const

/** Operación de una aprobación en español («Insert» → «Alta»); «PAR-EDITAR» → «Parámetros · modificación». Lo desconocido se muestra tal cual. */
export function nombreOperacion(operacion: string | null, idioma: Language = 'es'): string | null {
  if (operacion == null) return null
  const clave = operacion.toLowerCase()
  if (Object.hasOwn(OPERACIONES, clave)) return translate(idioma, OPERACIONES[clave as keyof typeof OPERACIONES])
  if (idioma === 'en') return operacion === 'PAR-EDITAR' ? translate(idioma, 'Parámetros · modificación') : operacion
  const partes = operacion.split(/[-_]/)
  if (partes.length < 2) return operacion
  const sigla = SIGLAS[partes[0].toUpperCase()]
  if (!sigla) return operacion
  const resto = partes.slice(1).map((p) => OPERACIONES[p.toLowerCase() as keyof typeof OPERACIONES]?.toLowerCase() ?? PALABRAS[p.toUpperCase()] ?? p.toLowerCase()).join(' ')
  return `${sigla} · ${resto}`
}
/** Módulo con su nombre en español; si no está en la lista, el código con la primera letra en mayúscula. */
export function nombreModulo(modulo: string, idioma: Language = 'es'): string {
  if (Object.hasOwn(MODULOS, modulo)) return translate(idioma, MODULOS[modulo as keyof typeof MODULOS])
  return idioma === 'en' ? modulo : modulo.charAt(0).toUpperCase() + modulo.slice(1)
}

const EXACTOS = {
  ACCESOS_DENEGADOS_USUARIO: 'Accesos denegados por usuario', ACCESO_DENEGADO: 'Acceso denegado', GLOBAL: 'Global', ATM06_RECUPERACION: 'ATM · recuperación',
  AUTOAPROBACION_INTENTO: 'Intento de autoaprobación', E303_AZURE_APROBADA: 'Azure aprobada', LOGIN_FALLIDO_ORIGEN: 'Inicio de sesión fallido por origen',
  REVERSOS_CAJERO_DIA: 'Reversos de cajero en el día', RAFAGA_RECHAZOS_LIMITE: 'Ráfaga de rechazos por límite', TAREA_O_RELEVO_ATRASADO: 'Tarea o relevo atrasado',
  CLI_ARCHIVOS_HUERFANOS: 'Cliente · archivos huérfanos', APR_AUD_RELEVO: 'Aprobación · relevo de auditoría',
  TAREA_ERROR: 'Error al ejecutar la tarea', INTEGRIDAD_BITACORA_ROTA: 'Integridad de la bitácora rota', PROCESO_VENCIMIENTO: 'Proceso de vencimiento',
} as const

/** Valores internos (en_revision, CON_DIFERENCIA, workos) en palabras; solo presentación. */
export function textoValor(valor: string): string {
  const palabras = valor.replace(/_/g, ' ').toLowerCase().replace(/\bworkos\b/g, 'WorkOS').replace(/\brevision\b/g, 'revisión').replace(/\bsesion\b/g, 'sesión')
  return palabras.charAt(0).toUpperCase() + palabras.slice(1)
}

/** Descripciones de la bitácora con claves crudas: «en_revision cuadre: 6» → «En revisión cuadre: 6»; quita el prefijo «AUT-01». */
export function textoDescripcion(descripcion: string | null): string | null {
  if (descripcion == null) return null
  const sinCodigo = descripcion.replace(/^[A-Z]{2,4}-\d+\s+/, '')
  const humana = /_/.test(sinCodigo) || /^[a-z]+ [a-z]+(:|$)/.test(sinCodigo) || sinCodigo !== descripcion ? textoValor(sinCodigo) : sinCodigo
  return humana.replace(/\bworkos\b/gi, 'WorkOS').replace(/\bfiltro:/g, 'filtro:')
}

/** Valor de agrupación de una alerta: «GLOBAL» sin agrupar; usuarios e IP se muestran tal cual. */
export function textoGrupo(valor: string | null): string {
  return !valor ? '—' : valor === 'GLOBAL' ? 'Global' : valor
}

/** Filtro de regla «estado=CON_DIFERENCIA» → «estado: con diferencia». */
export function textoFiltro(filtro: string): string {
  const [clave, ...valor] = filtro.split('=')
  return valor.length ? `${clave}: ${textoValor(valor.join('=')).toLowerCase()}` : filtro
}

/** APR_SOLICITUD_CREADA → «Aprobación · solicitud creada». El código original se conserva aparte. */
export function nombreEvento(codigo: string, idioma: Language = 'es'): string {
  if (Object.hasOwn(EXACTOS, codigo)) return translate(idioma, EXACTOS[codigo as keyof typeof EXACTOS])
  if (idioma === 'en') return codigo === 'APR_SOLICITUD_CREADA' ? translate(idioma, 'Aprobación · solicitud creada') : codigo
  const [primera, ...resto] = codigo.split('_')
  const sigla = SIGLAS[primera]
  const palabras = (sigla ? resto : [primera, ...resto]).map((p) => PALABRAS[p] ?? p.toLowerCase()).join(' ')
  if (!sigla) return palabras.charAt(0).toUpperCase() + palabras.slice(1)
  return palabras ? `${sigla} · ${palabras}` : sigla
}

const ACENTOS_TAREA: [RegExp, string][] = [
  [/\bejecucion\b/gi, 'ejecución'], [/\bverificacion\b/gi, 'verificación'], [/\bevaluacion\b/gi, 'evaluación'],
  [/\bintegridad\b/gi, 'integridad'], [/\bsesion\b/gi, 'sesión'], [/\bauditoria\b/gi, 'auditoría'],
  [/\bbitacora\b/gi, 'bitácora'], [/\bdepuracion\b/gi, 'depuración'], [/\bconciliacion\b/gi, 'conciliación'],
  [/\bgeneracion\b/gi, 'generación'], [/\bnotificacion\b/gi, 'notificación'],
  [/\bpolitica\b/gi, 'política'], [/\bpoliticas\b/gi, 'políticas'], [/\bmas\b/gi, 'más'],
]

/** Restituye acentos en descripciones de tareas que llegan sin ellos; solo presentación. */
export function textoTarea(texto: string): string {
  return ACENTOS_TAREA.reduce((t, [re, nuevo]) => t.replace(re, (m) => (m[0] === m[0].toUpperCase() ? nuevo.charAt(0).toUpperCase() + nuevo.slice(1) : nuevo)), texto)
}
