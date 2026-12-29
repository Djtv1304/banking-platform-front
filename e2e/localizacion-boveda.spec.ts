import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ actionTimeout: 10_000 })

const agencia = { idAgencia: '001', nombre: 'Matriz QA', codigo: 'Matriz QA', estado: 'A', principal: true }
const nota = 'Conteo propio ñ, sin traducir'
const boveda = { idBoveda: 4, codigoBoveda: 'BOV-QA', tipoBoveda: 'Mayor', idAgencia: '001', estado: 'A', idBovedaSuperior: null, saldoActual: 10000, limiteMinimo: 5000, limiteMaximo: 15000, totalDesglose: 10000, denominaciones: [{ idDenominacion: 1, valor: 100, cantidadActual: 100, subtotal: 10000 }] }
const solicitud = { idSolicitudMovimiento: 16, idBoveda: 4, idAgencia: '001', tipoMovimiento: 'ProvisionExterna', monto: 100, fechaSolicitud: '2026-12-14T08:30:00-05:00', estado: 'PENDIENTE', observaciones: nota, desglose: [{ idDenominacion: 1, valorUnitario: 100, cantidad: 1 }] }
const arqueo = { idArqueoBoveda: 6, idBoveda: 4, fechaHoraArqueo: '2026-12-14T08:30:00-05:00', tipoArqueo: 'Sorpresivo', estado: 'REGISTRADO', saldoTeorico: 10000, saldoFisico: 9900, diferencia: -100, observaciones: nota, novedad: { idNovedad: 7, idUsuarioResponsable: 1, monto: 100, fechaVencimiento: '2026-12-14T18:30:00-05:00', estado: 'PENDIENTE' } }
const movimiento = { idMovimiento: 2, idBoveda: 4, tipoMovimiento: 'ProvisionExterna', naturaleza: 'I', monto: 100, saldoAnterior: 9900, saldoPosterior: 10000, fechaMovimiento: '2026-12-14T08:30:00-05:00', observaciones: nota, desglose: [{ idDenominacion: 1, cantidad: 1 }] }
const pagina = (item: unknown) => ({ items: [item], total: 1, page: 1, pageSize: 20 })

async function preparar(page: Page, roles = ['SUPERVISOR']) {
  const escrituras: string[] = []
  const fixtures: Record<string, unknown> = {
    '/auth/me': { idUsuario: 'boveda-qa', nombre: 'Supervisión QA', email: 'qa@example.invalid', roles, permisos: [], idOrganizacion: null, idAgencia: '001' },
    '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciaEsMatriz: true, agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: roles.includes('ADMIN'), accesoTodasAgencias: roles.includes('ADMIN') },
    '/catalogos/agencias': [agencia],
    '/catalogos/denominaciones': [{ idDenominacion: 1, tipoPieza: 'Billete', valor: 100, descripcion: 'Billete propio' }],
    '/boveda/bovedas': [boveda],
    '/boveda/bovedas/4': boveda,
    '/boveda/bovedas/4/destinos': [{ idBoveda: 5, codigoBoveda: 'QA-Destino', idAgencia: '001' }],
    '/boveda/bovedas/4/movimientos': pagina(movimiento),
    '/boveda/bovedas/4/arqueos': pagina(arqueo),
    '/boveda/solicitudes-movimiento': pagina(solicitud),
    '/boveda/solicitudes-movimiento/16': solicitud,
    '/aprobaciones/accesos': { puedeVer: false, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 5 },
    '/aprobaciones/notificaciones': { items: [], total: 0 },
    '/institucion': { nombre: 'Cooperativa QA', sitioWeb: null, logoUrl: null, origen: 'ENTORNO' },
  }
  await page.addInitScript(() => { if (!localStorage.getItem('enquocoop-language')) localStorage.setItem('enquocoop-language', 'es') })
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== 'http://127.0.0.1:5176') return route.abort('blockedbyclient')
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const recurso = url.pathname.replace(/^\/api\/v1/, '')
    if (request.method() === 'POST' && recurso === '/auth/refresh') return route.fulfill({ status: 204 })
    if (request.method() !== 'GET') {
      escrituras.push(request.method() + ' ' + recurso)
      return route.fulfill({ status: 405, json: { code: 'ESCRITURA_PROHIBIDA_EN_PRUEBA' } })
    }
    if (Object.hasOwn(fixtures, recurso)) return route.fulfill({ json: fixtures[recurso] })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return escrituras
}

test('Bóveda: listado, detalle, solicitud y arqueo conservan filtros y borradores ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const escrituras = await preparar(page)
  await page.goto('/bovedas')
  const main = page.getByRole('main')
  await expect(main.getByRole('heading', { name: 'Bóvedas' })).toBeVisible()
  await main.locator('#bovedas-tipo').selectOption('Mayor')
  const original = await page.evaluateHandle(() => document)
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Vaults' })).toBeVisible()
  await expect(main.getByText('BOV-QA')).toBeVisible()
  await expect(main.locator('#bovedas-tipo')).toHaveValue('Mayor')
  await switchLanguage(page, 'es')
  expect(await page.evaluate(doc => doc === document, original)).toBe(true)
  await main.getByRole('link', { name: 'BOV-QA', exact: true }).click()
  await expect(main.getByRole('heading', { name: 'BOV-QA' })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(main.getByRole('heading', { name: 'Balance and limits' })).toBeVisible()
  await main.getByRole('button', { name: 'Request movement' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('#mov-observaciones').fill(nota)
  await dialog.getByRole('button', { name: 'Send request' }).click()
  await expect(dialog.getByText('Select the movement type.')).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(dialog.getByText('Elige el tipo de movimiento.')).toBeVisible()
  await expect(dialog.locator('#mov-observaciones')).toHaveValue(nota)
  await switchLanguage(page, 'en')
  await expect(dialog.locator('#mov-observaciones')).toHaveValue(nota)
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await main.getByRole('button', { name: 'Close cash count' }).click()
  await expect(dialog.getByRole('heading', { name: 'Close cash count' })).toBeVisible()
  await dialog.locator('#arqueo-observaciones').fill(nota)
  await switchLanguage(page, 'es')
  await expect(dialog.locator('#arqueo-observaciones')).toHaveValue(nota)
  await expect(dialog.getByRole('heading', { name: 'Cerrar arqueo' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await main.getByRole('tab', { name: 'Arqueos' }).click()
  await switchLanguage(page, 'en')
  await expect(main.getByRole('tab', { name: 'Cash counts' })).toHaveAttribute('aria-selected', 'true')
  await switchLanguage(page, 'es')
  expect(escrituras).toEqual([])
})

test('Bóveda: solicitudes y decisión del supervisor mantienen nota y clave sin escrituras', async ({ page }) => {
  test.setTimeout(90_000)
  const escrituras = await preparar(page, ['SUPERVISOR'])
  await page.goto('/bovedas?vista=solicitudes')
  const main = page.getByRole('main')
  await expect(main.getByRole('radio', { name: 'Pendiente' })).toBeVisible()
  await main.getByRole('radio', { name: 'Pendiente' }).click()
  await switchLanguage(page, 'en')
  await expect(main.getByRole('radio', { name: 'Pending' })).toHaveAttribute('aria-checked', 'true')
  await switchLanguage(page, 'es')
  await page.goto('/bovedas/solicitudes/16')
  await expect(main.getByText(nota)).toBeVisible()
  await main.getByRole('button', { name: 'Rechazar', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Rechazar solicitud' }).click()
  await expect(dialog.getByText('Escribe el motivo.')).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(dialog.getByText('Enter the reason.')).toBeVisible()
  await dialog.locator('#solicitud-motivo').fill(nota)
  await switchLanguage(page, 'es')
  await expect(dialog.locator('#solicitud-motivo')).toHaveValue(nota)
  await dialog.getByRole('button', { name: 'Volver' }).click()
  await expect(main.getByText(nota)).toBeVisible()
  expect(escrituras).toEqual([])
})

const encargo = { idEncargo: 3, idDelegante: 9, delegante: 'Jefa QA', hasta: '2026-12-31', acciones: ['boveda.movimiento.aprobar'] }

test('Bóveda: un reemplazo sin rol de jefe aprueba la solicitud y solo eso (PAR-I06)', async ({ page }) => {
  await preparar(page, ['ASESOR'])
  let aprobada = false
  await page.route('**/api/v1/organizacion/encargos/mios-vigentes', route => route.fulfill({ json: [encargo] }))
  await page.route('**/api/v1/boveda/solicitudes-movimiento/16', route => route.fulfill({ json: aprobada ? { ...solicitud, estado: 'APROBADA' } : solicitud }))
  await page.route('**/api/v1/boveda/solicitudes-movimiento/16/aprobacion', route => {
    aprobada = true
    return route.fulfill({ json: { ...solicitud, estado: 'APROBADA' } })
  })
  await page.goto('/bovedas/solicitudes/16')
  await expect(page.getByText(/Actúas por reemplazo de Jefa QA/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rechazar', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Aprobar', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Aprobar solicitud' }).click()
  await expect(page.getByText('Solicitud aprobada.')).toBeVisible()
  expect(aprobada).toBe(true)
})

test('Bóveda: si no se pueden consultar los encargos, la pantalla se comporta según el rol (PAR-I06)', async ({ page }) => {
  await preparar(page, ['ASESOR'])
  await page.route('**/api/v1/organizacion/encargos/mios-vigentes', route => route.fulfill({ status: 503, json: { code: 'SERVICIO_NO_DISPONIBLE' } }))
  await page.goto('/bovedas/solicitudes/16')
  await expect(page).toHaveURL(/127\.0\.0\.1:5176\/$/)
})

test('Bóveda: con solo la aprobación de arqueos delegada no se ofrece resolver la novedad (PAR-I06)', async ({ page }) => {
  await preparar(page, ['ASESOR'])
  await page.route('**/api/v1/organizacion/encargos/mios-vigentes', route => route.fulfill({ json: [{ ...encargo, acciones: ['boveda.arqueo.aprobar'] }] }))
  await page.goto('/bovedas/4')
  await expect(page.getByText(/Actúas por reemplazo de Jefa QA/)).toBeVisible()
  await expect(page.getByRole('button', { name: /^Aprobar/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Resolver/ })).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'Movimientos' })).toHaveCount(0)
})
