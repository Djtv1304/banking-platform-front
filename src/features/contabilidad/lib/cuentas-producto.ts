import type { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { etiquetaContable } from '@/features/contabilidad/lib/etiquetas'
import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'
import type { AsignacionCuenta, ClaseCuenta } from '@/features/contabilidad/api/cuentas-producto.contract'
import { filtrarCuentasImputablesOrdinarias } from '@/features/contabilidad/lib/cuenta-contable'

/* E3-05 · Etiquetas, pestañas y cuentas candidatas (sin UI, para probarlo aparte) */

const TIPOS: Record<string, string> = {
  CUENTA_AHORRO: 'Cuenta de ahorro',
  CUENTA_CORRIENTE: 'Cuenta corriente',
  CERTIFICADO_APORTACION: 'Certificados de aportación',
  CREDITO: 'Crédito',
  TARJETA: 'Tarjetas',
  DEPOSITO_PLAZO: 'Depósito a plazo',
}
/** Las clases de crédito son por segmento SEPS (Credito.TipoCredito.Segmento) */
const CREDITOS: Record<string, string> = {
  CONSUMO: 'Crédito de consumo',
  MICROCREDITO: 'Microcrédito',
  MICRO: 'Microcrédito',
  INMOBILIARIO: 'Crédito inmobiliario',
  VIVIENDA_IP: 'Vivienda de interés social y público',
  PRODUCTIVO: 'Crédito productivo',
  EDUCATIVO: 'Crédito educativo',
}
const SITUACIONES: Record<string, string> = { POR_VENCER: 'por vencer', NO_DEVENGA: 'que no devenga intereses', VENCIDA: 'vencida' }
const CONDICIONES: Record<string, string> = { ORIGINAL: '', REFINANCIADA: 'refinanciada', REESTRUCTURADA: 'reestructurada' }

export interface Pestana {
  clave: string
  etiqueta: string
  idTipoProducto: number
  codigoTipoProducto: string
  /** Segmento SEPS del crédito (null fuera de crédito) */
  segmento: string | null
}

/** Los 4 grupos de Productos y los tipos contables que agrupa cada uno */
export const GRUPOS_CONTABLES = [
  { clave: 'CTA', nombre: 'Cuentas', tipos: ['CUENTA_AHORRO', 'CUENTA_CORRIENTE', 'CERTIFICADO_APORTACION'] },
  { clave: 'TAR', nombre: 'Tarjetas', tipos: ['TARJETA'] },
  { clave: 'CRE', nombre: 'Créditos', tipos: ['CREDITO'] },
  { clave: 'INV', nombre: 'Inversiones', tipos: ['DEPOSITO_PLAZO'] },
] as const

export type GrupoContable = (typeof GRUPOS_CONTABLES)[number]

export interface ProductoContable {
  idProducto: number
  codigoProducto: string
  nombreProducto: string
  segmentoCredito?: string | null
}

/** Opción del selector: un producto con la vista (tipo y segmento) de sus cuentas, o los roles comunes de una vista */
export interface OpcionProducto {
  valor: string
  etiqueta: string
  pestana: Pestana
  producto: ProductoContable | null
}

/** Opciones del selector de un grupo: por cada vista, sus productos y sus roles comunes */
export function opcionesDelGrupo(
  grupo: GrupoContable,
  vistas: readonly Pestana[],
  productosPorTipo: ReadonlyMap<number, readonly ProductoContable[]>,
): { etiqueta: string; opciones: OpcionProducto[] }[] {
  return vistas
    .filter((v) => (grupo.tipos as readonly string[]).includes(v.codigoTipoProducto))
    .map((v) => {
      const productos = (productosPorTipo.get(v.idTipoProducto) ?? []).filter((p) => v.segmento === null || p.segmentoCredito === v.segmento)
      return {
        etiqueta: v.etiqueta,
        opciones: [
          ...productos.map((p) => ({ valor: `${v.clave}|${p.idProducto}`, etiqueta: `${p.codigoProducto} · ${p.nombreProducto}`, pestana: v, producto: p })),
          { valor: `${v.clave}|`, etiqueta: `Roles comunes de ${v.etiqueta.toLowerCase()}`, pestana: v, producto: null },
        ],
      }
    })
}

/** Una pestaña por tipo de producto; el crédito, una por segmento (el CUC los separa) */
export function etiquetaPestana(tipo: string, segmento: string | null, traducir: (etiqueta: string) => string = etiqueta => etiqueta, minuscula = false) {
  const etiqueta = segmento ? CREDITOS[segmento] : TIPOS[tipo]
  return etiqueta ? (minuscula ? traducir(etiqueta).toLowerCase() : traducir(etiqueta)) : etiquetaContable(segmento ?? tipo, undefined, traducir)
}

export function pestanas(clases: readonly ClaseCuenta[]): Pestana[] {
  const vistas = new Map<string, Pestana>()
  for (const k of clases) {
    const clave = `${k.idTipoProducto}-${k.codigoTipoCredito ?? ''}`
    if (vistas.has(clave)) continue
    vistas.set(clave, {
      clave,
      etiqueta: etiquetaPestana(k.codigoTipoProducto, k.codigoTipoCredito),
      idTipoProducto: k.idTipoProducto,
      codigoTipoProducto: k.codigoTipoProducto,
      segmento: k.codigoTipoCredito,
    })
  }
  return [...vistas.values()]
}

/** «Cartera refinanciada vencida · De 31 a 90 días» */
export function descripcionClase(k: ClaseCuenta, traducir: (etiqueta: string) => string = etiqueta => etiqueta) {
  const partes = [etiquetaContable(k.codigoRol, k.nombreRol, traducir)]
  const condicion = k.condicion ? CONDICIONES[k.condicion] : ''
  if (condicion) partes.push(traducir(condicion))
  if (k.situacion) partes.push(SITUACIONES[k.situacion] ? traducir(SITUACIONES[k.situacion]) : etiquetaContable(k.situacion, undefined, traducir))
  const texto = partes.join(' ')
  return k.tramo !== null && k.nombreCuentaBase ? `${texto} · ${k.nombreCuentaBase}` : texto
}

/** Grupo visual de la fila: la cartera se agrupa por condición y situación */
export function grupoClase(k: ClaseCuenta, traducir: (etiqueta: string) => string = etiqueta => etiqueta) {
  if (k.codigoRol === 'CARTERA') return descripcionClase({ ...k, tramo: null }, traducir)
  if (k.codigoRol.startsWith('CONTRA_') || ['CASTIGO', 'INTERES_SUSPENSO', 'DEPOSITO_NO_CUBIERTO'].includes(k.codigoRol)) {
    return traducir('Cuentas de orden y contingentes')
  }
  if (['APROBADO_NO_DESEMBOLSADO', 'CUPO_NO_UTILIZADO'].includes(k.codigoRol)) return traducir('Cuentas de orden y contingentes')
  return traducir('Cuentas principales')
}

export type Alcance = { nivel: 'TIPO' } | { nivel: 'PRODUCTO'; id: number } | { nivel: 'SUBPRODUCTO'; id: number }

export interface OpcionAlcance {
  clave: string
  etiqueta: string
  tipo?: Pestana
  alcance: Alcance
}

export interface ResumenAsignacion {
  clase: ClaseCuenta
  opcion: OpcionAlcance
  cuenta: Pick<CuentaContable, 'codigoCuenta' | 'nombreCuenta'> | null
  desde: string
}

export function etiquetaAlcance(opcion: OpcionAlcance, t: ReturnType<typeof useTranslate>, traducir: ReturnType<typeof useTranslateKnown>) {
  return opcion.tipo
    ? t('Común a {tipo}', { tipo: etiquetaPestana(opcion.tipo.codigoTipoProducto, opcion.tipo.segmento, traducir, true) })
    : t('Subproducto {producto}', { producto: opcion.etiqueta })
}

export interface Asignando {
  clase: ClaseCuenta
  opciones: OpcionAlcance[]
  inicial: string
}

/** La asignación vigente de una clase en un alcance (las programadas se muestran aparte) */
export function asignacionVigente(asignaciones: readonly AsignacionCuenta[], idClase: number, alcance: Alcance, hoy: string) {
  return asignaciones.find(
    (a) =>
      a.idClase === idClase &&
      a.vigenciaDesde <= hoy &&
      (alcance.nivel === 'TIPO'
        ? a.idProducto === null && a.idSubProducto === null
        : alcance.nivel === 'PRODUCTO'
          ? a.idProducto === alcance.id
          : a.idSubProducto === alcance.id),
  )
}

/** Excepciones: asignaciones de un producto o subproducto sobre un rol que se asigna por tipo */
export const excepciones = (asignaciones: readonly AsignacionCuenta[], clases: readonly ClaseCuenta[]) =>
  asignaciones.filter((a) => {
    const k = clases.find((c) => c.idClase === a.idClase)
    return k && (k.nivel === 'TIPO' ? a.idProducto !== null || a.idSubProducto !== null : a.idSubProducto !== null)
  })

/** Cuentas que el backend acepta para el rol: activas, imputables, sin hijas y bajo su cuenta base */
export function cuentasCandidatas(plan: readonly CuentaContable[], cuentaBase: string) {
  return filtrarCuentasImputablesOrdinarias(plan)
    .filter((c) => c.codigoCuenta.startsWith(cuentaBase))
    .sort((a, b) => a.codigoCuenta.localeCompare(b.codigoCuenta))
}

/** Mañana (Ecuador, UTC−5): la vigencia mínima sugerida de una asignación nueva */
export function manana(ahora = new Date()) {
  const ecuador = new Date(ahora.getTime() - 5 * 3600_000)
  ecuador.setUTCDate(ecuador.getUTCDate() + 1)
  return ecuador.toISOString().slice(0, 10)
}

export const hoyEcuador = (ahora = new Date()) => new Date(ahora.getTime() - 5 * 3600_000).toISOString().slice(0, 10)

const MENSAJES: Record<string, string> = {
  CUENTA_NO_CORRESPONDE: 'La cuenta debe ser activa, imputable, del último nivel y estar bajo la cuenta base del rol.',
  CUENTA_YA_ASIGNADA: 'Esa cuenta ya es el capital de otro producto: cada producto lleva su propia cuenta de capital.',
  ROL_NO_APLICA: 'El rol no corresponde a ese producto.',
  ROL_POR_PRODUCTO: 'Este rol se asigna a cada producto.',
  VIGENCIA_PASADA: 'La asignación no puede iniciar en el pasado.',
  // VIGENCIA_SOLAPADA no se traduce: el backend nombra la asignación que ya existe (fecha, cuenta y solicitud)
  SOLICITUD_YA_PENDIENTE: 'Ya hay una solicitud en curso para este tipo de producto: espera a que la aprueben o la rechacen.',
  CAMBIO_REPETIDO: 'Cada rol y alcance va una sola vez en la solicitud.',
  CUENTA_OBLIGATORIA: 'El rol del tipo necesita una cuenta; solo una excepción se puede quitar.',
}

export const mensajeCuentasProducto = (code: string, porDefecto: string, traducir: (etiqueta: string) => string = etiqueta => etiqueta) => Object.hasOwn(MENSAJES, code) ? traducir(MENSAJES[code]) : porDefecto
