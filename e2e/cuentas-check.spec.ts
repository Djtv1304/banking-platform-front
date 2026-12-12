import { expect, test } from '@playwright/test'

test('busca cuentas y autorizados sin enviar números o cédulas en URLs', async ({ page }) => {
  const numeroCuenta = '1000000501'
  const cedula = '1724016660'
  const cuenta = {
    idCuenta: 501, idCliente: 8, idProducto: 1, idAgencia: '001',
    numeroCuenta, tipoCuenta: 'Ahorro', estado: 'PendienteDeposito',
  }
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
  const autorizado = { idCuentaAutorizado: 1, idClienteAutorizado: 32, nombreAutorizado: 'Persona QA', rol: 'Firmante', fechaInicio: '2026-11-30', fechaFin: null, vigente: true }
  let agregado = false
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const recurso = url.pathname.replace('/api/v1', '')
    expect(url.search).not.toContain(numeroCuenta)
    expect(url.search).not.toContain(cedula)
    switch (recurso) {
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'user_fixture_cuentas', nombre: 'Persona QA', email: 'persona@example.invalid', roles: ['ADMIN'], permisos: [], idOrganizacion: null, idAgencia: '001' } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, accesoTodasAgencias: true } })
      case '/catalogos/agencias':
        return route.fulfill({ json: [agencia] })
      case '/cuentas':
        return route.fulfill({ status: 400, json: { code: 'RUTA_NO_ESPERADA' } })
      case '/cuentas/busqueda':
        expect(request.method()).toBe('POST')
        return route.fulfill({ json: request.postDataJSON().numeroCuenta === numeroCuenta ? { items: [cuenta], total: 1 } : { items: [], total: 0 } })
      case '/cuentas/501':
        return route.fulfill({ json: cuenta })
      case '/cuentas/501/saldo':
        return route.fulfill({ json: { idCuenta: 501, saldo: 0, saldoRetenido: 0, saldoDisponible: 0, fechaConsulta: '2026-11-30T12:00:00Z' } })
      case '/clientes/busqueda':
        expect(request.method()).toBe('POST')
        expect(request.postDataJSON()).toEqual({ identificacion: cedula, pageSize: 1 })
        return route.fulfill({ json: { items: [{ idCliente: 32 }], total: 1 } })
      case '/cuentas/501/autorizados':
        if (request.method() === 'POST') {
          expect(request.postDataJSON()).toEqual({ idClienteAutorizado: 32, rol: 'Firmante' })
          agregado = true
          return route.fulfill({ json: autorizado })
        }
        return route.fulfill({ json: agregado ? [autorizado] : [] })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })

  await page.goto('/cuentas')
  await page.getByLabel('Número de cuenta').fill(numeroCuenta)
  await page.getByRole('link', { name: numeroCuenta }).click()
  await page.getByRole('tab', { name: 'Autorizados' }).click()
  await page.getByLabel('Cédula del autorizado').fill(cedula)
  await page.getByRole('button', { name: 'Buscar cliente' }).click()
  await page.getByRole('button', { name: 'Agregar autorizado' }).click()
  await expect(page.getByRole('region', { name: 'Autorizados de la cuenta' }).getByText('Persona QA', { exact: false })).toBeVisible()
})

test('muestra los impedimentos del cierre, tramita una lista apta y descarga el certificado', async ({ page }) => {
  const idCuenta = 501
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
  let apta = false
  let solicitud = false
  let cerrada = false
  await page.route('**/api/v1/**', async route => {
    const request = route.request()
    switch (new URL(request.url()).pathname.replace('/api/v1', '')) {
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'user_fixture_cierre', nombre: 'Persona QA', email: 'cierre@example.invalid', roles: ['ADMIN'], permisos: [], idOrganizacion: null, idAgencia: '001' } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, accesoTodasAgencias: true } })
      case '/catalogos/agencias':
        return route.fulfill({ json: [agencia] })
      case '/cuentas/501':
        return route.fulfill({ json: { idCuenta, idCliente: 8, idProducto: 1, idAgencia: '001', numeroCuenta: '1000000501', tipoCuenta: 'Ahorro', estado: cerrada ? 'CERRADA' : 'ACTIVA' } })
      case '/cuentas/501/saldo':
        return route.fulfill({ json: { idCuenta, saldo: 0, saldoRetenido: 0, saldoDisponible: 0, fechaConsulta: '2026-11-30T12:00:00Z' } })
      case '/cuentas/501/cierre':
        if (request.method() === 'POST') {
          expect(apta && !solicitud).toBe(true)
          expect(request.postDataJSON()).toEqual({ motivo: 'Petición del titular' })
          solicitud = true
          return route.fulfill({ status: 202, json: { idSolicitud: 12, estado: 'Pendiente', requiereAprobacion: true } })
        }
        return route.fulfill({ json: { idCuenta, puedeCerrar: apta && !solicitud, verificaciones: [
          { codigo: 'sinTarjetasVivas', resultado: apta ? 'Cumple' : 'Impide', detalle: apta ? 'Sin tarjetas activas.' : 'Hay tarjetas activas o pendientes.' },
          { codigo: 'sinInteresDevengadoImpago', resultado: apta ? 'Cumple' : 'NoVerificable', detalle: apta ? 'Sin interés pendiente.' : 'No se pudo verificar el interés pendiente.' },
          { codigo: 'sinSolicitudesPendientes', resultado: solicitud ? 'Impide' : 'Cumple', detalle: solicitud ? 'Hay una solicitud pendiente.' : 'Sin solicitudes pendientes.' },
        ] } })
      case '/cuentas/501/certificado-cierre':
        expect(cerrada).toBe(true)
        return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.5' })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })

  await page.goto('/cuentas/501')
  await page.getByRole('tab', { name: 'Cierre', exact: true }).click()
  await expect(page.getByText('Hay tarjetas activas o pendientes.')).toBeVisible()
  await expect(page.getByText('Por verificar', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Solicitar cierre' })).toHaveCount(0)
  apta = true
  await page.getByRole('button', { name: 'Actualizar requisitos' }).click()
  await page.getByLabel('Motivo de cierre').fill(' Petición del titular ')
  await page.getByRole('button', { name: 'Solicitar cierre' }).click()
  await expect(page.getByRole('link', { name: '#12' })).toHaveAttribute('href', '/aprobaciones/12')
  await expect(page.getByRole('button', { name: 'Solicitar cierre' })).toHaveCount(0)

  cerrada = true
  await page.reload()
  await page.getByRole('tab', { name: 'Cierre', exact: true }).click()
  const descarga = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descargar certificado de cierre' }).click()
  expect((await descarga).suggestedFilename()).toBe('certificado-cierre-501.pdf')
})
