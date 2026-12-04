import { expect, test } from '@playwright/test'

test('confirma el desembolso y muestra el comprobante devuelto por SIS', async ({ page }) => {
  let pagos = 0
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Agencia QA', estado: 'A', principal: true }
  await page.route('**/api/v1/**', async route => {
    const ruta = new URL(route.request().url()).pathname
    if (ruta === '/api/v1/auth/me') return route.fulfill({ json: {
      idUsuario: 'user_supervisor_qa', nombre: 'Supervisor QA', email: 'supervisor@example.invalid',
      roles: ['SUPERVISOR'], permisos: ['cre-desembolsar'], idAgencia: '001', idOrganizacion: null,
    } })
    if (ruta === '/api/v1/auth/refresh') return route.fulfill({ status: 204 })
    if (ruta === '/api/v1/auth/agencias') return route.fulfill({ json: {
      idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia],
      agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false,
    } })
    if (ruta === '/api/v1/catalogos/agencias') return route.fulfill({ json: [agencia] })
    if (ruta === '/api/v1/creditos/solicitudes/7/desembolso' && route.request().method() === 'POST') {
      pagos += 1
      return route.fulfill({ json: {
        idCredito: 1, idTransaccion: 2, comprobante: 'DES-QA-1',
        principal: '2500.00', solca: '12.50', neto: '2487.50',
      } })
    }
    if (ruta === '/api/v1/creditos/solicitudes/7/desembolso/reverso' && route.request().method() === 'POST') {
      return route.fulfill({ status: 202, json: { idSolicitudAprobacion: 10 } })
    }
    return route.fulfill({ status: 404 })
  })
  await page.goto('/')
  await page.getByLabel('Identificador de la solicitud').fill('7')
  await page.getByRole('button', { name: 'Desembolsar', exact: true }).click()
  expect(pagos).toBe(0)
  await page.getByLabel('Confirmo el desembolso', { exact: false }).check()
  await page.getByRole('button', { name: 'Desembolsar', exact: true }).click()
  const comprobante = page.getByRole('status').filter({ hasText: 'DES-QA-1' })
  await expect(comprobante).toContainText('USD 2487.50')
  await expect(comprobante).toContainText('USD 12.50')
  expect(pagos).toBe(1)
  await page.getByLabel('Confirmo que solicito el reverso', { exact: false }).check()
  await page.getByRole('button', { name: 'Solicitar reverso' }).click()
  await expect(page.getByText('Solicitud de aprobación 10')).toBeVisible()
})
