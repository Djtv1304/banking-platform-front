import { ApiError } from '@/shared/api'
import type { TonoInsignia } from '@/shared/ui'
import { centavosDeTexto } from '@/shared/lib/monto'
import { COLUMNAS_CSV, MAX_BYTES_TECNICO, PATRON_CUENTA_DESTINO, PATRON_REFERENCIA, tieneCaracterDeControl } from '@/features/interbancarias/api/interbancarias.contract'

/* ---------------- Dinero ---------------- */

const DOLARES = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })

const esDigito = (caracter: string) => caracter >= '0' && caracter <= '9'

function soloDigitos(texto: string): boolean {
  for (const caracter of texto) if (!esDigito(caracter)) return false
  return true
}

/** Separa miles con punto recorriendo la parte entera una sola vez (tiempo lineal, sin regex) */
function separarMiles(entero: string): string {
  let inicio = 0
  while (inicio < entero.length - 1 && entero[inicio] === '0') inicio += 1
  const digitos = entero.slice(inicio)
  const primerGrupo = digitos.length % 3 || 3
  const grupos = [digitos.slice(0, primerGrupo)]
  for (let i = primerGrupo; i < digitos.length; i += 3) grupos.push(digitos.slice(i, i + 3))
  return grupos.join('.')
}

/**
 * «$1.250,00» a partir del texto decimal del backend («-?entero(.d{1,2})?»). Trabaja sobre el texto, sin coma
 * flotante, así que conserva cualquier cantidad de dígitos. Una entrada que no cumple el formato se muestra tal cual.
 */
export function formatearMonto(valor: string | null | undefined): string {
  if (valor === null || valor === undefined || valor === '') return '—'
  const texto = valor.trim()
  const signo = texto.startsWith('-') ? '-' : ''
  const partes = texto.slice(signo.length).split('.')
  if (partes.length > 2) return valor
  const [entero, decimales = ''] = partes
  const decimalesValidos = partes.length === 1 || (decimales.length >= 1 && decimales.length <= 2 && soloDigitos(decimales))
  if (entero === '' || !soloDigitos(entero) || !decimalesValidos) return valor
  return `${signo}$${separarMiles(entero)},${decimales.padEnd(2, '0')}`
}

/** Texto del MontoInput (es-EC) → decimal con dos posiciones para el backend, o null si no es válido */
export function montoParaApi(texto: string): string | null {
  const centavos = centavosDeTexto(texto)
  if (centavos === null || centavos <= 0) return null
  const entero = Math.floor(centavos / 100)
  return `${entero}.${String(centavos % 100).padStart(2, '0')}`
}

export const formatearDolaresNumero = (valor: number) => DOLARES.format(valor)

/* ---------------- Fechas ---------------- */

const FECHA_HORA = new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guayaquil' })

/** Zona al final de una fecha ISO: `Z` o un desfase `±hh:mm` / `±hhmm`. El ancla aplica a las dos alternativas. */
const ZONA_FINAL = /(?:[zZ]|[+-]\d{2}:?\d{2})$/

/** Las fechas UTC del backend pueden venir sin zona: se interpretan como UTC */
export const conZonaUtc = (valor: string) => (ZONA_FINAL.test(valor) ? valor : `${valor}Z`)

export function formatearFechaUtc(valor: string | null | undefined): string {
  if (!valor) return '—'
  const fecha = new Date(conZonaUtc(valor))
  return Number.isNaN(fecha.getTime()) ? valor : FECHA_HORA.format(fecha)
}

/** Corte en hora de Ecuador (UTC−05:00, sin horario de verano) con zona explícita, como exige AwareDatetime */
export function corteConZona(fecha: string, hora: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !/^\d{2}:\d{2}$/.test(hora)) return null
  const valor = `${fecha}T${hora}:00-05:00`
  return Number.isNaN(new Date(valor).getTime()) ? null : valor
}

/* ---------------- Estados ---------------- */

const TONOS: Record<string, TonoInsignia> = {
  Creada: 'info',
  Aprobada: 'info',
  Enviada: 'advertencia',
  Confirmada: 'exito',
  Rechazada: 'peligro',
  Cancelada: 'neutro',
  Pendiente: 'advertencia',
  EnCurso: 'advertencia',
  Revision: 'peligro',
  Fallida: 'peligro',
  Hecho: 'exito',
  Aplicada: 'exito',
  Aplicado: 'exito',
  Asignada: 'exito',
  Devuelta: 'neutro',
  EnTransito: 'advertencia',
  AutorizacionMonetaria: 'advertencia',
  OrdenCreada: 'info',
}

export const tonoEstado = (estado: string | null | undefined): TonoInsignia => (estado ? (TONOS[estado] ?? 'neutro') : 'neutro')

const ETIQUETAS: Record<string, string> = {
  EnTransito: 'En tránsito',
  EnCurso: 'En curso',
  Revision: 'En revisión',
  AutorizacionMonetaria: 'Autorización monetaria',
  OrdenCreada: 'Orden creada',
  Asignacion: 'Asignación',
  Devolucion: 'Devolución',
}

export const etiquetaEstado = (estado: string | null | undefined) => (estado ? (ETIQUETAS[estado] ?? estado) : '—')

/** La orden es definitiva cuando el backend informó su resultado o su cancelación */
export const ordenFinal = (estado: string) => estado === 'Confirmada' || estado === 'Rechazada' || estado === 'Cancelada'

const TRABAJO_FINAL = new Set(['Hecho', 'Aplicado', 'Aplicada', 'Rechazada', 'Cancelada', 'Fallida', 'Revision', 'CERRADO'])

/** Hay algo en curso (resultado, cancelación, reintegro o recuperación) que conviene seguir consultando */
export function ordenEnCurso(orden: {
  estado: string
  estadoResultado?: string | null
  estadoCancelacion?: string | null
  estadoReintegro?: string | null
  estadoRecuperacion?: string | null
}): boolean {
  const pendientes = [orden.estadoResultado, orden.estadoCancelacion, orden.estadoReintegro, orden.estadoRecuperacion]
  return pendientes.some((e) => e === 'Pendiente' || e === 'EnCurso')
}

export const trabajoEnCurso = (estado: string | null | undefined) => !!estado && !TRABAJO_FINAL.has(estado)

/* ---------------- Errores ---------------- */

const MENSAJES: Record<string, string> = {
  FUNCION_NO_DISPONIBLE: 'La función interbancaria no está habilitada para esta agencia en la fecha vigente. Las consultas y las operaciones ya registradas siguen disponibles.',
  CONFIGURACION_INTERBANCARIA_INCOMPLETA: 'Falta configuración interbancaria vigente para esta agencia. Contacta al administrador.',
  AGENCIA_NO_AUTORIZADA: 'Selecciona una agencia asignada para operar transferencias interbancarias.',
  SIN_PERMISO: 'No tienes el permiso o el rol requerido para esta acción en la agencia actual.',
  DIA_CERRADO: 'El día contable está cerrado o en cierre. Inténtalo cuando se abra el siguiente día.',
  ORDEN_NO_CREADA: 'La orden ya no está en estado Creada: no se puede cancelar.',
  ORDEN_NO_ENVIADA: 'La orden debe estar enviada para registrar un resultado.',
  RESULTADO_YA_REGISTRADO: 'Ya existe otro resultado registrado para esta orden.',
  CORTE_NO_ELEGIBLE: 'El corte debe corresponder a un día contable.',
  CORTE_YA_GENERADO: 'Ya existe un lote para ese corte.',
  LOTE_EN_PROCESO: 'El lote se está generando. Repite la acción: se usará la misma clave.',
  RECEPCION_OCUPADA: 'La recepción está ocupada. Repite la acción: se usará la misma clave.',
  CARGA_DUPLICADA: 'Ese archivo o esa clave de recepción ya fueron presentados.',
  ARCHIVO_RECIBIDO_EXCESIVO: 'El archivo supera el límite vigente de bytes o de líneas de esta agencia.',
  SOLICITUD_DESACTUALIZADA: 'La operación cambió mientras se procesaba. Consulta su estado actual.',
  NUMERACION_NO_DISPONIBLE: 'La numeración está ocupada. Repite la acción: se usará la misma clave.',
}

/** Mensaje breve para el usuario. Los 422 de archivo conservan el detalle del servidor (número de registro) */
export function mensajeError(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Ocurrió un error inesperado. Consulta el estado antes de repetir.'
  if (error.code === 'ARCHIVO_RECIBIDO_INVALIDO') return error.message
  if (error.status === null) return 'No hubo respuesta del servidor. Consulta el estado o repite: se usará la misma clave.'
  return MENSAJES[error.code] ?? error.message
}

export const funcionApagada = (error: unknown) => error instanceof ApiError && error.code === 'FUNCION_NO_DISPONIBLE'

/* ---------------- CSV de recepción ---------------- */

export interface RevisionCsv {
  lineas: number
  errores: string[]
  /** Suma exacta de los montos como decimal («1250.00»); null si hay errores */
  total: string | null
}

/** CSV RFC 4180 mínimo (comillas dobles, comas y saltos dentro de comillas). Devuelve null si está mal formado */
export function parsearCsv(texto: string): string[][] | null {
  const filas: string[][] = []
  let fila: string[] = []
  let campo = ''
  let comillas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (comillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') {
          campo += '"'
          i++
        } else comillas = false
      } else campo += c
      continue
    }
    if (c === '"') {
      if (campo !== '') return null
      comillas = true
    } else if (c === ',') {
      fila.push(campo)
      campo = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++
      fila.push(campo)
      filas.push(fila)
      fila = []
      campo = ''
    } else campo += c
  }
  if (comillas) return null
  if (campo !== '' || fila.length) {
    fila.push(campo)
    filas.push(fila)
  }
  return filas
}

const MONTO_CSV = /^(?:0|[1-9][0-9]{0,15})\.[0-9]{2}$/
const MAX_ERRORES = 20

/**
 * Revisión previa con las reglas del contrato (archivo_recibido.analizar). No sustituye la del servidor, que además
 * aplica el límite de líneas y bytes vigente para la agencia (E0-09). Aquí solo se descarta el máximo técnico.
 */
export function revisarCsv(nombre: string, bytes: Uint8Array): RevisionCsv {
  const errores: string[] = []
  if (!nombre.toLowerCase().endsWith('.csv')) errores.push('El archivo debe tener extensión .csv.')
  if (bytes.byteLength === 0) errores.push('El archivo está vacío.')
  if (bytes.byteLength > MAX_BYTES_TECNICO) errores.push('El archivo supera el máximo técnico de 1 MiB.')
  if (errores.length) return { lineas: 0, errores, total: null }

  let texto: string
  try {
    texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '')
  } catch {
    return { lineas: 0, errores: ['El archivo debe estar codificado en UTF-8.'], total: null }
  }
  const filas = parsearCsv(texto)
  if (!filas) return { lineas: 0, errores: ['El CSV tiene comillas sin cerrar.'], total: null }
  const [cabecera, ...datos] = filas
  if (!cabecera || cabecera.join(',') !== COLUMNAS_CSV.join(',')) {
    return { lineas: 0, errores: [`La primera fila debe ser exactamente: ${COLUMNAS_CSV.join(',')}`], total: null }
  }
  let total = 0n
  datos.forEach((fila, indice) => {
    if (errores.length >= MAX_ERRORES) return
    const numero = indice + 1
    if (fila.length !== COLUMNAS_CSV.length) {
      errores.push(`Registro ${numero}: se esperaban ${COLUMNAS_CSV.length} columnas.`)
      return
    }
    const [cuenta, monto, ordenante, referencia] = fila
    if (!PATRON_CUENTA_DESTINO.test(cuenta)) errores.push(`Registro ${numero}: cuenta destino de 5 a 20 dígitos.`)
    else if (!MONTO_CSV.test(monto) || Number(monto) <= 0) errores.push(`Registro ${numero}: monto con dos decimales y mayor que cero (ej. 125.50).`)
    else if (!ordenante.trim() || tieneCaracterDeControl(ordenante) || ordenante.length > 150) errores.push(`Registro ${numero}: ordenante obligatorio, imprimible y de hasta 150 caracteres.`)
    else if (!PATRON_REFERENCIA.test(referencia)) errores.push(`Registro ${numero}: referencia inválida.`)
    else total += BigInt(monto.replace('.', ''))
  })
  if (!datos.length) errores.push('El archivo no tiene registros.')
  const texto2 = total.toString().padStart(3, '0')
  return { lineas: datos.length, errores, total: errores.length ? null : `${texto2.slice(0, -2)}.${texto2.slice(-2)}` }
}
