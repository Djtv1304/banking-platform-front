import { expect, test } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.beforeAll(async ({ baseURL }) => {
  if (!process.env.E104_HTTP_PROXY) return
  const response = await fetch(new URL('/api/v1/__enquo_e2e_aislamiento__', baseURL), { redirect: 'error' })
  expect(response.status).toBe(403)
  expect(response.headers.get('x-enquo-e2e-deny')).toBe('1')
})

test('Ficha: borrador financiero y requisitos de productos ES/EN/ES', async ({ page }) => {
  const blocked: string[] = []
  const documents: string[] = []
  let eligible = false
  page.on('request', request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documents.push(request.url())
  })
  await page.route('**/*', route => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname
    if (url.origin !== 'http://127.0.0.1:5176') return route.abort()
    if (path === '/api/v1/auth/refresh' && req.method() === 'POST') return route.fulfill({ status: 204 })
    if (req.method() !== 'GET') {
      blocked.push(path)
      return route.abort()
    }
    if (!path.startsWith('/api/')) return route.continue()
    if (path === '/api/v1/auth/me') return route.fulfill({ json: { idUsuario: 'qa-cierre', nombre: 'Personal QA', email: 'qa@example.invalid', roles: ['ASESOR'], permisos: ['cre-evaluacion'], autorizacion: { activa: true, version: 'a'.repeat(64), funciones: ['clientes.consultar'], rutas: [] }, idOrganizacion: null, idAgencia: '001' } })
    if (path === '/api/v1/auth/agencias') { const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }; return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, agenciaEsMatriz: true } }) }
    if (path === '/api/v1/clientes/42') return route.fulfill({ json: { idCliente: 42, identificacion: '******4065', tipoDocumento: 'C', tipoCliente: 'Natural', nombres: 'Ana QA', apellidos: 'Prueba', razonSocial: null, estado: 'Activo', email: 'a***@example.invalid', telefonoCelular: '******4567', telefonoConvencional: null, nombreComercial: null, estadoCivil: 'Soltero', idActividadEconomica: null, fechaNacimiento: null, fechaNacimientoEnmascarada: '2000', fechaRegistro: '2026-11-06T10:00:00Z', direcciones: [], emailVerificado: false, idAgenciaRegistro: '001' } })
    if (path === '/api/v1/catalogos/agencias') return route.fulfill({ json: [] })
    if (path === '/api/v1/creditos/clientes/42/situacion-financiera/vigente') return route.fulfill({ status: 404, json: { code: 'SIN_SITUACION_VIGENTE' } })
    if (path === '/api/v1/clientes/42/habilitacion') return route.fulfill({ json: {
      habilitado: eligible, motivos: eligible ? [] : ['ARCHIVO_OBLIGATORIO_FALTANTE:QA_42', 'ARCHIVOS_NO_EXIGIDOS'],
    } })
    return route.fulfill({ status: 404, json: { code: 'QA' } })
  })
  await page.goto('/clientes-busqueda/42#ficha-situacion-financiera')
  await page.getByRole('button', { name: 'Registrar situación financiera' }).click()
  const draft = page.locator('input[name="antiguedadLaboralMeses"]')
  await draft.fill('37')
  await switchLanguage(page, 'en')
  await expect(page.getByRole('button', { name: 'Save financial information' })).toBeVisible()
  await expect(draft).toHaveValue('37')
  await switchLanguage(page, 'es')
  await expect(draft).toHaveValue('37')
  await page.getByRole('tab', { name: 'Productos', exact: true }).click()
  await expect(page.getByText('Falta el archivo obligatorio QA_42.')).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(page.getByText('Required file QA_42 is missing.')).toBeVisible()
  await expect(page.getByText('Ineligible for products', { exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(page.getByText('Falta el archivo obligatorio QA_42.')).toBeVisible()
  expect(documents).toHaveLength(1)
  eligible = true
  await page.reload()
  await expect(page.getByText('Puede recibir productos', { exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(page.getByText('Eligible for products', { exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(page.getByText('Puede recibir productos', { exact: true })).toBeVisible()
  expect(documents).toHaveLength(2)
  expect(blocked).toEqual([])
})
