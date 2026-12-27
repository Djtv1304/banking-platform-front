import type { Message, MessageValues } from '@/shared/i18n/catalog'
import { LOCALES, type Language } from '@/shared/i18n/language-store'
import { formatCurrency } from '@/shared/i18n/formats'

export interface AvisoProducto {
  mensaje: Message
  valores?: MessageValues
}

export function fechaProducto(language: Language, fecha: string) {
  if (language === 'es' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return fecha
  const date = new Date(fecha + 'T00:00:00Z')
  return Number.isNaN(date.getTime()) ? fecha : new Intl.DateTimeFormat(LOCALES[language], { dateStyle: 'medium', timeZone: 'UTC' }).format(date)
}

import { z } from 'zod'

import type { ApiError } from '@/shared/api'
import type { TipoTasa } from '@/features/catalogos'
import { CODIGO_TIPO_CERTIFICADO, tipoCuentaSchema } from '@/features/organizacion/api/productos.contract'
import type {
  GrupoProducto,
  ProductoAdmin,
  ProductoCreate,
  ProductoUpdate,
  SegmentoCredito,
  TipoProductoAdmin,
  TipoTarjeta,
} from '@/features/organizacion/api/productos.contract'

/*
 * Formularios de productos y subproductos: mismas reglas que el backend (`/api/v1/productos`).
 * Los campos son texto; el esquema arma los valores del body y los vacíos quedan en `undefined`.
 */

/** Sin caracteres de control: el texto termina en pantallas, reportes y la auditoría */
const sinControl = (valor: string) =>
  [...valor].every((caracter) => {
    const codigo = caracter.charCodeAt(0)
    return codigo > 0x1f && codigo !== 0x7f
  })

const nombre = z
  .string()
  .trim()
  .min(3, 'Usa al menos 3 caracteres.')
  .max(100, 'Usa 100 caracteres como máximo.')
  .refine(sinControl, 'Escribe el nombre en una sola línea.')

const descripcion = z
  .string()
  .trim()
  .max(250, 'Usa 250 caracteres como máximo.')
  .refine(sinControl, 'Escribe la descripción en una sola línea.')
  .transform((valor) => valor || undefined)

export const ETIQUETA_TIPO: Record<TipoProductoAdmin, string> = {
  Cuenta: 'Cuenta',
  Credito: 'Crédito',
  Tarjeta: 'Tarjeta',
  Inversion: 'Inversión',
}

/** Grupos de los segmentos de crédito SEPS, en el orden del selector */
export const ETIQUETA_GRUPO_SEGMENTO: Record<string, string> = {
  PRODUCTIVO: 'Productivo',
  CONSUMO: 'Consumo',
  EDUCATIVO: 'Educativo',
  VIVIENDA: 'Vivienda',
  MICROCREDITO: 'Microcrédito',
}

/** Segmentos agrupados para el selector, respetando el orden del catálogo */
export function segmentosAgrupados(segmentos: readonly { codigo: string; nombre: string; grupo: string; orden: number }[]) {
  const grupos = new Map<string, { grupo: string; etiqueta: string; segmentos: { codigo: string; nombre: string }[] }>()
  for (const s of [...segmentos].sort((a, b) => a.orden - b.orden)) {
    const g = grupos.get(s.grupo) ?? { grupo: s.grupo, etiqueta: ETIQUETA_GRUPO_SEGMENTO[s.grupo] ?? s.grupo, segmentos: [] }
    g.segmentos.push({ codigo: s.codigo, nombre: s.nombre })
    grupos.set(s.grupo, g)
  }
  return [...grupos.values()]
}

const camposProducto = z.object({
  codigoProducto: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{3,10}$/, 'Usa de 3 a 10 letras, números o guiones, sin espacios.'),
  nombreProducto: nombre,
  descripcion,
  tipoCuenta: z.string(),
  montoAperturaMinimo: z.string().trim(),
  segmentoCredito: z.string(),
  idRed: z.string(),
  tipoTarjeta: z.string(),
  permiteOperacionesPresenciales: z.boolean(),
})

/** Lo que pide cada naturaleza: Cuenta (tipo de cuenta y monto), Crédito (segmento), Tarjeta
 * (red y tipo); Inversión, nada más. La naturaleza la fija el producto de la pestaña */
export function productoFormSchema(naturaleza: TipoProductoAdmin) {
  return camposProducto.superRefine((valor, ctx) => {
    const falta = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
    if (naturaleza === 'Cuenta') {
      if (!tipoCuentaSchema.safeParse(valor.tipoCuenta).success) falta('tipoCuenta', 'Elige el tipo de cuenta.')
      if (valor.montoAperturaMinimo !== '' && !/^\d{1,13}(\.\d{1,2})?$/.test(valor.montoAperturaMinimo)) {
        falta('montoAperturaMinimo', 'Usa un monto en dólares, con hasta 2 decimales.')
      }
    }
    if (naturaleza === 'Credito' && !valor.segmentoCredito) falta('segmentoCredito', 'Elige el segmento de crédito.')
    if (naturaleza === 'Tarjeta') {
      if (!valor.idRed) falta('idRed', 'Elige la red de la tarjeta.')
      if (!['Debito', 'Credito'].includes(valor.tipoTarjeta)) falta('tipoTarjeta', 'Elige si es de débito o de crédito.')
    }
  })
}

export type ProductoFormInput = z.input<typeof camposProducto>
export type ProductoFormData = z.output<typeof camposProducto>
export type CampoProducto = keyof ProductoFormInput

export const VALORES_NUEVO: ProductoFormInput = {
  codigoProducto: '',
  nombreProducto: '',
  descripcion: '',
  tipoCuenta: '',
  montoAperturaMinimo: '',
  segmentoCredito: '',
  idRed: '',
  tipoTarjeta: '',
  permiteOperacionesPresenciales: true,
}

export const valoresEdicion = (producto: ProductoAdmin): ProductoFormInput => ({
  codigoProducto: producto.codigoProducto,
  nombreProducto: producto.nombreProducto,
  descripcion: producto.descripcion ?? '',
  tipoCuenta: producto.codigoTipoProducto === CODIGO_TIPO_CERTIFICADO ? CODIGO_TIPO_CERTIFICADO : producto.tipoCuenta ?? '',
  montoAperturaMinimo: producto.montoAperturaMinimo != null ? String(producto.montoAperturaMinimo) : '',
  segmentoCredito: producto.segmentoCredito ?? '',
  idRed: producto.idRed != null ? String(producto.idRed) : '',
  tipoTarjeta: producto.tipoTarjeta ?? '',
  permiteOperacionesPresenciales: producto.permiteOperacionesPresenciales,
})

/** Solo los campos de la naturaleza del grupo: el backend rechaza los que no aplican */
export function payloadCrear(
  datos: ProductoFormData, grupo: Pick<GrupoProducto, 'idGrupoProducto' | 'naturaleza'>, idTipoCertificado?: number,
): ProductoCreate {
  const tipo = grupo.naturaleza
  const body: ProductoCreate = {
    idGrupoProducto: grupo.idGrupoProducto,
    codigoProducto: datos.codigoProducto,
    nombreProducto: datos.nombreProducto,
    tipoProducto: tipo,
    permiteOperacionesPresenciales: datos.permiteOperacionesPresenciales,
  }
  if (datos.descripcion) body.descripcion = datos.descripcion
  if (tipo === 'Cuenta') {
    if (datos.tipoCuenta === CODIGO_TIPO_CERTIFICADO) body.idTipoProducto = idTipoCertificado
    else body.tipoCuenta = datos.tipoCuenta as ProductoCreate['tipoCuenta']
    if (datos.montoAperturaMinimo) body.montoAperturaMinimo = Number(datos.montoAperturaMinimo)
  }
  if (tipo === 'Credito') body.segmentoCredito = datos.segmentoCredito as SegmentoCredito
  if (tipo === 'Tarjeta') {
    body.idRed = Number(datos.idRed)
    body.tipoTarjeta = datos.tipoTarjeta as TipoTarjeta
  }
  return body
}

/** Solo lo que cambió. Objeto vacío = nada que enviar. Descripción vaciada = `null` (se borra) */
export function payloadEdicion(inicial: ProductoFormInput, datos: ProductoFormData, naturaleza?: TipoProductoAdmin): ProductoUpdate {
  const body: ProductoUpdate = {}
  if (datos.codigoProducto !== inicial.codigoProducto.trim().toUpperCase()) body.codigoProducto = datos.codigoProducto
  if (datos.nombreProducto !== inicial.nombreProducto) body.nombreProducto = datos.nombreProducto
  if ((datos.descripcion ?? '') !== inicial.descripcion.trim()) body.descripcion = datos.descripcion ?? null
  if (datos.permiteOperacionesPresenciales !== inicial.permiteOperacionesPresenciales) {
    body.permiteOperacionesPresenciales = datos.permiteOperacionesPresenciales
  }
  if (
    naturaleza === 'Cuenta' &&
    datos.montoAperturaMinimo !== '' &&
    Number(datos.montoAperturaMinimo) !== Number(inicial.montoAperturaMinimo || '0')
  ) {
    body.montoAperturaMinimo = Number(datos.montoAperturaMinimo)
  }
  if (naturaleza === 'Credito' && datos.segmentoCredito && datos.segmentoCredito !== inicial.segmentoCredito) {
    body.segmentoCredito = datos.segmentoCredito as SegmentoCredito
  }
  return body
}

/** Prefijos que definían débito o crédito antes de que el producto guardara su tipo de tarjeta */
export const PREFIJOS_TARJETA = ['TDB', 'TCR'] as const

/** exigirPrefijo: solo en productos de tarjeta anteriores, sin tipo de tarjeta propio */
export function subProductoFormSchema(tipoProducto: TipoProductoAdmin, exigirPrefijo = false) {
  return z
    .object({
      codigoSubProducto: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z0-9-]{3,15}$/, 'Usa de 3 a 15 letras, números o guiones.'),
      nombreSubProducto: nombre,
      idBin: z.number().int().positive().optional(),
      edadMinima: z.number().int().min(0).max(120).optional(),
      edadMaxima: z.number().int().min(0).max(120).optional(),
      tipoClientePermitido: z.enum(['Natural', 'Juridico', 'Ambos']).optional(),
      requiereTutor: z.boolean().optional(),
      maximoPorCliente: z.number().int().min(1).max(32767).optional(),
    })
    .superRefine((valor, ctx) => {
      if (valor.edadMinima != null && valor.edadMaxima != null && valor.edadMaxima < valor.edadMinima) {
        ctx.addIssue({ code: 'custom', path: ['edadMaxima'], message: 'La edad máxima no puede ser menor que la mínima.' })
      }
      if (tipoProducto === 'Tarjeta' && exigirPrefijo && !PREFIJOS_TARJETA.some((p) => valor.codigoSubProducto.startsWith(p))) {
        ctx.addIssue({
          code: 'custom',
          path: ['codigoSubProducto'],
          message: 'En tarjetas, empieza por TDB (débito) o TCR (crédito).',
        })
      }
    })
}

export type SubProductoFormInput = z.input<ReturnType<typeof subProductoFormSchema>>
export type SubProductoFormData = z.output<ReturnType<typeof subProductoFormSchema>>

const MENSAJES: Record<string, string> = {
  CODIGO_DUPLICADO: 'Ya existe un registro con ese código.',
  PRODUCTO_SIN_SUBPRODUCTOS: 'Agrega al menos un subproducto antes de activar el producto.',
  GRUPO_NO_EXISTE: 'El producto de esta pestaña no existe o está inactivo. Recarga la página.',
  BIN_NO_APLICA: 'El BIN no existe, está inactivo o es de otra red.',
  COMISION_NO_APLICA: 'Hay comisiones o recargos de otro producto.',
  SEGURO_NO_APLICA: 'Hay seguros que pertenecen a otro producto.',
  RED_NO_EXISTE: 'La red elegida no existe o está inactiva.',
  CODIGO_TARJETA_INVALIDO: 'En este producto de tarjeta, el código empieza por TDB (débito) o TCR (crédito).',
  PRODUCTO_NO_ENCONTRADO: 'El producto ya no existe. Recarga la lista.',
  SUBPRODUCTO_NO_ENCONTRADO: 'El subproducto ya no existe. Recarga la lista.',
  DATOS_INVALIDOS: 'Revisa los datos: hay valores que no son válidos.',
  CAMPO_NO_APLICA: 'Ese dato no aplica a este tipo de producto.',
  TASA_NO_APLICA: 'Hay tasas que ya no existen o no son del tipo de crédito del producto. Recarga e intenta otra vez.',
  SISTEMA_NO_EXISTE: 'Hay sistemas de amortización que ya no existen o están inactivos.',
  CANAL_NO_EXISTE: 'Hay canales que ya no existen o están inactivos. Recarga e intenta otra vez.',
  CUPO_MENOR_QUE_PERSONALIZADO:
    'Hay cuentas con cupos personalizados mayores en ese canal. Ajústalos antes de bajar o quitar el máximo.',
  TASAS_SOLAPADAS: 'Dos tasas de crédito vinculadas se cruzan en monto y fechas: deja solo una para cada rango.',
  COMISION_NO_EXISTE: 'Hay comisiones que ya no existen o están inactivas. Recarga e intenta otra vez.',
  SEGURO_NO_EXISTE: 'Hay seguros que ya no existen o están inactivos. Recarga e intenta otra vez.',
  TIPO_PRODUCTO_INVALIDO: 'El tipo seleccionado no corresponde al producto.',
  ESTADO_INVALIDO: 'El cambio de estado no est\u00e1 permitido.',
  PRODUCTO_NO_EDITABLE: 'Los datos solo se editan en Borrador y sin uso.',
  PRODUCTO_EN_USO: 'El producto tiene cuentas, tarjetas o créditos: no se elimina, solo se desactiva.',
  PRODUCTO_CON_CUENTAS: 'Tiene cuentas, tarjetas o créditos abiertos: no se retira. Suspéndelo para dejar de venderlo.',
  COMISION_NO_APLICA_CREDITO: 'Un crédito no lleva comisiones, solo recargos (Res. 165-2015-F art. 12).',
  SEGURO_SOLO_CREDITO: 'Los seguros se vinculan solo a créditos o a tarjetas de crédito.',
  PRODUCTO_ACTIVO: 'Desactiva el producto antes de eliminarlo.',
  ELEGIBILIDAD_INVALIDA: 'La edad máxima no puede ser menor que la mínima.',
  CUPOS_INCOHERENTES: 'El cupo mensual debe ser mayor o igual que el diario, y el máximo por transacción no puede superar el diario.',
  ORIGEN_NO_PERMITIDO: 'La solicitud no llegó por el canal autorizado. Recarga la página e inténtalo otra vez.',
  USUARIO_INTERNO_NO_VINCULADO: 'Tu usuario no está habilitado para esta operación. Pide al administrador que lo vincule.',
}

export const esErrorProductoPropio = (error: ApiError) => error.status === 403 || Object.hasOwn(MENSAJES, error.code)

export function mensajeErrorProducto(error: ApiError, traducir?: (mensaje: string) => string) {
  const mensaje = error.status === 403 ? 'No tienes permiso para esta operación.' : MENSAJES[error.code] ?? error.message
  return traducir && esErrorProductoPropio(error) ? traducir(mensaje) : mensaje
}

const CAMPO_DEL_ERROR: Record<string, CampoProducto> = {
  CODIGO_DUPLICADO: 'codigoProducto',
  RED_NO_EXISTE: 'idRed',
}

export const campoDelError = (error: ApiError): CampoProducto | null => CAMPO_DEL_ERROR[error.code] ?? null

/** Texto de las condiciones según el tipo, para leer el producto de un vistazo */
export function condicionesDe(producto: ProductoAdmin) {
  if (producto.tipoProducto === 'Cuenta') {
    const monto = (producto.montoAperturaMinimo ?? 0).toLocaleString('es-EC', { style: 'currency', currency: 'USD' })
    return `Cuenta de ${(producto.tipoCuenta ?? '').toLowerCase()} · apertura mínima ${monto}`
  }
  if (producto.tipoProducto === 'Credito') {
    if (!producto.segmentoCredito) return 'Crédito'
    return `Crédito · ${producto.segmentoCredito} – ${producto.nombreSegmento ?? 'segmento'}`
  }
  if (producto.tipoProducto === 'Inversion') return 'Depósito a plazo'
  const tipo = producto.tipoTarjeta === 'Debito' ? 'de débito' : producto.tipoTarjeta === 'Credito' ? 'de crédito' : ''
  return ['Tarjeta', tipo, producto.nombreRed ?? ''].filter(Boolean).join(' ')
}

/** Sin tildes ni mayúsculas: «credito» encuentra «Crédito de consumo» */
const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Busca en código, nombre, descripción, tipo y nombres de subproductos */
export function filtrarProductos(productos: readonly ProductoAdmin[], busqueda: string) {
  const termino = normalizar(busqueda.trim())
  if (!termino) return [...productos]
  return productos.filter((p) =>
    normalizar(
      [
        p.codigoProducto,
        p.nombreProducto,
        p.descripcion ?? '',
        ETIQUETA_TIPO[p.tipoProducto],
        ...p.subproductos.flatMap((s) => [s.codigoSubProducto, s.nombreSubProducto]),
      ].join(' '),
    ).includes(termino),
  )
}

export const rutaProducto = (idProducto: number) => `/productos/${idProducto}`

/** La pestaña del grupo en la lista de Productos */
export const rutaGrupo = (codigoGrupo: string | null | undefined) =>
  codigoGrupo ? `/productos?grupo=${encodeURIComponent(codigoGrupo)}` : '/productos'

/** Subproductos del grupo (por id; los anteriores a los grupos, por su naturaleza) */
export function subproductosDelGrupo(productos: readonly ProductoAdmin[], grupo: Pick<GrupoProducto, 'idGrupoProducto' | 'naturaleza'> & { codigo?: string }, estado = 'todos') {
  return productos.filter((p) => {
    const certificado = p.codigoTipoProducto === CODIGO_TIPO_CERTIFICADO || p.tipoCuenta === CODIGO_TIPO_CERTIFICADO
    const delGrupo = p.idGrupoProducto != null
      ? p.idGrupoProducto === grupo.idGrupoProducto
      : p.tipoProducto === grupo.naturaleza && certificado === (grupo.codigo === 'APO')
    const estadoProducto = p.estadoCatalogo ?? (p.estado === 'A' ? 'Activo' : 'Suspendido')
    return delGrupo && (estado === 'todos' || estadoProducto === estado || p.subproductos.some((s) => (s.estadoCatalogo ?? (s.estado === 'A' ? 'Activo' : 'Suspendido')) === estado))
  })
}

/** Catálogos del grupo que se administran desde su pestaña, según su naturaleza */
export type CatalogoDelGrupo = 'comisiones' | 'recargos' | 'seguros' | 'tasas-interes' | 'sistemas-amortizacion' | 'redes' | 'bines' | 'segmentos-credito'

export const CATALOGOS_POR_NATURALEZA: Record<TipoProductoAdmin, readonly CatalogoDelGrupo[]> = {
  Cuenta: ['comisiones', 'tasas-interes', 'seguros'],
  Tarjeta: ['comisiones', 'tasas-interes', 'seguros', 'redes', 'bines'],
  // Res. 165-2015-F art. 12: en crédito no hay comisiones, solo recargos
  Credito: ['segmentos-credito', 'sistemas-amortizacion', 'seguros', 'tasas-interes', 'recargos'],
  Inversion: ['tasas-interes', 'recargos', 'seguros'],
}

export const ETIQUETA_CATALOGO: Record<CatalogoDelGrupo, string> = {
  comisiones: 'Comisiones y recargos',
  recargos: 'Recargos',
  seguros: 'Seguros',
  'tasas-interes': 'Tasas de interés',
  'sistemas-amortizacion': 'Sistemas de amortización',
  redes: 'Redes',
  bines: 'BIN',
  'segmentos-credito': 'Segmentos de crédito',
}

/** Tipos de tasa que se crean desde la pestaña de cada naturaleza */
export const TASAS_POR_NATURALEZA: Record<TipoProductoAdmin, readonly TipoTasa[]> = {
  Cuenta: ['AHORRO'],
  Tarjeta: ['TARJETA_COMPRA', 'TARJETA_AVANCE', 'TARJETA_DIFERIDO', 'TARJETA_EXTERIOR', 'TARJETA_MORA'],
  Credito: ['CREDITO'],
  Inversion: ['INVERSION'],
}

export const porcentaje = (fraccion: number, language: Language = 'es') =>
  `${(fraccion * 100).toLocaleString(LOCALES[language], { maximumFractionDigits: 2 })} %`

export const dinero = (valor: number | null | undefined, language: Language = 'es') =>
  valor == null ? (language === 'es' ? 'sin límite' : 'no limit') : formatCurrency(language, valor, 'USD')
