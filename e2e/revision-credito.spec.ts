import { expect, test } from '@playwright/test'

test('permite votar con permiso y mantiene revision tras el primer voto', async ({ page }) => {
  const agencia = { idAgencia: '002', codigo: 'QA', nombre: 'Agencia QA', estado: 'A', principal: true }
  const base = '/api/v1/creditos/solicitudes'
  let votos = 0
  await page.route('**/api/v1/**', async route => {
    const ruta = new URL(route.request().url()).pathname
    if (ruta === '/api/v1/auth/me') return route.fulfill({ json: {
      idUsuario: 'user_aprobador_qa', nombre: 'Aprobador QA', email: 'aprobador@example.invalid',
      roles: ['APROBADOR_CREDITO'], permisos: ['cre-solicitar:aprobar'], idAgencia: '002', idOrganizacion: null,
    } })
    if (ruta === '/api/v1/auth/refresh') return route.fulfill({ status: 204 })
    if (ruta === '/api/v1/auth/agencias') return route.fulfill({ json: {
      idAgencia: '002', idAgenciaPrincipal: '002', agenciasAsignadas: [agencia],
      agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false,
    } })
    if (ruta === '/api/v1/catalogos/agencias') return route.fulfill({ json: [agencia] })
    if (ruta === base) return route.fulfill({ json: [{
      idSolicitud: 7, numeroSolicitud: 'QA-0007', monto: '1000.00', plazoMeses: 12,
    }] })
    if (ruta === base + '/7/expediente-aprobacion') return route.fulfill({ json: {
      monto: '1000.00', plazoMeses: 12, cuotaReferencial: '100.00', capacidadEvaluada: null,
      nivelRequerido: 3, ingresoMensual: null, gastoMensual: null, cuotaDeudaExterna: null,
      fechaDeclaracion: null, score: null, diasMora: null, deudaSistema: null, fechaReporte: null,
      garantes: [], historial: [],
    } })
    if (ruta === base + '/7/resolucion' && route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toEqual({
        decision: 'APROBAR', observacion: 'Revision QA', monto: '900.00',
      })
      votos += 1
      return route.fulfill({ json: {
        estado: 'REVISION_MANUAL', votos, requeridos: 2, confirmacionPendiente: true, inicioVigencia: null,
      } })
    }
    return route.fulfill({ status: 404 })
  })
  await page.goto('/')
  await page.getByRole('button', { name: /QA-0007/ }).click()
  await page.getByLabel('Observación').fill('Revision QA')
  await page.getByLabel('Monto reducido, si corresponde').fill('900.00')
  await page.getByRole('button', { name: 'Registrar decisión' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Votos 1 de 2' })).toBeVisible()
  await expect(page.getByText('Pendiente de aceptación del cliente', { exact: false })).toBeVisible()
  expect(votos).toBe(1)
})
