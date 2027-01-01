import { expect, test, type Page } from '@playwright/test'

// GOB-I03: API simulada. Nada de este archivo sale de 127.0.0.1.
const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Agencia QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
const cuenta = { idCuenta: 501, idCliente: 8, idProducto: 1, idAgencia: '001', numeroCuenta: '1000000501', tipoCuenta: 'CERTIFICADO_APORTACION', codigoTipoProducto: 'CERTIFICADO_APORTACION', estado: 'ACTIVA', nombreTitular: 'Persona QA' }
const autorizacion = {
  idAporteAutomatico: 1, idCuentaAhorro: 8, modalidad: 'DIA_FIJO', dia: 15, idCredito: null, monto: '5.00', vigenciaDesde: '2027-01-01',
  vigenciaHasta: '2028-12-31', idArchivo: 3, estado: 'PENDIENTE', registradaPorMi: false, motivoSuspension: null as string | null,
}
const cobro = { idCobro: 4, periodo: 202701, monto: '5.00', estado: 'PENDIENTE', codigoMotivo: 'SIN_FONDOS', intentos: 2, ultimoIntento: '2027-01-16', idTransaccion: null }

async function preparar(page: Page, rol: string, autorizaciones: (typeof autorizacion)[], cobros: unknown[] = []) {
  const escrituras: { ruta: string; cuerpo: unknown }[] = []
  const datos: Record<string, unknown> = {
    '/auth/me': { idUsuario: 'qa', nombre: 'Operador QA', email: 'qa@example.invalid', roles: [rol], permisos: [], idOrganizacion: null, idAgencia: '001' },
    '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false },
    '/aprobaciones/accesos': { puedeVer: true, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 30 },
    '/catalogos/agencias': [agencia], '/cuentas/501': cuenta,
    '/cuentas/501/saldo': { idCuenta: 501, saldo: 50, saldoRetenido: 0, saldoDisponible: 50, fechaConsulta: '2027-01-16T12:00:00Z' },
    '/cuentas/501/liquidacion-aportes': { estado: 'Activa', saldoAportes: '50.00', bloqueosRedencion: [], minimoPrimerAporte: '1.00', topeIndividual: '500.00', montoAdicionalPermitido: '450.00', topeAnualConsumido: '0.00', liquidacion: null },
    '/cuentas/501/certificados-aportacion': [],
    '/cuentas/501/aportes-automaticos/opciones': { cuentas: [{ idCuenta: 8, terminacion: '0008', producto: 'Ahorro a la vista' }], creditos: [70], documentos: [{ idArchivo: 3, nombre: 'autorizacion.pdf' }] },
  }
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  await page.route('**/*', async (route) => {
    const peticion = route.request()
    const url = new URL(peticion.url())
    if (url.origin !== 'http://127.0.0.1:5176') return route.abort('blockedbyclient')
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const ruta = url.pathname.replace(/^\/api\/v1/, '')
    if (peticion.method() === 'POST' && ruta === '/auth/refresh') return route.fulfill({ status: 204 })
    if (peticion.method() === 'POST' && ruta.startsWith('/cuentas/501/aportes-automaticos')) {
      const cuerpo = peticion.postDataJSON()
      escrituras.push({ ruta, cuerpo })
      if (ruta.endsWith('/verificacion')) autorizaciones[0].estado = cuerpo.aprobada ? 'ACTIVA' : 'RECHAZADA'
      else if (ruta.endsWith('/suspension')) Object.assign(autorizaciones[0], { estado: 'SUSPENDIDA', motivoSuspension: cuerpo.motivo })
      else { autorizaciones.unshift({ ...autorizacion, registradaPorMi: true }); return route.fulfill({ status: 201, json: { idAporteAutomatico: 1 } }) }
      return route.fulfill({ status: 204 })
    }
    if (ruta === '/cuentas/501/aportes-automaticos') return route.fulfill({ json: { autorizaciones, cobros } })
    if (peticion.method() === 'GET' && Object.hasOwn(datos, ruta)) return route.fulfill({ json: datos[ruta] })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  await page.goto('/cuentas/501')
  await page.getByRole('tab', { name: 'Certificados' }).click()
  return escrituras
}

test('el asesor registra la autorización y queda pendiente', async ({ page }) => {
  const escrituras = await preparar(page, 'ASESOR', [])
  await page.getByRole('button', { name: 'Crear aporte automático' }).click()
  await page.getByRole('button', { name: 'Registrar autorización' }).click()
  await expect(page.getByText('Revisa los datos')).toBeVisible()
  expect(escrituras).toEqual([])
  await page.getByLabel('Cuenta de ahorros que se debita').selectOption('8')
  await page.getByLabel('Monto de cada aporte').fill('5,00')
  await page.getByLabel('Día del mes (1 a 28)').fill('15')
  await page.getByLabel('Autorización firmada por el cliente').selectOption('3')
  if (process.env.GOB_CAPTURAS) await page.screenshot({ path: `${process.env.GOB_CAPTURAS}/registro.png`, fullPage: true })
  await page.getByRole('button', { name: 'Registrar autorización' }).click()
  await expect(page.getByText('Pendiente de verificación')).toBeVisible()
  expect(escrituras[0].cuerpo).toMatchObject({ idCuentaAhorro: 8, monto: '5.00', modalidad: 'DIA_FIJO', dia: 15, idCredito: null, idArchivo: 3 })
})

test('el supervisor verifica, ve por qué no se cobró y suspende', async ({ page }) => {
  const escrituras = await preparar(page, 'SUPERVISOR', [{ ...autorizacion }], [cobro])
  await expect(page.getByText('La cuenta de ahorros no tiene fondos suficientes.')).toBeVisible()
  await page.getByRole('button', { name: 'Verificar', exact: true }).click()
  await expect(page.getByText('Activa', { exact: true }).last()).toBeVisible()
  if (process.env.GOB_CAPTURAS) await page.screenshot({ path: `${process.env.GOB_CAPTURAS}/historial.png`, fullPage: true })
  await page.getByRole('button', { name: 'Suspender', exact: true }).click()
  await page.getByLabel('Motivo').fill('Pedido del cliente')
  await page.getByRole('button', { name: 'Suspender ahora' }).click()
  await expect(page.getByText('Suspendida')).toBeVisible()
  expect(escrituras.map(({ cuerpo }) => cuerpo)).toEqual([{ aprobada: true }, { motivo: 'Pedido del cliente' }])
})
