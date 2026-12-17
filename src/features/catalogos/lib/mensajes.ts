import type { ApiError } from '@/shared/api'

const MENSAJES: Record<string, string> = {
  REGISTRO_DUPLICADO: 'Ya existe otro registro con ese nombre o código (puede pertenecer a otro grupo de productos).',
  REGISTRO_NO_ENCONTRADO: 'El registro ya no existe. Recarga la lista.',
  CATALOGO_NO_EXISTE: 'Ese catálogo no existe.',
  DATOS_INVALIDOS: 'Revisa los datos: hay valores que no son válidos.',
  CODIGO_DUPLICADO: 'Ya existe un registro con ese código o nombre (puede pertenecer a otro grupo de productos).',
  ITEM_EN_USO: 'El registro se usa en otros datos: no se elimina. Desactívalo para que deje de ofrecerse.',
  ALTA_NO_PERMITIDA: 'Este catálogo no admite altas desde aquí.',
  BAJA_NO_PERMITIDA: 'Este catálogo no admite eliminar: desactiva el registro.',
  CONFIRMACION_REQUERIDA: 'Este cambio requiere el código de confirmación.',
  CONFIRMACION_INVALIDA: 'El código no coincide o venció. Pide uno nuevo e inténtalo otra vez.',
  ORIGEN_NO_PERMITIDO: 'La solicitud no llegó por el canal autorizado. Recarga la página e inténtalo otra vez.',
  USUARIO_INTERNO_NO_VINCULADO: 'Tu usuario no está habilitado para esta operación. Pide al administrador que lo vincule.',
  REFERENCIA_INVALIDA: 'Hay un dato que apunta a un registro que no existe (por ejemplo, el país).',
  // #770 · El alta se revierte entera: no quedó ninguna comisión a medias
  CONFIGURACION_INCOMPLETA: 'La comisión no se registró: falta la versión inicial de su tarifa en la base de datos (E1-12). Avisa a soporte; no hace falta reintentar hasta que lo corrijan.',
}

export function mensajeErrorCatalogo(error: ApiError) {
  if (error.code === 'SIN_PERMISO') return 'Solo un administrador puede cambiar los catálogos.'
  // DATOS_INVALIDOS del backend ya dice qué campo falla
  if (error.code === 'DATOS_INVALIDOS' && error.message) return error.message
  // #770 · Servicio básico con valor, cargo sobre su máximo o porcentaje sobre 100: el backend dice cuál regla aplica
  if (error.code === 'COMISION_FUERA_DE_NORMA') return error.message || 'La comisión está fuera de norma. Revisa la categoría y el valor.'
  return MENSAJES[error.code] ?? error.message
}

/** Solo mensajes propios por código conocido; conserva mensajes externos aunque coincidan con el catálogo. */
export function mensajeErrorCatalogoLocalizado(error: ApiError, traducir: (source: string) => string) {
  if (error.code === 'DATOS_INVALIDOS' && error.message) return error.message
  if (error.code === 'SIN_PERMISO' || Object.hasOwn(MENSAJES, error.code)) return traducir(mensajeErrorCatalogo(error))
  return error.message
}

/** Aviso tras un cambio que quedó en la cola de aprobación */
export function mensajeSolicitud(idSolicitud: number) {
  return `Enviamos la solicitud ${idSolicitud} a aprobación: el cambio rige cuando otra persona la apruebe.`
}
