import { z } from 'zod'

/*
 * Contrato de la API de catálogos (F-09, CAT-01 a CAT-10) en camelCase.
 *
 * Son de solo lectura y exigen sesión (401 sin cookie). El backend ya filtra los registros
 * activos donde la tabla tiene `Estado`, y ya los devuelve ordenados: la SPA no vuelve a filtrar.
 * Las respuestas se validan en tiempo de ejecución porque un 200 no garantiza JSON (si `/api` no
 * llega al backend, el hosting puede responder `index.html` con 200).
 */

const BASE = '/api/v1/catalogos'

export const CATALOGOS_ENDPOINTS = {
  cantones: `${BASE}/cantones`,
  parroquias: (canton: string) => `${BASE}/cantones/${encodeURIComponent(canton)}/parroquias`,
  paises: `${BASE}/paises`,
  ciudades: (codigoPais: string) => `${BASE}/paises/${encodeURIComponent(codigoPais)}/ciudades`,
  actividadesEconomicas: `${BASE}/actividades-economicas`,
  tiposAntecedente: `${BASE}/tipos-antecedente`,
  motivosEstadoTarjeta: `${BASE}/motivos-estado-tarjeta/vigentes`,
  denominaciones: `${BASE}/denominaciones`,
  agencias: `${BASE}/agencias`,
  redes: `${BASE}/redes`,
  productos: `${BASE}/productos`,
  canales: `${BASE}/canales`,
  tiposCredito: `${BASE}/tipos-credito`,
  tiposMovimientoCaja: `${BASE}/tipos-movimiento-caja`,
  sistemasAmortizacion: `${BASE}/sistemas-amortizacion`,
  tasasInteres: `${BASE}/tasas-interes`,
  comisiones: `${BASE}/comisiones`,
  seguros: `${BASE}/seguros`,
  administracion: `${BASE}/administracion`,
  registros: (clave: string) => `${BASE}/administracion/${encodeURIComponent(clave)}`,
  confirmacion: (clave: string) => `${BASE}/administracion/${encodeURIComponent(clave)}/confirmacion`,
  registro: (clave: string, id: string) =>
    `${BASE}/administracion/${encodeURIComponent(clave)}/${encodeURIComponent(id)}`,
} as const

export const jurisdiccionSchema = z.object({
  codigo: z.string().regex(/^(?:[0-9]{4}|[0-9]{6})$/),
  nombre: z.string().min(1),
  edicion: z.number().int(),
  vigenciaDesde: z.iso.date(),
  vigenciaHasta: z.iso.date().nullable(),
})

/** Quién ve Catálogos; crear, editar y eliminar dependen del permiso catalogos:editar */
export const CATALOGOS_ROLES = {
  consultar: ['ADMIN', 'SUPERVISOR', 'ASESOR'],
} as const

/** CAT-01 · Ordenados por nombre. `codigoPais` es ISO 3166-1 alfa-3 (`ECU`) */
export const paisSchema = z.object({
  codigoPais: z.string(),
  codigoNumerico: z.string(),
  nombrePais: z.string(),
})

/** CAT-02 · Ordenadas por provincia y nombre. País inexistente → 404 PAIS_NO_ENCONTRADO */
export const ciudadSchema = z.object({
  idCiudad: z.number(),
  codigoPais: z.string(),
  nombre: z.string(),
  provincia: z.string(),
})

/** CAT-03 · Solo activas, ordenadas por área y descripción (la SPA agrupa por área) */
/** CAT-03 · División CIIU 4.0 (nivel 2) con su sección; las actividades anteriores no traen código */
export const actividadEconomicaSchema = z.object({
  idActividadEconomica: z.number(),
  descripcion: z.string(),
  areaActividad: z.string(),
  codigoCiiu: z.string().nullish(),
  codigoSeccion: z.string().nullish(),
  seccion: z.string().nullish(),
  versionCiiu: z.string().nullish(),
})

/** CAT-04 · `puedeImpedirVinculacion` solo informa; la regla que bloquea vive en C-08 */
export const tipoAntecedenteSchema = z.object({
  idTipoAntecedente: z.number(),
  nombre: z.string(),
  categoria: z.enum(['Critico', 'Alto', 'EnRevision']),
  /** Grupo de delitos del COIP; los antecedentes anteriores no lo tienen */
  grupoCoip: z.string().nullish(),
  puedeImpedirVinculacion: z.boolean(),
})

/** CAT-05 · Orden de conteo: billetes primero, luego por valor descendente */
export const denominacionSchema = z.object({
  idDenominacion: z.number(),
  tipoPieza: z.enum(['Billete', 'Moneda']),
  valor: z.number(),
  descripcion: z.string(),
})

/**
 * CAT-06 · Agencias activas desde E0-10. El esquema admite estados anteriores por compatibilidad.
 * Orden: Matriz primero, luego por código.
 */
export const agenciaSchema = z.object({
  idAgencia: z.string(),
  codigo: z.string(),
  nombre: z.string(),
  tipoAgencia: z.enum(['Matriz', 'Sucursal', 'Agencia', 'Ventanilla', 'Movil', 'CNB']),
  provincia: z.string(),
  ciudad: z.string(),
  estado: z.enum(['A', 'I', 'C']),
})

export const tipoProductoSchema = z.enum(['Cuenta', 'Tarjeta', 'Credito', 'Inversion'])

export const tipoTarjetaSchema = z.enum(['Debito', 'Credito'])

/** CAT-07 · Solo activos. Los campos que no aplican al tipo de producto llegan en `null` */
/** Variante que el asesor puede ofrecer del producto (p. ej. Débito o Crédito Mastercard) */
export const subProductoSchema = z.object({
  idSubProducto: z.number(),
  codigoSubProducto: z.string(),
  nombreSubProducto: z.string(),
  /** Solo en subproductos de tarjeta */
  tipoTarjeta: tipoTarjetaSchema.nullable(),
})

export const productoSchema = z.object({
  idProducto: z.number(),
  codigoProducto: z.string(),
  nombreProducto: z.string(),
  /** Qué es el producto, para el asesor; `null` si no se cargó */
  descripcion: z.string().nullish(),
  tipoProducto: tipoProductoSchema,
  /** Solo Cuenta */
  montoAperturaMinimo: z.number().nullable(),
  /** Solo Credito */
  idTipoCredito: z.number().nullable(),
  /** Solo Tarjeta */
  idRed: z.number().nullable(),
  /** Solo Cuenta */
  tipoCuenta: z.string().nullable(),
  codigoTipoProducto: z.string().nullish(),
  permiteOperacionesPresenciales: z.boolean(),
  /** Subproductos activos; TAR-01 pide `idSubProducto` (define el BIN de la tarjeta) */
  subproductos: z.array(subProductoSchema),
})

/** Redes de tarjeta activas (Visa, Mastercard…): las que puede usar un producto Tarjeta */
export const redSchema = z.object({
  idRed: z.number(),
  codigoRed: z.string(),
  nombre: z.string(),
})

/** CAT-08 · Solo activos. Los `requiere*` los valida el backend; la SPA solo los muestra */
export const canalSchema = z.object({
  idCanal: z.number(),
  codigoCanal: z.string(),
  nombreCanal: z.string(),
  requiereTarjeta: z.boolean(),
  requierePin: z.boolean(),
  requiereTerminal: z.boolean(),
  requiereJornadaCaja: z.boolean(),
  /** null en SIS, el canal de los procesos internos (E7-01): el backend lo publica así desde ce0df672 */
  modo: z.enum(['Digital', 'Presencial', 'Ambos']).nullable(),
})

/** CAT-09 · Solo activos. Tasa, plazo y montos no van aquí: se piden con CRE-01 */
export const tipoCreditoSchema = z.object({
  idTipoCredito: z.number(),
  codigoTipoCredito: z.string(),
  nombre: z.string(),
  descripcion: z.string().nullable(),
})

/** CAT-10 · `naturaleza`: `I` entra efectivo, `E` sale. La SPA muestra `descripcion` */
export const tipoMovimientoCajaSchema = z.object({
  idTipoMovimientoCaja: z.number(),
  codigo: z.string(),
  descripcion: z.string(),
  naturaleza: z.enum(['I', 'E']),
})

/** Sistemas de amortización (Francés, Alemán): el cálculo es del backend; aquí solo se listan */
export const sistemaAmortizacionSchema = z.object({
  codigo: z.string(),
  nombre: z.string(),
  descripcion: z.string(),
})

/**
 * Tasa de un tipo de crédito para un rango de monto y un plazo máximo. Incluye vigentes, futuras y
 * vencidas; `vigente` dice si aplica hoy. Las tasas son fracciones anuales (0.16 = 16 %).
 */
export const tipoTasaSchema = z.enum([
  'CREDITO',
  'AHORRO',
  'INVERSION',
  'TARJETA_COMPRA',
  'TARJETA_AVANCE',
  'TARJETA_DIFERIDO',
  'TARJETA_EXTERIOR',
  'TARJETA_MORA',
])

export type TipoTasa = z.infer<typeof tipoTasaSchema>

export const ETIQUETA_TIPO_TASA: Record<TipoTasa, string> = {
  CREDITO: 'Crédito',
  AHORRO: 'Ahorro',
  INVERSION: 'Inversión (plazo fijo)',
  TARJETA_COMPRA: 'Tarjeta · compras',
  TARJETA_AVANCE: 'Tarjeta · avances de efectivo',
  TARJETA_DIFERIDO: 'Tarjeta · diferidos',
  TARJETA_EXTERIOR: 'Tarjeta · compras en el exterior',
  TARJETA_MORA: 'Tarjeta · mora',
}

/** CREDITO lleva tipo de crédito y plazo máximo; ahorro y tarjeta no */
export const tasaInteresSchema = z.object({
  idTasaInteres: z.number(),
  tipoTasa: tipoTasaSchema,
  idTipoCredito: z.number().nullish(),
  nombreTipoCredito: z.string().nullish(),
  tasaNominalAnual: z.number(),
  recargoMoraSobreTasa: z.number(),
  plazoMaximoMeses: z.number().nullish(),
  montoMinimo: z.number().nullish(),
  montoMaximo: z.number().nullish(),
  vigenciaDesde: z.string(),
  vigenciaHasta: z.string().nullish(),
  vigente: z.boolean(),
})

/** POST (solo ADMIN). No se edita: una tasa nueva con su vigencia reemplaza a la anterior */
export interface TasaInteresCreate {
  tipoTasa: TipoTasa
  idTipoCredito?: number
  tasaNominalAnual: number
  recargoMoraSobreTasa: number
  plazoMaximoMeses?: number
  montoMinimo?: number
  montoMaximo?: number
  vigenciaDesde: string
  vigenciaHasta?: string
}

export type Pais = z.infer<typeof paisSchema>
export type Ciudad = z.infer<typeof ciudadSchema>
export type ActividadEconomica = z.infer<typeof actividadEconomicaSchema>
export type TipoAntecedente = z.infer<typeof tipoAntecedenteSchema>
export type Denominacion = z.infer<typeof denominacionSchema>
export type Agencia = z.infer<typeof agenciaSchema>
export type TipoProducto = z.infer<typeof tipoProductoSchema>
export type TipoTarjeta = z.infer<typeof tipoTarjetaSchema>
export type Producto = z.infer<typeof productoSchema>
export type Red = z.infer<typeof redSchema>
export type SubProducto = z.infer<typeof subProductoSchema>
export type Canal = z.infer<typeof canalSchema>
export type TipoCredito = z.infer<typeof tipoCreditoSchema>
export type TipoMovimientoCaja = z.infer<typeof tipoMovimientoCajaSchema>
export type SistemaAmortizacion = z.infer<typeof sistemaAmortizacionSchema>
export type TasaInteres = z.infer<typeof tasaInteresSchema>

/*
 * Administración de catálogos (ADMIN edita y activa o desactiva; ADMIN y ASESOR consultan).
 * El backend describe cada catálogo y sus campos: la pantalla dibuja la tabla y el formulario con eso.
 */
export const campoCatalogoSchema = z.object({
  nombre: z.string(),
  etiqueta: z.string(),
  /** Mismos tipos que TipoCampo en catalogos/administracion.py; un tipo desconocido rechaza toda la lista */
  tipo: z.enum(['texto', 'entero', 'dinero', 'porcentaje', 'numero', 'booleano', 'fecha', 'opcion']),
  editable: z.boolean(),
  nulo: z.boolean(),
  maximo: z.number().nullish(),
  minimo: z.number().nullish(),
  /** Solo en tipo `opcion` */
  opciones: z.array(z.string()).default([]),
})

export const catalogoAdministrableSchema = z.object({
  clave: z.string(),
  nombre: z.string(),
  descripcion: z.string(),
  permiteCrear: z.boolean(),
  campos: z.array(campoCatalogoSchema),
  /** Alta genérica; vacío = sin alta desde esta pantalla */
  camposAlta: z.array(campoCatalogoSchema).default([]),
  /** Eliminar solo procede si nadie usa el registro (409 ITEM_EN_USO) */
  permiteEliminar: z.boolean().default(false),
  /** Crear o eliminar pide el código de confirmación de 4 caracteres */
  requiereConfirmacion: z.boolean().default(false),
  /** Alta, edición y baja quedan pendientes hasta que otra persona las apruebe (202) */
  requiereAprobacion: z.boolean().default(false),
  /** productos: se administra en la pestaña de cada producto, no en Catálogos */
  // general: Catálogos · productos: pestaña de cada producto · cajas: Tesorería
  ambito: z.enum(['general', 'productos', 'cajas']).default('general'),
  /** Común a todas las cooperativas: solo lo escribe el administrador de plataforma */
  soloPlataforma: z.boolean().default(false),
  estadoEditable: z.boolean().optional(),
})

/** Una fila: `id` y `estado` (A/I) siempre; el resto según los campos del catálogo */
export const registroCatalogoSchema = z
  .object({ id: z.string(), estado: z.enum(['A', 'I']) })
  .catchall(z.union([z.string(), z.number(), z.boolean(), z.null()]))

export type CampoCatalogo = z.infer<typeof campoCatalogoSchema>
export type CatalogoAdministrable = z.infer<typeof catalogoAdministrableSchema>
export type RegistroCatalogo = z.infer<typeof registroCatalogoSchema>
export type ValorCampo = string | number | boolean | null

/** Comisiones y recargos activos (Transacciones.Comisiones). Porcentaje: `valor` en % */
export const comisionSchema = z.object({
  idComision: z.number(),
  codigoComision: z.string(),
  tipoComision: z.string(),
  tipoCalculo: z.enum(['Fijo', 'Porcentaje']),
  valor: z.number(),
  nombreCanal: z.string(),
  descripcion: z.string(),
  /** En crédito solo se vinculan recargos */
  naturaleza: z.enum(['COMISION', 'RECARGO']).default('COMISION'),
  /** Producto (grupo) al que pertenece; null = catálogo anterior, sirve a todos */
  idGrupoProducto: z.number().nullish(),
  /** #770 · Código de Transacciones.CategoriaServicio (BASICO, CARGO_MAXIMO…); null en comisiones anteriores */
  categoria: z.string().nullish(),
  /** #770 · Código del grupo de producto; null = sirve a todos */
  grupo: z.string().nullish(),
})

export const seguroSchema = z.object({
  idSeguro: z.number(),
  codigoSeguro: z.string(),
  nombre: z.string(),
  aseguradora: z.string().nullish(),
  tipoCalculo: z.enum(['Fijo', 'Porcentaje']),
  valor: z.number(),
  idGrupoProducto: z.number().nullish(),
})

export type Comision = z.infer<typeof comisionSchema>
export type Seguro = z.infer<typeof seguroSchema>

/** Código para cambios que pueden alterar la lógica de negocio (vence en 5 minutos) */
export const confirmacionSchema = z.object({
  codigo: z.string(),
  token: z.string(),
  venceEnSegundos: z.number(),
  advertencia: z.string(),
})

export type ConfirmacionEmitida = z.infer<typeof confirmacionSchema>
/** Lo que se reenvía en X-Confirmacion-Token y X-Confirmacion-Codigo */
export interface Confirmacion {
  token: string
  codigo: string
}
