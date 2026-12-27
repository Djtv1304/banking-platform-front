import type { Language } from '@/shared/i18n/language-store'
import { etiquetaCodigoContable, etiquetaContable } from '@/features/contabilidad/lib/etiquetas'
import type { CuentaContable } from '@/features/contabilidad/api/contabilidad.contract'

/* Cómo se muestra una cuenta contable y qué se puede hacer con ella (sin UI) */

const SALDO = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })

/** La cooperativa opera solo en USD: «$1.234,50» */
export const formatearSaldo = (valor: number) => SALDO.format(valor)

export const estaActiva = (cuenta: Pick<CuentaContable, 'estado'>) => cuenta.estado.trim().toLowerCase() === 'activo'

/** «DEUDORA» → «Deudora» */
export function etiquetaNaturaleza(naturaleza: string, language: Language = 'es') {
  const codigo = naturaleza.trim().toUpperCase()
  if (!codigo) return '—'
  return codigo === 'DEUDORA' || codigo === 'ACREEDORA' ? etiquetaCodigoContable(codigo, language) : naturaleza
}

/** «ACTIVO» → «Activo»; sin tipo, «—» */
export const etiquetaTipo = (tipo: string | null | undefined) => (tipo?.trim() ? etiquetaContable(tipo) : '—')

/**
 * Niveles que fija el catálogo del regulador: elemento (1 dígito), grupo (2), cuenta (4) y
 * subcuenta (6). La cooperativa no los renombra, desactiva ni elimina; sí les cuelga subcuentas.
 */
const LARGOS_REGULADOR = [1, 2, 4, 6]

export const esNivelRegulador = (codigoCuenta: string) => LARGOS_REGULADOR.includes(codigoCuenta.length)

/** Longitudes de la subcuenta regulatoria y del primer auxiliar institucional */
export const LARGO_CODIGO_PADRE = 6
export const LARGO_CODIGO_SUBCUENTA = 8
/** Cuenta de 4 dígitos sin subcuentas en el CUC (2105, 3103…): admite una de 6 (E3-05) */
export const LARGO_CODIGO_ULTIMO_NIVEL = 4

export const admiteSubcuentas = (codigoPadre: string, ultimoNivel = false) =>
  codigoPadre.length === LARGO_CODIGO_PADRE ||
  codigoPadre.length === LARGO_CODIGO_SUBCUENTA ||
  (ultimoNivel && codigoPadre.length === LARGO_CODIGO_ULTIMO_NIVEL)

export const esCodigoImputableOrdinario = (codigo: string) => /^(?:\d{4}|\d{6}|\d{8}|\d{10})$/.test(codigo)

const idsCuentasConHijas = (plan: readonly CuentaContable[]) =>
  new Set(plan.map((cuenta) => cuenta.idCuentaSuperior))

export function filtrarCuentasImputablesOrdinarias(plan: readonly CuentaContable[]) {
  const conHijas = idsCuentasConHijas(plan)
  return plan.filter((cuenta) =>
    estaActiva(cuenta) && cuenta.esImputable && esCodigoImputableOrdinario(cuenta.codigoCuenta) &&
    !conHijas.has(cuenta.idCuentaContable),
  )
}

const MOTIVO_REGULADOR = 'Es un nivel del catálogo del regulador (códigos de 1, 2, 4 y 6 dígitos): no se modifica.'

/** Motivo por el que una acción no está disponible; null = disponible */
export interface BloqueosCuenta {
  nuevaSubcuenta: string | null
  renombrar: string | null
  cambiarEstado: string | null
  eliminar: string | null
}

/**
 * Lo que la SPA ya sabe con los datos del plan. Lo que solo sabe el backend (p. ej. que la cuenta
 * tiene movimientos) se explica en el diálogo y llega como error si ocurre.
 */
export function bloqueosCuenta(cuenta: CuentaContable, tieneSubcuentas: boolean): BloqueosCuenta {
  const activa = estaActiva(cuenta)
  const regulador = esNivelRegulador(cuenta.codigoCuenta)
  const conSaldo = cuenta.saldo !== 0

  const nuevaSubcuenta = !activa
    ? 'La cuenta está inactiva: actívala para crearle subcuentas.'
    : cuenta.codigoCuenta.length < LARGO_CODIGO_PADRE && !admiteSubcuentas(cuenta.codigoCuenta, !tieneSubcuentas)
      ? 'Debajo de este nivel solo van cuentas del catálogo del regulador: crea la subcuenta bajo una cuenta de 6 dígitos.'
      : !admiteSubcuentas(cuenta.codigoCuenta, !tieneSubcuentas)
        ? 'Este nivel ya es el auxiliar de mayor longitud habilitado.'
        : cuenta.esImputable && conSaldo
        ? 'Recibe movimientos y tiene saldo: una cuenta con saldo no se divide en subcuentas.'
        : null

  const cambiarEstado = regulador
    ? MOTIVO_REGULADOR
    : activa && conSaldo
      ? 'Tiene saldo distinto de cero: no se puede desactivar hasta que quede en cero.'
      : null

  const eliminar = regulador
    ? MOTIVO_REGULADOR
    : tieneSubcuentas
      ? 'Tiene subcuentas: elimínalas o muévelas primero.'
      : conSaldo
        ? 'Tiene saldo distinto de cero: no se puede eliminar.'
        : null

  return { nuevaSubcuenta, renombrar: regulador ? MOTIVO_REGULADOR : null, cambiarEstado, eliminar }
}
