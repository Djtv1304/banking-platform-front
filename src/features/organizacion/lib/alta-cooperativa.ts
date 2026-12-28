import { toApiError } from '@/shared/api'
import {
  crearOrganizacionEntidad,
  inicializarEntidad,
  listarEntidades,
  registrarEntidad,
  type EntidadPlataforma,
  type PrimerAdministrador,
} from '@/features/organizacion/api/plataforma-entidades'

export const RUTA_ALTA_COOPERATIVA = '/plataforma/entidades/alta'

export type EstadoPaso = 'pendiente' | 'en_curso' | 'completado' | 'error' | 'sin_confirmar'

const ERRORES_CATALOGOS = ['SIEMBRA_NO_DISPONIBLE', 'ENTIDAD_NO_SEMBRABLE']
/** El backend los responde después de sembrar: los catálogos ya quedaron */
const ERRORES_ADMINISTRADOR = [
  'MATRIZ_NO_ENCONTRADA', 'AGENCIA_INVALIDA', 'PRIMER_ADMIN_YA_EXISTE', 'PRIMER_ADMIN_NO_DISPONIBLE',
  'USUARIO_DUPLICADO', 'WORKOS_NO_DISPONIBLE', 'WORKOS_RECHAZO',
]

/** Sin respuesta útil del servidor: pudo completarse. */
function resultadoIncierto(error: unknown) {
  const { status, code } = toApiError(error)
  return code !== 'ORGANIZACION_PENDIENTE' && (status === null || status >= 500 || code === 'respuesta_invalida')
}

/** Reintentar con los mismos datos solo sirve si no se sabe qué pasó o el fallo es temporal. */
export function reintentarTalCual(error: unknown) {
  const { code } = toApiError(error)
  return resultadoIncierto(error) || code === 'ORGANIZACION_PENDIENTE' || code.endsWith('_NO_DISPONIBLE')
}

/** Avance confirmado: entidad, organización, catálogos y primer administrador. */
export function pasosAlta({ entidad, completada, enCurso, error }: {
  entidad: EntidadPlataforma | null
  completada: boolean
  enCurso: boolean
  error: unknown
}): [EstadoPaso, EstadoPaso, EstadoPaso, EstadoPaso] {
  if (completada) return ['completado', 'completado', 'completado', 'completado']
  const actual: EstadoPaso = enCurso ? 'en_curso'
    : !error ? 'pendiente'
      : resultadoIncierto(error) ? 'sin_confirmar' : 'error'
  if (!entidad) return [actual, 'pendiente', 'pendiente', 'pendiente']
  if (entidad.organizacionPendiente) return ['completado', actual, 'pendiente', 'pendiente']
  if (enCurso || !error) return ['completado', 'completado', actual, actual]
  const { code } = toApiError(error)
  if (ERRORES_CATALOGOS.includes(code)) return ['completado', 'completado', 'error', 'pendiente']
  if (ERRORES_ADMINISTRADOR.includes(code)) return ['completado', 'completado', 'completado', 'error']
  return ['completado', 'completado', 'sin_confirmar', 'sin_confirmar']
}

/**
 * Ejecuta solo lo que falta. `incierto` recuerda que un alta anterior pudo guardarse sin respuesta:
 * antes de repetirla se busca en la lista, para no duplicar ni adoptar una entidad ajena por su RUC.
 */
export async function ejecutarAlta({ entidad, datosEntidad, administrador, incierto, onEntidad }: {
  entidad: EntidadPlataforma | null
  datosEntidad: { nombre: string; ruc: string }
  administrador: PrimerAdministrador
  incierto: { current: boolean }
  onEntidad: (entidad: EntidadPlataforma) => void
}) {
  let actual = entidad
  if (!actual) {
    actual = await registrarSinDuplicar(datosEntidad, incierto)
    onEntidad(actual)
  }
  if (actual.organizacionPendiente) {
    actual = await crearOrganizacionEntidad(actual.idEntidad)
    onEntidad(actual)
  }
  return inicializarEntidad(actual.idEntidad, administrador)
}

async function registrarSinDuplicar({ nombre, ruc }: { nombre: string; ruc: string }, incierto: { current: boolean }) {
  const buscar = async () => (await listarEntidades()).find((e) => e.ruc === ruc && e.nombre === nombre)
  if (incierto.current) {
    const guardada = await buscar()
    if (guardada) return guardada
    incierto.current = false
  }
  try {
    return await registrarEntidad({ nombre, ruc, estado: 'I' })
  } catch (error) {
    if (resultadoIncierto(error)) {
      incierto.current = true
      const guardada = await buscar().catch(() => undefined)
      if (guardada) return guardada
    }
    throw error
  }
}
