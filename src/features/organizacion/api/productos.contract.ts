import { z } from 'zod'

/* Productos y subproductos: tipos del catalogo E3-01, altas en Borrador,
 * datos editables solo en Borrador sin uso y eliminacion del producto nunca activado.
 * Consultar depende del rol; crear y editar exigen productos:editar e imprimir la ficha productos:exportar.
 * Estado A/I se conserva por compatibilidad; estadoCatalogo expresa el ciclo de vida.
 */

export const PRODUCTOS_ENDPOINTS = {
  lista: '/api/v1/productos',
  grupos: '/api/v1/productos/grupos',
  segmentos: '/api/v1/productos/segmentos-credito',
  tipos: '/api/v1/productos/tipos',
  producto: (idProducto: number) => `/api/v1/productos/${idProducto}`,
  subproductos: (idProducto: number) => `/api/v1/productos/${idProducto}/subproductos`,
  subproducto: (idSubProducto: number) => `/api/v1/productos/subproductos/${idSubProducto}`,
  cupos: (idSubProducto: number) => `/api/v1/productos/subproductos/${idSubProducto}/cupos`,
  vinculosProducto: (idProducto: number) => `/api/v1/productos/${idProducto}/vinculos`,
  ficha: (idSubProducto: number) => `/api/v1/productos/subproductos/${idSubProducto}/ficha`,
  vinculosSubProducto: (idSubProducto: number) => `/api/v1/productos/subproductos/${idSubProducto}/vinculos`,
  restricciones: (idSubProducto: number) => `/api/v1/productos/subproductos/${idSubProducto}/restricciones`,
  activacion: (idSubProducto: number) => `/api/v1/productos/subproductos/${idSubProducto}/activacion`,
} as const

/** Quién ve Productos; crear y editar dependen del permiso productos:editar */
export const tipoProductoSchema = z.enum(['Cuenta', 'Credito', 'Tarjeta', 'Inversion'])
export const tipoTarjetaSchema = z.enum(['Debito', 'Credito'])
/** Cartera SEPS del tipo de crédito: fija sus cuentas contables */
/** Código SEPS de 2 letras (CP, EP, PY, CO, EC, ES, VI, VS, IN, MI, AS, AA) */
export const segmentoCreditoSchema = z.string()
/** Segmento de crédito SEPS y la cartera contable en la que registra */
export const segmentoCreditoInfoSchema = z.object({
  codigo: z.string(),
  nombre: z.string(),
  grupo: z.string(),
  segmentoContable: z.string(),
  orden: z.number(),
})

/** Producto de primer nivel (Cuentas, Tarjetas, Créditos, Inversiones): una pestaña */
export const grupoProductoSchema = z.object({
  idGrupoProducto: z.number(),
  codigo: z.string(),
  nombre: z.string(),
  naturaleza: tipoProductoSchema,
  descripcion: z.string().nullish(),
  orden: z.number(),
  estado: z.enum(['A', 'I']),
})
export const estadoProductoSchema = z.enum(['A', 'I'])
export const estadoCatalogoSchema = z.enum(['Borrador', 'Activo', 'Suspendido', 'Retirado'])
export const tipoClientePermitidoSchema = z.enum(['Natural', 'Juridico', 'Ambos'])
export const tipoProductoInfoSchema = z.object({ idTipoProducto: z.number(), codigo: z.string(), nombre: z.string(), tipoProducto: tipoProductoSchema, tipoCuenta: z.enum(['Ahorro', 'Corriente']).nullish() })
export const tipoCuentaSchema = z.enum(['Ahorro', 'Corriente'])

export const subProductoAdminSchema = z.object({
  idSubProducto: z.number(),
  idProducto: z.number(),
  codigoSubProducto: z.string(),
  nombreSubProducto: z.string(),
  estado: estadoProductoSchema,
  estadoCatalogo: estadoCatalogoSchema.nullish(),
  fechaRegistro: z.string(),
  /** Solo en tarjetas: el tipo del producto (o, en datos anteriores, el prefijo TDB/TCR) */
  tipoTarjeta: tipoTarjetaSchema.nullish(),
  /** Solo en tarjetas: BIN con el que emite */
  idBin: z.number().nullish(),
  /** Elegibilidad por edad; null = sin límite (menores: edadMaxima 17) */
  edadMinima: z.number().nullish(),
  edadMaxima: z.number().nullish(),
  tipoClientePermitido: tipoClientePermitidoSchema.optional(),
  requiereTutor: z.boolean().optional(),
  idSubProductoRequerido: z.number().nullish(),
  maximoPorCliente: z.number().nullish(),
})

export const productoAdminSchema = z.object({
  idProducto: z.number(),
  codigoProducto: z.string(),
  nombreProducto: z.string(),
  descripcion: z.string().nullish(),
  tipoProducto: tipoProductoSchema,
  idTipoProducto: z.number().nullish(),
  tipoCuenta: tipoCuentaSchema.nullish(),
  montoAperturaMinimo: z.number().nullish(),
  idTipoCredito: z.number().nullish(),
  nombreTipoCredito: z.string().nullish(),
  idRed: z.number().nullish(),
  nombreRed: z.string().nullish(),
  idGrupoProducto: z.number().nullish(),
  codigoGrupo: z.string().nullish(),
  nombreGrupo: z.string().nullish(),
  tipoTarjeta: tipoTarjetaSchema.nullish(),
  segmentoCredito: segmentoCreditoSchema.nullish(),
  nombreSegmento: z.string().nullish(),
  segmentoContable: z.string().nullish(),
  permiteOperacionesPresenciales: z.boolean(),
  estado: estadoProductoSchema,
  estadoCatalogo: estadoCatalogoSchema.nullish(),
  subproductos: z.array(subProductoAdminSchema),
})

export type TipoProductoAdmin = z.infer<typeof tipoProductoSchema>
export type EstadoProducto = z.infer<typeof estadoProductoSchema>
export type TipoCuenta = z.infer<typeof tipoCuentaSchema>
export type ProductoAdmin = z.infer<typeof productoAdminSchema>
export type GrupoProducto = z.infer<typeof grupoProductoSchema>
export type TipoTarjeta = z.infer<typeof tipoTarjetaSchema>
export type SegmentoCredito = z.infer<typeof segmentoCreditoSchema>
export type SegmentoCreditoInfo = z.infer<typeof segmentoCreditoInfoSchema>
export type SubProductoAdmin = z.infer<typeof subProductoAdminSchema>

/** POST · El grupo fija el tipo. Cuenta pide tipoCuenta (y monto); Credito, segmentoCredito (crea
 * su tipo de crédito); Tarjeta, idRed y tipoTarjeta; Inversion, nada más */
export interface ProductoCreate {
  idGrupoProducto: number
  codigoProducto: string
  nombreProducto: string
  descripcion?: string
  idTipoProducto?: number
  tipoProducto?: TipoProductoAdmin
  tipoCuenta?: TipoCuenta
  montoAperturaMinimo?: number
  segmentoCredito?: SegmentoCredito
  idRed?: number
  tipoTarjeta?: TipoTarjeta
  permiteOperacionesPresenciales: boolean
}

/** PATCH · Parcial. El tipo no cambia; el código solo en un producto inactivo y sin uso. `descripcion: null` la borra */
export interface ProductoUpdate {
  codigoProducto?: string
  nombreProducto?: string
  descripcion?: string | null
  montoAperturaMinimo?: number
  permiteOperacionesPresenciales?: boolean
  /** Solo crédito y en Borrador */
  segmentoCredito?: SegmentoCredito
  estadoCatalogo?: z.infer<typeof estadoCatalogoSchema>
  estado?: EstadoProducto
}

export interface SubProductoCreate {
  codigoSubProducto: string
  nombreSubProducto: string
  /** Solo tarjetas */
  idBin?: number
  edadMinima?: number
  tipoClientePermitido?: z.infer<typeof tipoClientePermitidoSchema>
  requiereTutor?: boolean
  idSubProductoRequerido?: number | null
  maximoPorCliente?: number | null
  edadMaxima?: number
}

export interface SubProductoUpdate {
  nombreSubProducto?: string
  idBin?: number | null
  estadoCatalogo?: z.infer<typeof estadoCatalogoSchema>
  estado?: EstadoProducto
  /** null quita el límite */
  edadMinima?: number | null
  tipoClientePermitido?: z.infer<typeof tipoClientePermitidoSchema>
  requiereTutor?: boolean
  idSubProductoRequerido?: number | null
  maximoPorCliente?: number | null
  edadMaxima?: number | null
}

/** Cuentas y tarjetas: máximos por canal. Los cupos que personaliza el cliente no los superan */
export const cupoCanalSchema = z.object({
  idCanal: z.number(),
  codigoCanal: z.string(),
  nombreCanal: z.string(),
  habilitado: z.boolean(),
  cupoDiarioMaximo: z.number().nullish(),
  cupoMensualMaximo: z.number().nullish(),
  montoMaxTransaccion: z.number().nullish(),
  maxTransaccionesDia: z.number().nullish(),
})

export type CupoCanal = z.infer<typeof cupoCanalSchema>

/** PUT (solo ADMIN) · Los canales que no vienen se quitan */
export interface CupoCanalBody {
  idCanal: number
  cupoDiarioMaximo: number
  cupoMensualMaximo: number
  montoMaxTransaccion: number
  maxTransaccionesDia: number
}

/** Cuentas: null = sin esa restricción */
export const restriccionesSchema = z.object({
  diasSinRetiros: z.number().nullish(),
  saldoMinimo: z.number().nullish(),
})

export type Restricciones = z.infer<typeof restriccionesSchema>

export interface RestriccionesBody {
  diasSinRetiros: number | null
  saldoMinimo: number | null
}

/*
 * Vínculos uno a varios con tasas, comisiones, seguros y sistemas de amortización. Lo del producto
 * aplica a todos sus subproductos; lo del subproducto lo personaliza (una comisión con
 * `exonerado` no se cobra en ese subproducto). Por ahora solo se guarda el checklist.
 */
const vinculosBaseSchema = z.object({
  tasasInteres: z.array(z.number()),
  comisiones: z.array(z.object({ idComision: z.number(), exonerado: z.boolean() })),
  seguros: z.array(z.object({ idSeguro: z.number(), esObligatorio: z.boolean() })),
  sistemasAmortizacion: z.array(z.string()),
})

export const vinculosSchema = vinculosBaseSchema.extend({
  /** Solo en subproductos: lo que heredan del producto */
  delProducto: vinculosBaseSchema.nullish(),
})

export type Vinculos = z.infer<typeof vinculosBaseSchema>
export type VinculosVista = z.infer<typeof vinculosSchema>
export type DestinoVinculos = { tipo: 'producto'; id: number } | { tipo: 'subproducto'; id: number }

/** Lo que el asesor lee al cliente: lo vigente del subproducto con lo que hereda del producto */
export const fichaSubProductoSchema = z.object({
  fecha: z.string().optional(),
  condiciones: z.object({ montoAperturaMinimo: z.number(), saldoMinimo: z.number(), tasaInteresAnual: z.number(), costoMantenimiento: z.number(), periodicidadInteres: z.string().nullish(), periodicidadCosto: z.string().nullish(), mesesInactividad: z.number().nullish(), vigenciaDesde: z.string(), vigenciaHasta: z.string().nullish() }).nullish(),
  producto: productoAdminSchema,
  subproducto: subProductoAdminSchema,
  /** Edad que rige: la mínima más alta entre subproducto, red (tarjetas) y política EDAD_MINIMA (créditos) */
  elegibilidad: z.object({
    edadMinima: z.number().nullish(),
    edadMaxima: z.number().nullish(),
    tipoClientePermitido: tipoClientePermitidoSchema.optional(),
    requiereTutor: z.boolean().optional(),
    idSubProductoRequerido: z.number().nullish(),
    maximoPorCliente: z.number().nullish(),
    edadMinimaSubproducto: z.number().nullish(),
    edadMinimaRed: z.number().nullish(),
    edadMinimaPolitica: z.number().nullish(),
  }),
  cupos: z.array(cupoCanalSchema),
  restricciones: restriccionesSchema.nullish(),
  tasas: z.array(
    z.object({
      idTasaInteres: z.number(),
      tipoTasa: z.string(),
      tasaNominalAnual: z.number(),
      montoMinimo: z.number().nullish(),
      montoMaximo: z.number().nullish(),
      plazoMaximoMeses: z.number().nullish(),
      vigente: z.boolean(),
      delProducto: z.boolean(),
    }),
  ),
  comisiones: z.array(
    z.object({
      idComision: z.number(),
      codigoComision: z.string(),
      descripcion: z.string(),
      tipoCalculo: z.string(),
      valor: z.number(),
      nombreCanal: z.string(),
      delProducto: z.boolean(),
    }),
  ),
  seguros: z.array(
    z.object({
      idSeguro: z.number(),
      nombre: z.string(),
      tipoCalculo: z.string(),
      valor: z.number(),
      esObligatorio: z.boolean(),
      delProducto: z.boolean(),
    }),
  ),
  sistemasAmortizacion: z.array(z.string()),
})

export type FichaSubProducto = z.infer<typeof fichaSubProductoSchema>

/** E3-06 · Lista de activación: cumple null = no verificable todavía (plantillas, hasta E4-01) */
export const listaActivacionSchema = z.object({
  completa: z.boolean(),
  puntos: z.object({ codigo: z.string(), descripcion: z.string(), cumple: z.boolean().nullable(), detalle: z.string().nullable() }).array(),
})
export type ListaActivacion = z.infer<typeof listaActivacionSchema>
