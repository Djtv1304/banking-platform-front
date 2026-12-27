import { expect, test } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC', actionTimeout: 10_000, serviceWorkers: 'block' })

const agencia = { idAgencia: '001', codigo: 'Quito Centro', nombre: 'Quito Centro', estado: 'A', principal: true }
const detalleBase = {
  numeroComprobante: 'VEN-001-0000093', registroUnico: 'ABC123', tipoOperacion: 'Normal', idCuenta: 501, idCuentaDestino: 602,
  idTarjeta: null, idCanal: 2, idTerminal: null, idAgencia: '001', idJornadaCaja: 40, idTransaccionRelacionada: null,
  codigoRespuesta: '00', estado: 'Completada', idFechaContable: 340, fechaHoraSistema: '2026-12-15T09:00:00-05:00', creadoPor: 4,
  movimientosCuenta: [], movimientosCaja: [], comisiones: [], asientos: [], persona: null, aprobacion: null, reverso: null, impresiones: null,
}
const pagoCredito = { ...detalleBase, idTransaccion: 94, numeroComprobante: 'SIS-000094', tipoTransaccion: 'Pago_Credito', idCuentaDestino: null, monto: 60 }
const detalle = {
  ...pagoCredito,
  registroUnico: 'Cancelar',
  persona: { rol: 'Titular', nombre: 'Estado', tipoDocumento: 'CED', documentoEnmascarado: '****1234', documentoVerificado: true, declaraOrigenFondos: false },
  comisiones: [{ idComision: 3, montoAplicado: 0, impuesto: null, exonerada: true, motivoExoneracion: 'Fecha', idTransaccionCobro: null }],
}

test('Transacciones · filtros, detalle y motivo sin recarga ni reverso real', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo con servicios simulados')
  const escrituras: string[] = []
  const documentos: string[] = []
  const roles = ['SUPERVISOR'], permisos = ['trx-reversar']
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== 'http://127.0.0.1:5176' || url.origin !== baseURL) return route.abort()
    if (request.resourceType() === 'document') documentos.push(url.pathname)
    if (url.pathname === '/api/v1/auth/refresh' && request.method() === 'POST') return route.fulfill({ status: 204 })
    if (request.method() !== 'GET') {
      escrituras.push(request.method() + ' ' + url.pathname)
      return route.abort()
    }
    if (!url.pathname.startsWith('/api/')) {
      const local = url.pathname === '/transacciones' || /^\/(src\/|@|node_modules\/|assets\/|fonts\/|favicon)/.test(url.pathname)
      return local ? route.continue() : route.abort()
    }
    const recurso = url.pathname.replace('/api/v1', '')
    switch (recurso) {
      case '/institucion':
        return route.fulfill({ json: { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' } })
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'qa', nombre: 'Operador QA', email: 'qa@example.invalid', roles, permisos, idOrganizacion: null, idAgencia: '001' } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false, agenciaEsMatriz: true } })
      case '/catalogos/agencias':
        return route.fulfill({ json: [{ ...agencia, tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito' }] })
      case '/catalogos/canales':
        return route.fulfill({ json: [{ idCanal: 2, codigoCanal: 'VENT', nombreCanal: 'Ventanilla', estado: 'A' }] })
      case '/transacciones':
        return route.fulfill({ json: { items: [pagoCredito], page: 1, pageSize: 20, total: 1 } })
      case '/transacciones/94':
        return route.fulfill({ json: detalle })
      default:
        return route.fulfill({ status: 404, json: {} })
    }
  })
  await page.goto('/transacciones', { timeout: 150_000 })
  const tipo = page.locator('#trx-tipo')
  await tipo.selectOption('Pago_Credito')
  const recibo = page.getByRole('button', { name: 'SIS-000094' })
  await expect(recibo).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(tipo.locator('option:checked')).toHaveText('Loan payment')
  await expect(tipo).toHaveValue('Pago_Credito')
  await switchLanguage(page, 'es')
  await expect(tipo.locator('option:checked')).toHaveText('Pago de crédito')
  await recibo.click()
  const detalleAbierto = page.getByRole('dialog')
  await detalleAbierto.getByRole('button', { name: 'Reversar', exact: true }).click()
  await detalleAbierto.getByRole('button', { name: 'Confirmar reverso' }).click()
  await expect(detalleAbierto.getByText('Escribe el motivo del reverso.')).toBeVisible()
  await switchLanguage(page, 'en')
  const motivo = detalleAbierto.locator('#motivo-reverso-94')
  await expect(motivo).toHaveAccessibleName('Reason for reversal')
  await expect(motivo).toHaveAccessibleDescription('Enter the reversal reason.')
  const borrador = '  Estado / Motivo ñ 007  '
  await motivo.fill(borrador)
  for (const idioma of ['es', 'en', 'es'] as const) {
    await switchLanguage(page, idioma)
    await expect(detalleAbierto).toHaveAccessibleName(idioma === 'en' ? 'Transaction 94' : 'Transacción 94')
    await expect(motivo).toHaveValue(borrador)
    await expect(detalleAbierto.locator('dd').filter({ hasText: /^Cancelar$/ })).toBeVisible()
    await expect(detalleAbierto.locator('dd').filter({ hasText: /^Estado$/ })).toBeVisible()
    await expect(detalleAbierto.getByText(/: Fecha$/)).toBeVisible()
    await expect(tipo).toHaveValue('Pago_Credito')
  }
  expect(documentos).toEqual(['/transacciones'])
  expect(escrituras).toEqual([])
})
