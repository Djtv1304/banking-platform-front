import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const ruta = '/contabilidad/cortes-e201'
const api = '/api/v1' + ruta
const preparar = 'con-reclasificacion-preparar'
const aprobar = 'con-reclasificacion-aprobar'
const IdPlan = '0679d652-a051-4b64-b749-cd7b40aeed65'
const HashPlan = 'AB12'.repeat(16)
const entrada = {
  IdCorte: '14d3a014-b8fc-4f55-8963-b9c07e5e98fa', FechaCorte: '2026-11-30T18:30',
  NumeroAsiento: 'CORTE-01', IdFechaContable: 15, IdAgencia: '001',
  Controles: ['11010505', '11010510', '11010515', '21013505', '21013510'].map((CodigoAuxiliar, i) => ({
    CodigoAuxiliar, IdCustodio: 'C' + i, Fuente: 'Libro QA', Evidencia: 'Acta QA', Monto: i,
  })),
  ConciliacionAhorro: { Libro210135: 7, LibroPN: 3, LibroPJ: 4, OperativoPN: 3, OperativoPJ: 4, LineasSinMapeo: 0, EsEnsayo: false, Evidencia: 'Conciliación QA' },
}
const Contenido = JSON.stringify({ ...entrada, IdPlan, PreparadoPor: 91, Alcance: 'EFECTIVO_AHORRO' })
const plan = { IdPlan, HashPlan, Contenido, IdSolicitud: null }

async function simular(page: Page, permisos: string[], rechazo?: string, matriz = true) {
  const peticiones: { metodo: string; ruta: string; datos: unknown }[] = []
  const idAgencia = matriz ? '001' : '002'
  await page.route('**/api/v1/**', async route => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path.endsWith('/auth/me')) return route.fulfill({ json: {
      idUsuario: 'user_e201', nombre: 'Contador QA', email: 'qa@example.invalid', idOrganizacion: 'org_qa',
      roles: ['CONTADOR'], permisos, idAgencia, autorizacion: { activa: true, version: 'a'.repeat(64), funciones: [], rutas: [] },
    } })
    if (path.endsWith('/auth/agencias')) return route.fulfill({ json: {
      idAgencia, agenciaEsMatriz: matriz, idAgenciaPrincipal: '001', agenciasAsignadas: [],
      agenciasPermitidas: [{ idAgencia, codigo: 'QA', estado: 'A' }], requiereSeleccionAgencia: false,
      alcanceGlobal: false, accesoTodasAgencias: false,
    } })
    if (path.startsWith(api)) {
      peticiones.push({ metodo: req.method(), ruta: path, datos: req.postDataJSON() })
      if (path === api && req.method() === 'POST') return route.fulfill({ status: 201, json: plan })
      if (path === api + '/' + IdPlan && req.method() === 'GET') return route.fulfill({ json: plan })
      if (path === api + '/' + IdPlan + '/aprobaciones' && req.method() === 'POST') {
        if (rechazo) return route.fulfill({ status: rechazo === 'AUTOAPROBACION_PROHIBIDA' ? 403 : 409, json: { code: rechazo } })
        return route.fulfill({ json: { ...plan, IdSolicitud: -37 } })
      }
    }
    return route.fulfill({ status: 404, json: { code: 'NO_SIMULADO' } })
  })
  await page.goto(ruta)
  return peticiones
}

async function prepararPlan(page: Page) {
  await page.getByLabel('ID del corte (UUID)').fill(entrada.IdCorte)
  await page.getByLabel('Fecha y hora de corte').fill(entrada.FechaCorte)
  await page.getByLabel('Número de asiento').fill(entrada.NumeroAsiento)
  await page.getByLabel('ID de fecha contable').fill('15')
  await page.getByLabel('ID de agencia', { exact: true }).fill('001')
  for (const [i, c] of entrada.Controles.entries()) {
    const grupo = page.getByRole('group', { name: 'Control ' + (i + 1) })
    await grupo.getByLabel('ID del custodio').fill(c.IdCustodio)
    await grupo.getByLabel('Monto (USD)').fill(String(c.Monto))
    await grupo.getByLabel('Fuente').fill(c.Fuente)
    await grupo.getByLabel('Evidencia').fill(c.Evidencia)
  }
  for (const [campo, monto] of Object.entries({ 'Mayor 210135': 7, 'Libro PN': 3, 'Libro PJ': 4, 'Operativo PN': 3, 'Operativo PJ': 4, 'Líneas sin mapeo': 0 })) {
    await page.getByLabel(campo).fill(String(monto))
  }
  await page.getByLabel('Evidencia de conciliación').fill('Conciliación QA')
  await page.getByRole('button', { name: 'Revisar manifiesto' }).click()
  await page.getByRole('button', { name: 'Confirmar preparación' }).click()
  await expect(page.getByText(HashPlan, { exact: true })).toBeVisible()
}

async function consultar(page: Page) {
  await page.getByLabel('ID del plan').fill(IdPlan)
  await page.getByRole('button', { name: 'Consultar plan' }).click()
  await expect(page.getByText(HashPlan, { exact: true })).toBeVisible()
}

async function aprobarPlan(page: Page) {
  await consultar(page)
  const boton = page.getByRole('button', { name: 'Aprobar plan' })
  await expect(boton).toBeDisabled()
  await page.getByLabel('Comentario de aprobación').fill('Verificado')
  await page.getByLabel(/No preparé/).check()
  await boton.click()
}

test('prepara el manifiesto sin enviar identidades ni hash y no ofrece aprobar', async ({ page }) => {
  const solicitudes = await simular(page, [preparar])
  await prepararPlan(page)
  expect(solicitudes).toEqual([{ ruta: api, metodo: 'POST', datos: entrada }])
  await expect(page.getByLabel('ID del plan')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Aprobar plan' })).toHaveCount(0)
})

test('aprueba únicamente el hash consultado y conserva el signo del recibo sin ejecutar', async ({ page }) => {
  const solicitudes = await simular(page, [aprobar])
  await expect(page.getByLabel('ID del corte (UUID)')).toHaveCount(0)
  await aprobarPlan(page)
  await expect(page.getByText('-37', { exact: true })).toBeVisible()
  const descarga = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descargar recibo' }).click()
  const archivo = await descarga
  expect(JSON.parse(await readFile(await archivo.path(), 'utf8'))).toEqual({ ...plan, IdSolicitud: -37 })
  await expect(page.getByRole('button', { name: /Ejecutar|Aprobar plan/ })).toHaveCount(0)
  expect(solicitudes).toEqual([
    { ruta: api + '/' + IdPlan, metodo: 'GET', datos: null },
    { ruta: api + '/' + IdPlan + '/aprobaciones', metodo: 'POST', datos: { hashPlan: HashPlan, comentario: 'Verificado' } },
  ])
})

test('con ambos permisos bloquea la autoaprobación en la misma sesión', async ({ page }) => {
  const solicitudes = await simular(page, [preparar, aprobar])
  await prepararPlan(page)
  await page.getByRole('button', { name: 'Consultar y aprobar' }).click()
  await consultar(page)
  await expect(page.getByText(/Preparaste este plan/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Aprobar plan' })).toHaveCount(0)
  expect(solicitudes).toHaveLength(2)
})

for (const [codigo, mensaje] of [['AUTOAPROBACION_PROHIBIDA', /no puede aprobar su propio plan/], ['OBJETIVO_CAMBIO', /objetivo cambió/]] as const) {
  test('sin recibo cuando el servidor rechaza por ' + codigo, async ({ page }) => {
    await simular(page, [aprobar], codigo)
    await aprobarPlan(page)
    await expect(page.getByText(mensaje)).toBeVisible()
    await expect(page.getByRole('button', { name: /Descargar recibo|Aprobar plan/ })).toHaveCount(0)
  })
}

test('sin permisos no se accede ni por URL', async ({ page }) => {
  const solicitudes = await simular(page, [])
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('link', { name: 'Corte y reclasificación contable' })).toHaveCount(0)
  expect(solicitudes).toHaveLength(0)
})

test('fuera de matriz no se accede al plan', async ({ page }) => {
  const solicitudes = await simular(page, [aprobar], undefined, false)
  await expect(page.getByText(/Selecciona la agencia matriz/)).toBeVisible()
  expect(solicitudes).toHaveLength(0)
})
