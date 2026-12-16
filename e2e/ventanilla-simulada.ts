import { expect, type Page } from '@playwright/test'

export const cuentaQa = {
  idCuenta: 501, numeroCuenta: '1000000501', idCliente: 8, idProducto: 1,
  idAgencia: '001', tipoCuenta: 'Ahorro', nombreTitular: 'Titular QA',
}
const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
const jornada = {
  idJornadaCaja: 55, idUsuario: 4, idCajaFisica: 2, idAgencia: '001', estado: 'ABIERTA',
  fechaHoraApertura: '2026-12-14T08:00:00-05:00', fechaHoraCierre: null, dineroInicial: 0,
}
const tipoDocumento = {
  codigo: 'CED', nombre: 'Cédula', algoritmo: 'EC_CEDULA', patronCaracteres: 'DIGITOS',
  longitudMinima: 10, longitudMaxima: 10, aplicaNatural: true, aplicaJuridico: false,
  digitoVerificadorBloquea: true, requierePais: false, requiereVencimiento: false, permitePrincipal: true,
  accionAlVencer: 'Avisar', activo: true, version: '1',
}
export const comprobante = { idTransaccion: 90, numeroComprobante: 'VEN-001-0000001', monto: 20, estado: 'Completada' }

/** Respuestas que necesita cualquier operación de la ventanilla; `undefined` si la ruta es de la prueba */
export function respuestaVentanilla(recurso: string): unknown {
  switch (recurso) {
    case '/auth/me':
      return { idUsuario: 'cajero_qa', nombre: 'Cajero QA', email: 'cajero@example.invalid', roles: ['CAJERO'], permisos: [], idOrganizacion: null, idAgencia: '001' }
    case '/auth/agencias':
      return { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false }
    case '/caja/jornadas/actual':
      return jornada
    case '/catalogos/denominaciones':
      return [{ idDenominacion: 2, tipoPieza: 'Billete', valor: 10, descripcion: 'Diez dólares' }]
    case '/catalogos/tipos-documento':
      return [tipoDocumento]
  }
}

/** Busca la cuenta desde la ventanilla, como lo hace el cajero */
export async function buscarCuenta(page: Page, operacion: 'depósito' | 'retiro' | 'aporte', interagencia = false) {
  await page.goto('/caja')
  await page.getByRole('link', { name: `Registrar ${operacion}` }).click()
  await page.getByLabel('Número de cuenta').fill(cuentaQa.numeroCuenta)
  await page.getByRole('button', { name: 'Buscar cuenta' }).click()
  await expect(page.getByText(interagencia ? /Agencia 002/ : cuentaQa.nombreTitular).first()).toBeVisible()
}

/** E6-01 · Autorizados de la cuenta QA según su consulta; el backend puede haber revocado alguno después */
export const autorizadosQa = [
  { idCuentaAutorizado: 41, idClienteAutorizado: 31, nombreAutorizado: 'Autorizada QA', rol: 'Firmante', fechaInicio: '2026-01-01', fechaFin: null, vigente: true },
  { idCuentaAutorizado: 42, idClienteAutorizado: 32, nombreAutorizado: 'Revocado QA', rol: 'Firmante', fechaInicio: '2026-01-01', fechaFin: null, vigente: true },
]
/** Documento registrado de cada cliente de la cuenta QA */
export const documentosQa: Record<number, string> = { 8: 'TIT0000008', 31: 'AUT0000031', 32: 'AUT0000032' }

export interface ReglasDepositante {
  /**
   * CAJ_MONTO_ORIGEN_FONDOS simulado. Es independiente del umbral de segunda persona, que la prueba decide
   * con `requiereAutorizacion`: uno puede exigirse sin el otro.
   */
  umbralOrigenFondos: number
  /** Autorizados que el backend considera vigentes al validar */
  vigentes?: readonly number[]
  /** Clientes cuyo documento coincide pero Clientes no da por vigente (vencido, sin país, tipo inactivo) */
  documentosNoVigentes?: readonly number[]
}

type Depositante = { rol: 'Titular' | 'Autorizado'; idCliente: number; numeroDocumento?: string } | { rol: 'Tercero' }

/** Lo que valida persona_ventanilla.depositante al prevalidar y al registrar; null si no hay rechazo */
export function rechazoDepositante(datos: Record<string, unknown>, { umbralOrigenFondos, vigentes = [31], documentosNoVigentes = [] }: ReglasDepositante) {
  const persona = datos.depositante as Depositante | undefined
  const rechazo = (code: string) => ({ status: 422, json: { code, detail: `Rechazo simulado ${code}.` } })
  if (Number(datos.monto) >= umbralOrigenFondos) {
    if (!persona) return rechazo('DEPOSITANTE_REQUERIDO')
    if (!datos.declaracionOrigenFondos) return rechazo('DECLARACION_ORIGEN_FONDOS_REQUERIDA')
  }
  if (persona?.rol === 'Autorizado' && !vigentes.includes(persona.idCliente)) return rechazo('PERSONA_NO_AUTORIZADA')
  if (persona && persona.rol !== 'Tercero' && persona.numeroDocumento !== undefined && persona.numeroDocumento !== documentosQa[persona.idCliente]) {
    return rechazo('DOCUMENTO_NO_COINCIDE')
  }
  if (persona && persona.rol !== 'Tercero' && persona.numeroDocumento !== undefined && documentosNoVigentes.includes(persona.idCliente)) {
    return { status: 422, json: { code: 'DOCUMENTO_NO_VIGENTE', detail: 'El documento presentado no está vigente. Actualícelo en Clientes.' } }
  }
  return null
}
