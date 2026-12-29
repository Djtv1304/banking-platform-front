import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC', actionTimeout: 10_000, serviceWorkers: 'block' })

const base = { categoria: 'OPERACION', motivoNoEnvio: null, idUsuario: null, creadoUtc: '2026-12-28T15:00:00Z', finUtc: '2026-12-28T15:00:08Z' }
const envios = [
  { ...base, idEnvio: 5, evento: 'RETIRO_CAJA', estado: 'Entregado', idCliente: 11, cliente: 'Ana Prueba' },
  { ...base, idEnvio: 6, evento: 'CUOTA_VENCIDA', categoria: 'COBRANZA', estado: 'Pendiente', motivoNoEnvio: 'FUERA_DE_HORARIO', idCliente: 12, cliente: 'Luis Prueba', finUtc: null },
  { ...base, idEnvio: 7, evento: 'CAMBIO_CLAVE', categoria: 'SEGURIDAD', estado: 'Fallido', motivoNoEnvio: 'CANALES_AGOTADOS', idCliente: null, cliente: null, idUsuario: 3 },
]
const sms = { canal: 'SMS', proveedor: 'SIMULADOR', destino: '******4567', resultado: 'Fallido', detalle: 'CANAL_NO_DISPONIBLE', inicioUtc: '2026-12-28T15:00:00Z', finUtc: '2026-12-28T15:00:01Z' }
const detalle = {
  ...envios[0], remitente: 'Cooperativa QA', asunto: 'Retiro realizado', texto: 'Se realizó un retiro de su cuenta.', versionPlantilla: null, viasMinimas: 1, proximoUtc: null,
  intentos: [1, 2, 3, 4].map((numero) => ({ ...sms, numero }) as Record<string, unknown>).concat({ ...sms, canal: 'CORREO', numero: 1, destino: 'a***@example.com', resultado: 'Entregado', detalle: null }),
  aplazamientos: [{ motivo: 'LIMITE_DIARIO_COBRANZA', registradoUtc: '2026-12-28T02:00:00Z', hastaUtc: '2026-12-28T12:00:00Z' }],
}

async function instalar(page: Page, baseURL: string | undefined, rol: string) {
  const consultas: string[] = []
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', estado: 'A', principal: true }
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  await page.route('**/*', async (route) => {
    const r = route.request(), u = new URL(r.url()), path = u.pathname.replace('/api/v1', '')
    if (u.origin !== baseURL) return route.abort()
    if (path === '/auth/refresh' && r.method() === 'POST') return route.fulfill({ status: 204 })
    if (path === '/clientes/busqueda' && r.method() === 'POST')
      return route.fulfill({ json: { items: [{ idCliente: 11, identificacion: '******4065', tipoCliente: 'Natural', nombres: 'Ana', apellidos: 'Prueba', estado: 'Activo' }], total: 1, page: 1, pageSize: 10 } })
    if (r.method() !== 'GET') return route.abort()
    if (!u.pathname.startsWith('/api/')) return route.continue()
    if (path === '/notificaciones/envios') {
      consultas.push(u.search)
      const items = envios.filter((e) => !u.searchParams.get('estado') || e.estado === u.searchParams.get('estado'))
      return route.fulfill({ json: { items, page: 1, pageSize: 25, total: items.length } })
    }
    const fixtures: Record<string, unknown> = {
      '/institucion': { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' },
      '/auth/me': { idUsuario: 'qa', nombre: 'Operador QA', email: 'qa@example.invalid', roles: [rol], permisos: [], idOrganizacion: null, idAgencia: '001' },
      '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false, agenciaEsMatriz: true },
      '/notificaciones/envios/5': detalle,
    }
    return Object.hasOwn(fixtures, path) ? route.fulfill({ json: fixtures[path] }) : route.fulfill({ status: 404, json: {} })
  })
  return consultas
}

test('Historial de avisos · filtros, cliente e intentos por canal', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
  const consultas = await instalar(page, baseURL, 'ADMIN')
  await page.goto('/notificaciones', { timeout: 100_000 })
  await expect(page.getByRole('cell', { name: 'Ana Prueba · #11' })).toBeVisible()
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/avisos-lista.png`, fullPage: true })

  await page.getByRole('combobox', { name: 'Cliente', exact: true }).fill('ana')
  await page.getByRole('button', { name: /Ana Prueba/ }).click()
  await page.getByLabel('Canal', { exact: true }).selectOption('SMS')
  await page.getByLabel('Estado', { exact: true }).selectOption('Entregado')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page.getByRole('cell', { name: 'Luis Prueba · #12' })).toHaveCount(0)
  const ultima = new URLSearchParams(consultas.at(-1))
  expect(Object.fromEntries(ultima)).toMatchObject({ idCliente: '11', canal: 'SMS', estado: 'Entregado' })
  expect([...ultima.keys()].some((clave) => /entidad/i.test(clave))).toBe(false)

  await page.getByRole('button', { name: 'Ver intentos del aviso #5' }).click()
  const dialogo = page.getByRole('dialog')
  await expect(dialogo.getByText('El canal no respondió.')).toHaveCount(4)
  await expect(dialogo.getByText('a***@example.com')).toBeVisible()
  await expect(dialogo.getByRole('table', { name: 'Aplazamientos' }).getByText(/Ya se le cobró hoy/)).toBeVisible()
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/avisos-detalle.png` })
  await page.keyboard.press('Escape')
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Notice history', exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
})

test('Historial de avisos · un cajero no entra', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
  const consultas = await instalar(page, baseURL, 'CAJERO')
  await page.goto('/notificaciones', { timeout: 100_000 })
  await expect(page.getByRole('heading').first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Historial de avisos' })).toHaveCount(0)
  expect(consultas).toEqual([])
})
