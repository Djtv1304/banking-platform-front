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
