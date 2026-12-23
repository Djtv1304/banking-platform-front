import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

const cuenta = { idCuentaContable: 42, codigoCuenta: '11010101', nombreCuenta: 'Caja personalizada ñ', naturaleza: 'DEUDORA', tipoCuenta: 'ACTIVO', idCuentaSuperior: null, esImputable: true, saldo: 0, estado: 'Activo' }

async function preparar(page: Page) {
  const writes: string[] = []
  const cierresSimulados: unknown[] = []
  const paso = { codigo: "CUADRE_DEL_DIA", nombre: "Cuadre personalizado ñ", estado: "OK", cantidad: 0, detalle: "Detalle propio ñ" }
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  await page.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin !== 'http://127.0.0.1:5176') return route.abort('blockedbyclient')
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const path = url.pathname.replace(/^\/api\/v1/, '')
    if (path === '/auth/refresh' && req.method() === 'POST') return route.fulfill({ status: 204 })
    if (path === '/contabilidad/cierres-diarios' && req.method() === 'POST') {
      cierresSimulados.push(req.postDataJSON())
      return route.fulfill({ status: 201, json: { idFechaContable: 10, fecha: '2026-11-30', estado: 'CERRADO', fechaCierre: '2026-11-30T20:00:00Z', numeroAsientos: 2, totalDebitos: 125.25, totalCreditos: 125.25, pasos: [paso] } })
    }
    if (req.method() !== 'GET') {
      writes.push(req.method() + ' ' + path)
      return route.fulfill({ status: 405, json: { code: 'ESCRITURA_PROHIBIDA_EN_PRUEBA' } })
    }
    const fixtures: Record<string, unknown> = {
      '/auth/me': { idUsuario: 'qa-contabilidad', nombre: 'Contadora QA', email: 'qa@example.invalid', roles: ['CONTADOR'], permisos: ['con-cuenta-editar'], idOrganizacion: null, idAgencia: '001', autorizacion: { version: 'a'.repeat(64), activa: true, funciones: ['contabilidad.cuentas.consultar', 'contabilidad.cuentas.editar', 'contabilidad.libros.consultar', 'contabilidad.asientos.consultar', 'contabilidad.asientos.registrar', 'contabilidad.fecha.consultar', 'contabilidad.cierre.consultar', 'contabilidad.cierre.cerrar', 'contabilidad.plantillas.consultar'], rutas: ['/contabilidad', '/contabilidad/mayor', '/contabilidad/asientos', '/contabilidad/asientos/nuevo', '/contabilidad/fecha-contable', '/contabilidad/plantillas'] } },
      '/auth/agencias': { idAgencia: '001', agenciaEsMatriz: true, idAgenciaPrincipal: '001', agenciasAsignadas: [], agenciasPermitidas: [{ idAgencia: '001', codigo: 'QA', estado: 'A' }], requiereSeleccionAgencia: false, alcanceGlobal: false },
      '/catalogos/agencias': [{ idAgencia: '001', codigo: 'QA', nombre: 'Agencia propia ñ', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A' }],
      '/aprobaciones/accesos': { puedeVer: true, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 30 },
      '/contabilidad/cuentas-contables': [cuenta],
      '/contabilidad/apertura': { asientoRegistrado: true, inicioConfirmado: true, requerida: false },
      '/contabilidad/cuentas-contables/42/mayor': {
        idCuentaContable: 42, codigoCuenta: cuenta.codigoCuenta, nombreCuenta: cuenta.nombreCuenta,
        naturaleza: 'DEUDORA', esGrupo: false, fechaDesde: url.searchParams.get('fechaDesde') ?? '2026-11-02', fechaHasta: url.searchParams.get('fechaHasta') ?? '2026-11-30',
        idAgencia: '001', saldoInicial: 0, totalDebito: 25, totalCredito: 25, saldoFinal: 0, page: 1, pageSize: 50, total: 0, movimientos: [],
      },
      '/contabilidad/fechas-contables/actual': { idFechaContable: 11, fecha: '2026-12-01', esDiaContable: true, esFeriado: false, esFinDeSemana: false, horaCorte: '18:00:00' },
      '/contabilidad/cierres-diarios/pendiente': { fecha: '2026-11-30', idFechaContable: 10, primerCierre: true, ultimoCerrado: null, puedeCerrar: true, pasos: [paso] },
      '/contabilidad/plantillas/catalogos': { tiposAsiento: [], conceptosContables: [] },
      '/contabilidad/reglas-contables': { fechaContable: '2026-12-01', matrizBovedaDisponible: true, reglas: [{
        idRegla: '1', Origen: 'CAJA', CodigoTipoAsiento: null, configurada: true, desde: null, hacia: null, consumidor: null, integracion: 'SIN_VERIFICAR',
        fuente: 'PLANTILLA_ASIENTO', versionada: true, IdPlantillaAsiento: 1, CodigoPlantilla: 'QA', Version: 1, IdAgencia: null, Nombre: 'Plantilla propia ñ',
        VigenciaDesde: '2026-11-01', VigenciaHasta: null, Estado: true, CodigoConcepto: null, Prioridad: null, vigente: true, Usada: false,
      }] },
    }
    return Object.hasOwn(fixtures, path) ? route.fulfill({ json: fixtures[path] }) : route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return { writes, cierresSimulados }
}

test.use({ actionTimeout: 10_000 })
test('Contabilidad: plan, filtro y borrador de nombre conservados ES/EN/ES', async ({ page }) => {
  test.setTimeout(150_000)
  const { writes, cierresSimulados } = await preparar(page)
  await page.goto('/contabilidad')
  const heading = page.getByRole('main').getByRole('heading', { level: 1 })
  await expect(heading).toHaveText('Plan de cuentas')
  await page.getByLabel('Buscar por código o nombre').fill('11010101')
  await switchLanguage(page, 'en')
  await expect(heading).toHaveText('Chart of accounts')
  await expect(page.getByLabel('Search by code or name')).toHaveValue('11010101')
  const fila = page.getByRole('treeitem', { name: /11010101 Caja personalizada ñ/ })
  await expect(fila.getByText('Debit', { exact: true })).toBeVisible()
  await expect(fila.getByText('$0.00', { exact: true })).toBeVisible()
  await fila.click()
  await page.getByRole('button', { name: 'Edit name' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Name').fill('')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('Enter the account name.')).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(dialog.getByText('Escribe el nombre de la cuenta.')).toBeVisible()
  await expect(dialog.getByLabel('Nombre')).toHaveValue('')
  await switchLanguage(page, 'en')
  await expect(dialog.getByText('Enter the account name.')).toBeVisible()
  await dialog.getByLabel('Name').fill('Borrador propio ñ')
  await switchLanguage(page, 'es')
  await expect(dialog.getByLabel('Nombre')).toHaveValue('Borrador propio ñ')
  await expect(dialog.getByText('El código, la naturaleza y la cuenta superior no cambian.')).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(dialog.getByLabel('Name')).toHaveValue('Borrador propio ñ')
  await expect(dialog.getByText('The code, nature and parent account do not change.')).toBeVisible()
  await switchLanguage(page, 'es')
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByLabel('Buscar por código o nombre')).toHaveValue('11010101')
  await expect(page.getByRole('heading', { name: cuenta.nombreCuenta })).toBeVisible()
  expect(writes).toEqual([])
  expect(cierresSimulados).toEqual([])
})


test('Contabilidad: mayor conserva consulta, filtro de fecha y cuenta propia ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const { writes, cierresSimulados } = await preparar(page)
  await page.goto('/contabilidad/mayor?cuenta=11010101&desde=2026-11-01&hasta=2026-11-30')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Libro mayor', level: 1 })).toBeVisible()
  await expect(page.locator('#cuenta-mayor')).toHaveValue(/11010101.*Caja personalizada ñ/)
  await page.locator('#desde-mayor').fill('02')
  await page.locator('#desde-mayor-mes').selectOption('11')
  await page.getByRole('button', { name: 'Consultar', exact: true }).click()
  await expect(main.getByRole('heading', { name: /Caja personalizada ñ/ })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'General ledger', level: 1 })).toBeVisible()
  await expect(main.getByText('Credits', { exact: true })).toBeVisible()
  await expect(main.getByRole('heading', { name: /Caja personalizada ñ/ })).toBeVisible()
  await expect(page.locator('#desde-mayor')).toHaveValue('02')
  await expect(page.locator('#desde-mayor-mes')).toHaveValue('11')
  await switchLanguage(page, 'es')
  await expect(main.getByText('Créditos', { exact: true })).toBeVisible()
  await expect(page.locator('#desde-mayor')).toHaveValue('02')
  expect(writes).toEqual([])
  expect(cierresSimulados).toEqual([])
})

test('Contabilidad: asiento manual conserva concepto, cuenta y líneas Debe/Haber ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const { writes, cierresSimulados } = await preparar(page)
  await page.goto('/contabilidad/asientos/nuevo')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Nuevo asiento manual', level: 1 })).toBeVisible()
  await main.getByLabel('Concepto', { exact: true }).fill('Borrador contable propio ñ')
  await page.getByLabel('Cuenta de la línea 1').fill(cuenta.codigoCuenta)
  await page.getByLabel('Debe de la línea 1').fill('25')
  await page.getByLabel('Haber de la línea 2').fill('25')
  await page.getByLabel('Glosa de la línea 1').fill('Glosa propia ñ')
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'New manual journal entry', level: 1 })).toBeVisible()
  await expect(main.getByLabel('Description', { exact: true })).toHaveValue('Borrador contable propio ñ')
  await expect(page.getByLabel('Debit for line 1')).toHaveValue(/25/)
  await expect(page.getByLabel('Credit for line 2')).toHaveValue(/25/)
  await expect(page.getByRole('button', { name: 'Remove line 1' })).toBeDisabled()
  await switchLanguage(page, 'es')
  await expect(page.getByLabel('Cuenta de la línea 1')).toHaveValue(cuenta.codigoCuenta)
  await expect(page.getByLabel('Glosa de la línea 1')).toHaveValue('Glosa propia ñ')
  await expect(page.getByLabel('Debe de la línea 1')).toHaveValue(/25/)
  await expect(page.getByLabel('Haber de la línea 2')).toHaveValue(/25/)
  expect(writes).toEqual([])
  expect(cierresSimulados).toEqual([])
})

test('Contabilidad: cierre diario confirma con API ficticia y conserva aviso ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const { writes, cierresSimulados } = await preparar(page)
  await page.goto('/contabilidad/fecha-contable')
  await page.getByRole('tab', { name: 'Cierre diario' }).click()
  await expect(page.getByText('Cuadre personalizado ñ')).toBeVisible()
  await expect(page.getByText('Correcto', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Cerrar día' }).click()
  const dialogo = page.getByRole('dialog')
  await switchLanguage(page, 'en')
  await expect(dialogo.getByRole('button', { name: 'Close day' })).toBeVisible()
  await dialogo.getByRole('button', { name: 'Close day' }).click()
  await expect(page.getByText(/2 entries, debits.*credits/)).toBeVisible()
  await expect(page.getByText('Cuadre personalizado ñ')).toBeVisible()
  await expect(page.getByText('Correct', { exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(page.getByText(/2 asientos, débitos.*créditos/)).toBeVisible()
  await expect(page.getByText('Correcto', { exact: true })).toBeVisible()
  expect(cierresSimulados).toEqual([{ fecha: '2026-11-30' }])
  expect(writes).toEqual([])
})

test('Contabilidad: plantillas conserva nombre personalizado y filtro ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const { writes, cierresSimulados } = await preparar(page)
  await page.goto('/contabilidad/plantillas')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Plantillas contables', level: 1 })).toBeVisible()
  await expect(main.getByText('Plantilla propia ñ', { exact: true })).toBeVisible()
  await main.getByLabel('Buscar por nombre o código').fill('Plantilla propia ñ')
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Accounting templates', level: 1 })).toBeVisible()
  await expect(main.getByLabel('Search by name or code')).toHaveValue('Plantilla propia ñ')
  await expect(main.getByText('Plantilla propia ñ', { exact: true })).toBeVisible()
  await expect(main.getByRole('option', { name: 'Active or enabled' })).toHaveCount(1)
  await switchLanguage(page, 'es')
  await expect(main.getByLabel('Buscar por nombre o código')).toHaveValue('Plantilla propia ñ')
  await expect(main.getByText('Plantilla propia ñ', { exact: true })).toBeVisible()
  expect(cierresSimulados).toEqual([])
  expect(writes).toEqual([])
})
