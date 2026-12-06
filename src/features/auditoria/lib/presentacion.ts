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
export function textoResultado(v: Pick<Verificacion, 'resultado' | 'primeraRota'>): string {
  return v.resultado === 'Integra' ? 'Íntegra' : `Rota desde la secuencia ${v.primeraRota ?? '—'}`
}

const MODULOS: Record<string, string> = {
  aprobaciones: 'Aprobaciones', auditoria: 'Auditoría', boveda: 'Bóveda', caja: 'Caja', canales: 'Canales', catalogos: 'Catálogos',
  clientes: 'Clientes', contabilidad: 'Contabilidad', creditos: 'Créditos', cuentas: 'Cuentas', general: 'General', organizacion: 'Organización',
  parametros: 'Parámetros', productos: 'Productos', reportes: 'Reportes', seguridad: 'Seguridad', sistema: 'Sistema', tarjetas: 'Tarjetas', transacciones: 'Transacciones',
}
const SIGLAS: Record<string, string> = { APR: 'Aprobación', AUD: 'Auditoría', CLI: 'Cliente', CTA: 'Cuenta', TAR: 'Tarjeta', CAJ: 'Caja', PRD: 'Producto', CRE: 'Crédito', CON: 'Contabilidad' }

/** Módulo con su nombre en español; si no está en la lista, el código con la primera letra en mayúscula. */
export function nombreModulo(modulo: string): string {
  return MODULOS[modulo] ?? modulo.charAt(0).toUpperCase() + modulo.slice(1)
}

/** APR_SOLICITUD_CREADA → «Aprobación · solicitud creada». El código original se conserva aparte. */
export function nombreEvento(codigo: string): string {
  const [primera, ...resto] = codigo.split('_')
  const sigla = SIGLAS[primera]
  const palabras = (sigla ? resto : [primera, ...resto]).join(' ').toLowerCase()
  if (!sigla) return palabras.charAt(0).toUpperCase() + palabras.slice(1)
  return palabras ? `${sigla} · ${palabras}` : sigla
}
