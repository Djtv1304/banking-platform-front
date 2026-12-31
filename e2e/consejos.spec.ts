import { expect, test, type Page, type Route } from '@playwright/test'

const agencia = { idAgencia: '001', codigo: 'MATRIZ', nombre: 'Matriz', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
const organo = { idOrgano: 1, tipo: 'ConsejoAdministracion', nombre: 'Consejo QA', atribuciones: 'Dirigir', modalidadAsamblea: null, principalesEstatuto: 5, aniosPeriodo: 4, estado: 'A', version: 1 }
const ana = {
  idMiembro: 7, idDignidad: null, idOrgano: 1, idCliente: 11, nombre: 'Ana QA', cargo: 'Vocal', calidad: 'Principal', idPrincipal: null, fechaEleccion: '2026-01-10',
  fechaRegistro: '2026-02-01', vigenteDesde: '2026-02-01', fechaFin: '2030-02-01', fechaCese: null, causaCese: null, estado: 'Vigente', dignidad: null, completaPeriodo: false, version: 3,
}

async function simular(page: Page, roles: string[]) {
  const miembros: Record<string, unknown>[] = [ana]
  const escrituras: { ruta: string; cuerpo: Record<string, unknown> }[] = []
  const fechas: (string | null)[] = []
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const ruta = url.pathname.replace('/api/v1', '')
    if (ruta === '/auth/me') return route.fulfill({ json: { idUsuario: 'user_qa', nombre: 'Persona QA', email: 'qa@qa.invalid', idOrganizacion: null, idAgencia: '001', roles, permisos: [] } })
    if (ruta === '/auth/refresh') return route.fulfill({ status: 204 })
    if (ruta === '/auth/agencias') return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, agenciaEsMatriz: true } })
    if (ruta === '/aprobaciones/accesos') return route.fulfill({ json: { puedeVer: false, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 5 } })
    if (ruta === '/organizacion/encargos/avisos') return route.fulfill({ json: [] })
    if (ruta === '/clientes/busqueda') return route.fulfill({ json: { items: [{ idCliente: 12, identificacion: 'QA-12', nombres: 'Luis', apellidos: 'QA', razonSocial: null }], total: 1 } })
    if (ruta === '/organizacion/gobierno') {
      fechas.push(url.searchParams.get('fecha'))
      return route.fulfill({ json: { fecha: url.searchParams.get('fecha'), organos: [organo], miembros, avisos: [] } })
    }
    if (req.method() === 'POST' && ruta.startsWith('/organizacion/gobierno/')) {
      const cuerpo = req.postDataJSON()
      escrituras.push({ ruta, cuerpo })
      if (ruta === '/organizacion/gobierno/miembros') {
        const luis = { ...ana, ...cuerpo, idMiembro: 8, nombre: 'Luis QA', vigenteDesde: null, fechaFin: null, estado: 'PendienteRegistro', version: 1 }
        for (const campo of ['referenciaActa', 'esHistorico', 'idMiembroOrigen']) delete luis[campo]
        miembros.push(luis)
        return route.fulfill({ status: 201, json: { miembro: luis, avisos: [] } })
      }
      return route.fulfill({ status: 409, json: { code: 'REGISTRO_CAMBIADO', detail: 'El registro cambió.', traceId: 'traza-qa-0001' } })
    }
    return route.fulfill({ status: 404, json: { detail: 'Ruta ajena al escenario' } })
  })
  return { escrituras, fechas }
}

test('#1021 registra a un vocal, consulta otra fecha y explica un cese rechazado', async ({ page }) => {
  const api = await simular(page, ['ADMIN'])
  await page.goto('/organizacion/consejos')
  const dialogo = page.getByRole('dialog')
  const guardar = dialogo.getByRole('button', { name: 'Guardar' })
  await expect(page.getByRole('button', { name: /^Anotar registro/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Registrar miembro' }).click()
  await dialogo.getByLabel('Órgano').selectOption('1')
  await dialogo.getByLabel('Cargo').selectOption('Vocal')
  await guardar.click()
  await expect(dialogo.getByText('Elige un cliente.')).toBeVisible()
  expect(api.escrituras).toEqual([])
  await dialogo.getByLabel('Cliente').fill('luis')
  await dialogo.getByRole('button', { name: /Luis QA/ }).click()
  await dialogo.getByLabel('Fecha de elección').fill('2026-03-01')
  await guardar.click()
  await expect(dialogo).toHaveCount(0)
  expect(api.escrituras[0]).toMatchObject({ ruta: '/organizacion/gobierno/miembros', cuerpo: { idOrgano: 1, idCliente: 12, cargo: 'Vocal', calidad: 'Principal', fechaEleccion: '2026-03-01', fechaRegistro: null } })
  await expect(page.getByRole('button', { name: 'Anotar registro de Luis QA' })).toBeVisible()

  await page.getByRole('button', { name: 'Registrar cese de Ana QA' }).click()
  await dialogo.getByLabel('Causa').selectOption('Renuncia')
  await guardar.click()
  await expect(dialogo.getByText(/Otra persona cambió este registro/)).toBeVisible()
  await expect(dialogo.getByText('traza-qa-0001')).toBeVisible()
  await dialogo.getByRole('button', { name: 'Cancelar' }).click()

  await page.getByRole('button', { name: 'Anular registro de Ana QA' }).click()
  await dialogo.getByLabel('Motivo').fill('Se registró a otra persona')
  await dialogo.getByRole('button', { name: 'Anular' }).click()
  await expect(dialogo).toHaveCount(0)
  await expect(page.getByRole('alert').getByText('traza-qa-0001')).toBeVisible()
  expect(api.escrituras.at(-1)).toEqual({ ruta: '/organizacion/gobierno/miembros/7/anulacion', cuerpo: { motivo: 'Se registró a otra persona', version: 3 } })

  await page.getByLabel('Vigente al').fill('2025-06-30')
  await expect.poll(() => api.fechas.at(-1)).toBe('2025-06-30')
})

test('#1028 sin el aporte mínimo no se registra y el diálogo dice cuánto falta; con él, sí', async ({ page }) => {
  await simular(page, ['ADMIN'])
  const rechazar = (route: Route) => route.request().method() === 'POST'
    ? route.fulfill({ status: 422, json: { code: 'REQUISITO_APORTES_NO_CUMPLIDO', detail: 'x', traceId: 'traza-qa-0002', bloqueos: ['Requiere USD 100.00 en aportes y tiene USD 40.00.'] } })
    : route.fallback()
  await page.route('**/organizacion/gobierno/miembros', rechazar)
  await page.goto('/organizacion/consejos')
  await page.getByRole('button', { name: 'Registrar miembro' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Órgano').selectOption('1')
  await dialogo.getByLabel('Cargo').selectOption('Vocal')
  await dialogo.getByLabel('Cliente').fill('luis')
  await dialogo.getByRole('button', { name: /Luis QA/ }).click()
  await dialogo.getByLabel('Fecha de elección').fill('2026-03-01')
  await dialogo.getByRole('button', { name: 'Guardar' }).click()
  await expect(dialogo.getByText('El cliente no tiene el aporte mínimo para ocupar un cargo. Requiere USD 100.00 en aportes y tiene USD 40.00.')).toBeVisible()
  await page.unroute('**/organizacion/gobierno/miembros', rechazar)
  await dialogo.getByRole('button', { name: 'Guardar' }).click()
  await expect(dialogo).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Anotar registro de Luis QA' })).toBeVisible()
})

test('quien audita consulta sin acciones y un cajero no entra', async ({ page }) => {
  await simular(page, ['AUDITOR'])
  await page.goto('/organizacion/consejos')
  await expect(page.getByRole('cell', { name: 'Ana QA' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Nuevo órgano|Registrar miembro|Anotar registro|Designar|Registrar cese|Anular/ })).toHaveCount(0)

  await page.unrouteAll()
  await simular(page, ['CAJERO'])
  await page.goto('/organizacion/consejos')
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Consejos y representantes' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Consejos y representantes' })).toHaveCount(0)
})
