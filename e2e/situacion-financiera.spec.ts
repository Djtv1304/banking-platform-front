import { expect, test, type Page } from '@playwright/test'

const endpoint = '/api/v1/creditos/clientes/1/situacion-financiera'
const cliente = {
  idCliente: 1, identificacion: '******0001', tipoCliente: 'Natural',
  nombres: 'Cliente', apellidos: 'Prueba', estado: 'Activo', tipoDocumento: 'C',
  email: 'c***@example.invalid', telefonoCelular: '******0001', nombreComercial: null,
  estadoCivil: null, idActividadEconomica: null, fechaNacimiento: '1990-01-01',
  fechaRegistro: '2026-01-01', direcciones: [], idAgenciaRegistro: '001',
}
const agencia = { idAgencia: '001', codigo: 'LAB', nombre: 'Agencia QA', estado: 'A', principal: true }
const intento = {
  relacionLaboral: 'DEPENDIENTE', antiguedadLaboralMeses: 10,
  ingresoMensual: '1000.00', gastoMensual: '400.00', cuotaDeudaExterna: '100.00',
}
const declaracion = {
  idSituacion: 1, idCliente: 1, ...intento, capacidadPago: '500.00',
  ingresosAnuales: null, patrimonioNeto: null, ingresosDeclarados: null,
  fechaDeclaracion: '2026-11-29T12:00:00', vigenteHasta: '2027-05-29', enmascarada: false,
}

async function simularServidor(page: Page, puedeEscribir: boolean) {
  let guardado = false
  const peticiones: string[] = []
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/v1/auth/me') return route.fulfill({ json: {
      idUsuario: 'user_e902', nombre: 'Asesor QA', email: 'asesor@example.invalid',
      roles: ['ASESOR'], permisos: puedeEscribir ? ['cre-evaluacion', 'cre-ver-financiero'] : [],
      idOrganizacion: null, idAgencia: '001',
    } })
    if (path === '/api/v1/auth/refresh') return route.fulfill({ status: 204 })
    if (path === '/api/v1/auth/agencias') return route.fulfill({ json: {
      idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia],
      agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false,
    } })
    if (path === '/api/v1/catalogos/agencias') return route.fulfill({ json: [agencia] })
    if (path === '/api/v1/clientes/1') return route.fulfill({ json: cliente })
    if (path === endpoint && route.request().method() === 'POST') {
      expect(puedeEscribir).toBe(true)
      expect(route.request().postDataJSON()).toEqual(intento)
      peticiones.push(route.request().headers()['idempotency-key'])
      if (peticiones.length === 1) {
        guardado = true
        return route.abort()
      }
      return route.fulfill({ status: 201, json: declaracion })
    }
    if (path === endpoint + '/vigente') {
      if (!puedeEscribir) return route.fulfill({ json: {
        ...declaracion, relacionLaboral: null, antiguedadLaboralMeses: null,
        ingresoMensual: null, gastoMensual: null, cuotaDeudaExterna: null,
        capacidadPago: null, enmascarada: true,
      } })
      if (guardado) return route.fulfill({ json: declaracion })
      return route.fulfill({ status: 404, json: { code: 'SIN_SITUACION_VIGENTE' } })
    }
    return route.fulfill({ status: 404 })
  })
  return peticiones
}

test('registra los montos como texto y reutiliza el identificador al reintentar', async ({ page }) => {
  const peticiones = await simularServidor(page, true)
  await page.goto('/clientes-busqueda/1')
  await page.getByRole('tab', { name: 'Situación financiera' }).click()
  await page.getByRole('button', { name: 'Registrar situación financiera' }).click()
  await page.getByLabel('Relación laboral').selectOption('DEPENDIENTE')
  await page.getByLabel('Antigüedad laboral en meses').fill('10')
  await page.getByLabel('Ingresos mensuales').fill('1000,00')
  await page.getByLabel('Gastos mensuales').fill('400,00')
  await page.getByLabel('Cuotas de deudas externas').fill('100,00')
  const guardar = page.getByRole('button', { name: 'Guardar situación financiera' })
  await guardar.click()
  await expect(page.getByText('No se pudo guardar.', { exact: false })).toBeVisible()
  await guardar.click()
  await expect(page.getByText('Capacidad de pago USD 500,00')).toBeVisible()
  expect(peticiones).toHaveLength(2)
  expect(peticiones[0]).toMatch(/^[a-f0-9-]{36}$/)
  expect(peticiones[1]).toBe(peticiones[0])
})

test('muestra el estado enmascarado y oculta la escritura sin permiso', async ({ page }) => {
  await simularServidor(page, false)
  await page.goto('/clientes-busqueda/1')
  await page.getByRole('tab', { name: 'Situación financiera' }).click()
  await expect(page.getByText('Datos reservados.', { exact: false })).toBeVisible()
  await expect(page.getByText('Capacidad de pago', { exact: false })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Registrar situación financiera' })).toHaveCount(0)
})
