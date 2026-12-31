import { z } from 'zod'

import { aceptadaSchema, ApiError, apiClient } from '@/shared/api'
import {
  CATALOGOS_ENDPOINTS,
  actividadEconomicaSchema,
  agenciaSchema,
  canalSchema,
  confirmacionSchema,
  comisionSchema,
  catalogoAdministrableSchema,
  ciudadSchema,
  denominacionSchema,
  jurisdiccionSchema,
  paisSchema,
  productoSchema,
  redSchema,
  registroCatalogoSchema,
  seguroSchema,
  sistemaAmortizacionSchema,
  tasaInteresSchema,
  tipoAntecedenteSchema,
  tipoCreditoSchema,
  tipoMovimientoCajaSchema,
  type Confirmacion,
  type TasaInteresCreate,
  type ValorCampo,
  type TipoProducto,
  type TipoTarjeta,
} from '@/features/catalogos/api/catalogos.contract'

/**
 * GET de una lista y validación de su forma. Si la respuesta no es la esperada (p. ej. HTML porque
 * el backend no está conectado) se rechaza con un ApiError en vez de romper el formulario.
 */
async function getLista<T extends z.ZodType>(url: string, schema: T, params?: Record<string, string>) {
  const { data, status } = await apiClient.get<unknown>(url, { params })
  const result = schema.array().safeParse(data)
  if (!result.success) {
    throw new ApiError('No pudimos cargar el catálogo. Inténtalo más tarde.', status, 'respuesta_invalida')
  }
  return result.data as z.infer<T>[]
}

export const getPaises = () => getLista(CATALOGOS_ENDPOINTS.paises, paisSchema)

export const getCiudades = (codigoPais: string) => getLista(CATALOGOS_ENDPOINTS.ciudades(codigoPais), ciudadSchema)
export const getCantones = () => getLista(CATALOGOS_ENDPOINTS.cantones, jurisdiccionSchema)
export const getParroquias = (canton: string) => getLista(CATALOGOS_ENDPOINTS.parroquias(canton), jurisdiccionSchema)

export const getActividadesEconomicas = () =>
  getLista(CATALOGOS_ENDPOINTS.actividadesEconomicas, actividadEconomicaSchema)

export const getTiposAntecedente = () => getLista(CATALOGOS_ENDPOINTS.tiposAntecedente, tipoAntecedenteSchema)

export const getMotivosEstadoTarjeta = () => getLista(CATALOGOS_ENDPOINTS.motivosEstadoTarjeta, z.string())

export const getDenominaciones = () => getLista(CATALOGOS_ENDPOINTS.denominaciones, denominacionSchema)

export const getAgencias = () => getLista(CATALOGOS_ENDPOINTS.agencias, agenciaSchema)

/**
 * Sin filtros devuelve todos los productos activos con sus subproductos. `tipoTarjeta` deja solo
 * productos Tarjeta con los subproductos de ese tipo (emisión de tarjetas, TAR-01).
 */
export const getProductos = (tipo?: TipoProducto, tipoTarjeta?: TipoTarjeta, idCliente?: number) => {
  const params: Record<string, string> = {}
  if (idCliente != null) params.idCliente = String(idCliente)
  if (tipo) params.tipo = tipo
  if (tipoTarjeta) params.tipoTarjeta = tipoTarjeta
  return getLista(CATALOGOS_ENDPOINTS.productos, productoSchema, params)
}

export const getRedes = () => getLista(CATALOGOS_ENDPOINTS.redes, redSchema)

export const getCanales = () => getLista(CATALOGOS_ENDPOINTS.canales, canalSchema)

export const getTiposCredito = () => getLista(CATALOGOS_ENDPOINTS.tiposCredito, tipoCreditoSchema)

export const getTiposMovimientoCaja = () =>
  getLista(CATALOGOS_ENDPOINTS.tiposMovimientoCaja, tipoMovimientoCajaSchema)

export const getSistemasAmortizacion = () =>
  getLista(CATALOGOS_ENDPOINTS.sistemasAmortizacion, sistemaAmortizacionSchema)

/** Todas las tasas, o solo las de un tipo de crédito */
export const getTasasInteres = (idTipoCredito?: number) =>
  getLista(
    CATALOGOS_ENDPOINTS.tasasInteres,
    tasaInteresSchema,
    idTipoCredito ? { idTipoCredito: String(idTipoCredito) } : undefined,
  )

/** 201 con la tasa creada (solo ADMIN) */
export async function crearTasaInteres(body: TasaInteresCreate) {
  const { data, status } = await apiClient.post<unknown>(CATALOGOS_ENDPOINTS.tasasInteres, body)
  const result = tasaInteresSchema.safeParse(data)
  if (!result.success) {
    throw new ApiError('No pudimos leer la respuesta del servidor. Inténtalo más tarde.', status, 'respuesta_invalida')
  }
  return result.data
}

export const getCatalogosAdministrables = () =>
  getLista(CATALOGOS_ENDPOINTS.administracion, catalogoAdministrableSchema)

/** Todas las filas, activas e inactivas */
export const getRegistrosCatalogo = (clave: string) => getLista(CATALOGOS_ENDPOINTS.registros(clave), registroCatalogoSchema)

/** Resultado de un cambio: aplicado, o en la cola de aprobación con su número de solicitud */
export interface CambioCatalogo {
  idSolicitud: number | null
}

/** 202: el cambio espera a otra persona (canales y denominaciones) */
function enAprobacion(data: unknown, status: number): CambioCatalogo {
  const result = aceptadaSchema.safeParse(data)
  if (!result.success) {
    throw new ApiError('No pudimos leer la respuesta del servidor. Inténtalo más tarde.', status, 'respuesta_invalida')
  }
  return { idSolicitud: result.data.idSolicitud }
}

function cambioAplicado(data: unknown, status: number): CambioCatalogo {
  if (status === 202) return enAprobacion(data, status)
  if (!registroCatalogoSchema.safeParse(data).success) {
    throw new ApiError('No pudimos leer la respuesta del servidor. Inténtalo más tarde.', status, 'respuesta_invalida')
  }
  return { idSolicitud: null }
}

/** PATCH (solo ADMIN): solo los campos que cambian, o `estado` */
export async function actualizarRegistroCatalogo(clave: string, id: string, body: Record<string, ValorCampo>) {
  const { data, status } = await apiClient.patch<unknown>(CATALOGOS_ENDPOINTS.registro(clave, id), body)
  return cambioAplicado(data, status)
}

export const getComisiones = () => getLista(CATALOGOS_ENDPOINTS.comisiones, comisionSchema)

export const getSeguros = () => getLista(CATALOGOS_ENDPOINTS.seguros, seguroSchema)

/** POST (solo ADMIN): 201 con la fila creada */
const cabecerasConfirmacion = (c?: Confirmacion) =>
  c ? { headers: { 'X-Confirmacion-Token': c.token, 'X-Confirmacion-Codigo': c.codigo } } : undefined

export async function pedirConfirmacion(clave: string) {
  const { data, status } = await apiClient.post<unknown>(CATALOGOS_ENDPOINTS.confirmacion(clave))
  const result = confirmacionSchema.safeParse(data)
  if (!result.success) {
    throw new ApiError('No pudimos leer la respuesta del servidor. Inténtalo más tarde.', status, 'respuesta_invalida')
  }
  return result.data
}

export async function crearRegistroCatalogo(clave: string, body: Record<string, ValorCampo>, confirmacion?: Confirmacion) {
  const { data, status } = await apiClient.post<unknown>(CATALOGOS_ENDPOINTS.registros(clave), body, cabecerasConfirmacion(confirmacion))
  return cambioAplicado(data, status)
}

/** DELETE (solo ADMIN): 204; si alguien lo usa, 409 ITEM_EN_USO */
export async function eliminarRegistroCatalogo(clave: string, id: string, confirmacion?: Confirmacion) {
  const { data, status } = await apiClient.delete<unknown>(CATALOGOS_ENDPOINTS.registro(clave, id), cabecerasConfirmacion(confirmacion))
  return status === 202 ? enAprobacion(data, status) : { idSolicitud: null }
}
