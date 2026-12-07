import { expect, test, type Page } from '@playwright/test'

const cuenta = {
  idCuenta: 501, numeroCuenta: '1000000501', idCliente: 8, idProducto: 1,
  idAgencia: '001', tipoCuenta: 'Ahorro', nombreTitular: 'Titular QA',
}
const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
const jornada = {
  idJornadaCaja: 55, idUsuario: 4, idCajaFisica: 2, idAgencia: '001', estado: 'ABIERTA',
  fechaHoraApertura: '2026-12-03T08:00:00-05:00', fechaHoraCierre: null, dineroInicial: 0,
}
const denominacion = { idDenominacion: 2, tipoPieza: 'Billete', valor: 10, descripcion: 'Diez dólares' }
const tipoDocumento = {
  codigo: 'CED', nombre: 'Cédula', algoritmo: 'EC_CEDULA', patronCaracteres: 'DIGITOS',
  longitudMinima: 10, longitudMaxima: 10, aplicaNatural: true, aplicaJuridico: false,
  digitoVerificadorBloquea: true, requierePais: false, requiereVencimiento: false, permitePrincipal: true,
  accionAlVencer: 'Avisar', activo: true, version: '1',
}
const comprobante = { idTransaccion: 90, numeroComprobante: 'VEN-001-0000001', monto: 20, estado: 'Completada' }

async function simularCaja(page: Page, requiereAutorizacion: boolean) {
  const envios: Record<string, unknown>[] = []
  const series: unknown[] = []
  let consultasAprobacion = 0
  const estado = requiereAutorizacion ? 'ACTIVA' : 'PendienteDeposito'

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const recurso = new URL(request.url()).pathname.replace('/api/v1', '')
    switch (recurso) {
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'cajero_qa', nombre: 'Cajero QA', email: 'cajero@example.invalid', roles: ['CAJERO'], permisos: [], idOrganizacion: null, idAgencia: '001' } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false } })
      case '/caja/jornadas/actual':
        return route.fulfill({ json: jornada })
      case '/catalogos/denominaciones':
        return route.fulfill({ json: [denominacion] })
      case '/catalogos/tipos-documento':
        return route.fulfill({ json: [tipoDocumento] })
      case '/cuentas/busqueda':
        expect(request.postDataJSON().numeroCuenta).toBe(cuenta.numeroCuenta)
        return route.fulfill({ json: { items: [{ ...cuenta, estado }], total: 1 } })
      case '/cuentas/501':
        return route.fulfill({ json: { ...cuenta, estado: envios.length ? 'ACTIVA' : estado } })
      case '/caja/jornadas/55/operaciones/prevalidacion': {
        const datos = request.postDataJSON()
        expect(datos.tipo).toBe('Deposito')
        expect(datos.registroUnico).toBeUndefined()
        if (datos.monto < 20) {
          return route.fulfill({ status: 422, json: { code: 'MONTO_BAJO_APERTURA', detail: 'El depósito no alcanza el mínimo de apertura.' } })
        }
        if (requiereAutorizacion && !datos.declaracionOrigenFondos) {
          return route.fulfill({ status: 422, json: { code: 'DECLARACION_ORIGEN_FONDOS_REQUERIDA' } })
        }
        return route.fulfill({ json: { tipo: 'Deposito', monto: 20, total: 20, comision: 0, requiereAutorizacion, activaCuenta: estado === 'PendienteDeposito' } })
      }
      case '/caja/jornadas/55/depositos':
        envios.push(request.postDataJSON())
        if (envios.length === 1) {
          if (!requiereAutorizacion) return route.abort('failed')
          return route.fulfill({ status: 202, json: { idSolicitud: 7, estado: 'Pendiente', requiereAprobacion: true } })
        }
        expect(envios[1]).toEqual(envios[0])
        return route.fulfill({ status: 200, json: requiereAutorizacion ? { ...comprobante, denominacionesConSerie: [2], excedenteLimiteEfectivo: 5 } : comprobante })
      case '/caja/solicitudes/7':
        consultasAprobacion += 1
        return route.fulfill({ json: { idSolicitud: 7, estado: consultasAprobacion === 1 ? 'Pendiente' : 'Ejecutada', comentario: null } })
      case '/caja/depositos/90/series':
        series.push(request.postDataJSON())
        return route.fulfill({ status: 204 })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return { envios, series }
}

async function buscarCuenta(page: Page) {
  await page.goto('/caja')
  await page.getByRole('link', { name: 'Registrar depósito' }).click()
  await page.getByLabel('Número de cuenta').fill(cuenta.numeroCuenta)
  await page.getByRole('button', { name: 'Buscar cuenta' }).click()
  await expect(page.getByText(cuenta.nombreTitular)).toBeVisible()
}

test('valida el mínimo de apertura y reintenta el primer depósito con el mismo registro', async ({ page }) => {
  const { envios } = await simularCaja(page, false)
  await buscarCuenta(page)
  await page.getByLabel('Monto del depósito').fill('20')
  await page.locator('#cantidad-d2').fill('1')
  await page.getByRole('button', { name: 'Revisar depósito' }).click()
  await expect(page.getByText('El total del desglose debe coincidir con el monto del depósito.')).toBeVisible()
  await page.getByLabel('Monto del depósito').fill('10')
  await page.getByRole('button', { name: 'Revisar depósito' }).click()
  await expect(page.getByText('El depósito no alcanza el mínimo de apertura.')).toBeVisible()
  expect(envios).toHaveLength(0)

  await page.getByLabel('Monto del depósito').fill('20')
  await page.locator('#cantidad-d2').fill('2')
  await page.getByRole('button', { name: 'Revisar depósito' }).click()
  await expect(page.getByText('Este depósito activa la cuenta.')).toBeVisible()
  await page.getByRole('button', { name: 'Confirmar depósito' }).click()
  await expect(page.getByRole('button', { name: 'Volver a editar' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Reintentar envío' }).click()
  await expect(page.getByText(comprobante.numeroComprobante)).toBeVisible()
  expect(envios).toHaveLength(2)
  expect(envios[0].registroUnico).toMatch(/^[A-Za-z0-9]{12}$/)
  expect(envios[0].depositante).toEqual({ rol: 'Titular', idCliente: 8 })
})

test('registra terceros, recupera el comprobante tras aprobación y captura series', async ({ page }) => {
  const { envios, series } = await simularCaja(page, true)
  await buscarCuenta(page)
  await page.getByLabel('Monto del depósito').fill('20')
  await page.locator('#cantidad-d2').fill('2')
  await page.getByLabel('Quién deposita').selectOption('Tercero')
  await page.getByLabel('Nombre del depositante').fill('Persona de prueba')
  await page.getByLabel('Tipo de documento').selectOption('CED')
  await page.getByLabel('Número de documento').fill('TEST000123')
  await page.getByRole('button', { name: 'Revisar depósito' }).click()
  await expect(page.getByText('El monto exige una declaración de origen de fondos.')).toBeVisible()
  await page.getByLabel('Declaración de origen de fondos').fill('Ingresos de prueba')
  await page.getByRole('button', { name: 'Revisar depósito' }).click()
  await expect(page.getByText('El monto requiere aprobación de un supervisor.')).toBeVisible()
  await expect(page.getByText('Este depósito activa la cuenta.')).toHaveCount(0)
  await page.getByRole('button', { name: 'Confirmar depósito' }).click()
  await expect(page.getByText('Solicitud #7 · Pendiente')).toBeVisible()
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByRole('button', { name: 'Consultar aprobación' })).toBeEnabled()
  expect(envios).toHaveLength(1)
  await page.getByRole('button', { name: 'Consultar aprobación' }).click()
  await expect(page.getByText(comprobante.numeroComprobante)).toBeVisible()
  await expect(page.getByText(/de excedente a la bóveda/)).toBeVisible()
  expect(envios[0].depositante).toEqual({ rol: 'Tercero', nombre: 'Persona de prueba', tipoDocumento: 'CED', numeroDocumento: 'TEST000123' })
  expect(envios[0].declaracionOrigenFondos).toBe('Ingresos de prueba')

  await page.getByLabel(/2 series/).fill('AA01 AA01')
  await page.getByRole('button', { name: 'Guardar series' }).click()
  await expect(page.getByText(/Ingresa 2 series distintas/)).toBeVisible()
  await page.getByLabel(/2 series/).fill('AA01 AA02')
  await page.getByRole('button', { name: 'Guardar series' }).click()
  await expect(page.getByRole('button', { name: 'Nuevo depósito' })).toBeEnabled()
  expect(series).toEqual([{ idDenominacion: 2, cantidadDeclarada: 2, series: ['AA01', 'AA02'] }])
})
