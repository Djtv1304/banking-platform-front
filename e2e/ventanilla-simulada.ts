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
export async function buscarCuenta(page: Page, operacion: 'depósito' | 'retiro') {
  await page.goto('/caja')
  await page.getByRole('link', { name: `Registrar ${operacion}` }).click()
  await page.getByLabel('Número de cuenta').fill(cuentaQa.numeroCuenta)
  await page.getByRole('button', { name: 'Buscar cuenta' }).click()
  await expect(page.getByText(cuentaQa.nombreTitular).first()).toBeVisible()
}
