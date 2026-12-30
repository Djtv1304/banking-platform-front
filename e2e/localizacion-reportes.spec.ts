import { revisarPanel } from './helpers/revision-seg'
import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC', actionTimeout: 10_000, serviceWorkers: 'block' })

const reporte = {
  codigo: 'CTA-01', nombre: 'Informe propio ñ', modulo: 'Área QA',
  filtros: [
    { nombre: 'cuenta', tipo: 'texto', etiqueta: 'Cuenta', obligatorio: true, opciones: [] },
    { nombre: 'estado', tipo: 'opcion', etiqueta: 'Opción propia', obligatorio: false, opciones: ['Todos QA'] },
  ],
  columnas: [
    { clave: 'nota', titulo: 'Comentarios propios', tipo: 'texto', total: false },
    { clave: 'saldo', titulo: 'Saldo', tipo: 'numero', total: true },
  ],
  formatos: ['CSV'], rangoMaximoDias: 30,
}

async function instalar(page: Page, baseURL?: string) {
  const vistas: unknown[] = []
  const escrituras: string[] = [], documentos: string[] = []
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', estado: 'A', principal: true }
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  await page.route('**/*', async route => {
    const r = route.request(), u = new URL(r.url()), path = u.pathname.replace('/api/v1', '')
    if (u.origin !== baseURL) return route.abort()
    if (r.resourceType() === 'document') documentos.push(u.pathname)
    if (path === '/auth/refresh' && r.method() === 'POST') return route.fulfill({ status: 204 })
    if (u.pathname === '/api/v1/reportes/CTA-01/vista' && r.method() === 'POST') {
      vistas.push(r.postDataJSON())
      return route.fulfill({ json: {
        items: [{ nota: 'Todos', saldo: 2345.67 }], totales: { saldo: 2345.67 }, total: 1, page: 1, pageSize: 25,
      } })
    }
    if (r.method() !== 'GET') { escrituras.push(r.method() + ' ' + path); return route.abort() }
    if (!u.pathname.startsWith('/api/')) return route.continue()
    const fixtures: Record<string, unknown> = {
      '/aprobaciones': { items: [], page: 1, pageSize: 100, total: 0, pendientesParaMi: 0, diasResaltar: 12 },
      '/institucion': { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' },
      '/auth/me': { idUsuario: 'qa', nombre: 'Operador QA', email: 'qa@example.invalid', roles: ['ADMIN'], permisos: ['org-exportar'], idOrganizacion: null, idAgencia: '001' },
      '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false, agenciaEsMatriz: true },
      '/reportes/ejecuciones': {
        items: [{
          idEjecucion: 1, codigo: reporte.codigo, usuarioId: 7, idAgencia: '001', fechaUtc: '2026-12-10T14:05:00Z',
          filtros: JSON.stringify({ cuenta: 'Prueba ñ', estado: 'Todos QA' }), filas: 12, formato: 'Vista', resultado: 'Exitoso',
        }],
        total: 1, page: 1, pageSize: 25,
      },
      '/reportes': [{ ...reporte, codigo: 'QA001', nombre: 'A inicial' }, reporte],
    }
    if (Object.hasOwn(fixtures, path)) return route.fulfill({ json: fixtures[path] })
    if (path.startsWith('/catalogos/')) return route.fulfill({ json: [] })
    return route.fulfill({ status: 404, json: {} })
  })
  return { escrituras, documentos, vistas }
}

test('Reportes · catálogo, selección, filtro, validación y vista sin recarga', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
  const control = await instalar(page, baseURL)
  await page.goto('/reportes', { timeout: 150_000 })
  await page.getByRole('link', { name: /Informe propio ñ/ }).click()
  await expect(page).toHaveURL(/[/]reportes[/]CTA-01$/)
  await expect(page.getByRole('heading', { name: reporte.nombre, exact: true })).toBeVisible()
  const texto = page.locator('#rep-filtro-cuenta')
  const estado = page.locator('#rep-filtro-estado')
  await expect(estado.getByRole('option', { name: 'Todos QA', exact: true })).toHaveCount(1)
  await estado.selectOption({ value: 'Todos QA' })
  await expect(estado).toHaveValue('Todos QA')
  await page.getByRole('button', { name: 'Generar vista previa' }).click()
  await expect(page.getByRole('alert')).toHaveText('Este campo es obligatorio.')
  await expect(estado).toHaveValue('Todos QA')
  await switchLanguage(page, 'en')
  await expect(page.getByRole('alert')).toHaveText('This field is required.')
  await expect(estado).toHaveValue('Todos QA')
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeVisible()
  await texto.fill('  Prueba ñ  ')
  await page.getByRole('button', { name: 'Generate preview' }).click()
  for (const idioma of ['en', 'es', 'en', 'es'] as const) {
    if (await page.locator('html').getAttribute('lang') !== idioma) await switchLanguage(page, idioma)
    const en = idioma === 'en'
    await expect(page.locator('h1')).toHaveText(en ? 'Reports' : 'Reportes')
    await expect(page.locator('nav[aria-label] a[aria-current="page"][href="/reportes/CTA-01"]')).toContainText(reporte.nombre)
    await expect(page.locator('label[for="rep-filtro-cuenta"]')).toContainText(en ? 'Account' : 'Cuenta')
    await expect(texto).toHaveValue('  Prueba ñ  ')
    await expect(estado).toHaveValue('Todos QA')
    const tabla = page.getByRole('table', { name: (en ? 'Preview of ' : 'Vista previa de ') + reporte.nombre })
    await expect(tabla.getByRole('cell', { name: 'Todos', exact: true })).toBeVisible()
    await expect(tabla.getByRole('columnheader', { name: 'Comentarios propios' })).toBeVisible()
    await expect(tabla.getByRole('columnheader', { name: en ? 'Balance' : 'Saldo' })).toBeVisible()
    await expect(tabla.locator('tfoot')).toContainText(en ? 'Totals' : 'Totales')
    await expect(tabla.locator('tbody')).toContainText((2345.67).toLocaleString(en ? 'en-US' : 'es-EC'))
  }
  expect(control.documentos).toEqual(['/reportes'])
  expect(control.vistas).toEqual([{ filtros: { cuenta: 'Prueba ñ', estado: 'Todos QA' }, page: 1, pageSize: 25 }])
  expect(control.escrituras).toEqual([])
})

test('Historial de reportes conserva filtros, fechas y resultados al alternar idioma', async ({ page, baseURL }) => {
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
  const control = await instalar(page, baseURL)
  await page.goto('/reportes/historial')
  const codigo = page.locator('#historial-reporte')
  const desde = page.locator('#historial-desde')
  const hasta = page.locator('#historial-hasta')
  await codigo.selectOption({ value: reporte.codigo })
  await desde.fill('2026-12-01')
  await hasta.fill('2026-12-11')
  for (const idioma of ['es', 'en', 'es'] as const) {
    if (await page.locator('html').getAttribute('lang') !== idioma) await switchLanguage(page, idioma)
    const en = idioma === 'en'
    await expect(page.getByRole('heading', { name: en ? 'Report history' : 'Historial de reportes' })).toBeVisible()
    await expect(codigo).toHaveValue('CTA-01')
    await expect(desde).toHaveValue('2026-12-01')
    await expect(hasta).toHaveValue('2026-12-11')
    const fila = page.getByRole('row').filter({ hasText: 'Informe propio ñ' })
    await expect(fila).toContainText('Prueba ñ')
    await expect(fila).toContainText('Todos QA')
    await expect(fila).toContainText(en ? 'Successful' : 'Exitoso')
    await expect(fila).toContainText(en ? 'Preview' : 'Vista previa')
  }
  expect(control.documentos).toEqual(['/reportes/historial'])
  expect(control.escrituras).toEqual([])
  expect(control.vistas).toEqual([])
})

for (const accion of ['Aprobar', 'Rechazar']) test('SEG-I07 · decisión independiente · ' + accion, async ({ page, baseURL, browser }) => {
  test.setTimeout(120000)
  await instalar(page, baseURL)
  const cuerpos: unknown[] = []
  await page.route('**/reportes/CTA-01/exportacion**', route => {
    cuerpos.push(route.request().postDataJSON())
    if (cuerpos.length === 1) return route.fulfill({ status: 202, json: { idSolicitud: 31, estado: 'Pendiente', requiereAprobacion: true } })
    return route.fulfill({ contentType: 'text/csv', headers: { 'Content-Disposition': 'attachment; filename="reporte.csv"' }, body: 'SEG-qa\n1' })
  })
  let estado = 'Pendiente'
  const detalle = () => ({
    idSolicitud: 31, estado, codigoTransaccion: 'SEG-EXPORTAR', tipoObjetivo: 'Exportacion',
    idObjetivo: 'CTA-01', idAgencia: '001', fechaSolicitud: new Date().toISOString(), fechaResolucion: new Date().toISOString(),
    solicitante: { sujeto: 'qa', nombre: null, idInterno: 7 }, resolutor: { sujeto: 'otro', nombre: null, idInterno: 8 },
    comentario: null, codigoError: null, puedeAprobar: estado === 'Pendiente', puedeRechazar: estado === 'Pendiente', puedeCancelar: false,
    antes: {}, despues: { recurso: 'CTA-01', formato: 'CSV' }, eventos: [],
  })
  await page.route('**/api/v1/aprobaciones/31', route => route.fulfill({ json: detalle() }))
  await page.goto('/reportes/CTA-01')
  await page.locator('#rep-filtro-cuenta').fill('501')
  await page.getByRole('button', { name: 'Exportar CSV' }).click()
  const aviso = page.getByRole('dialog', { name: 'La exportación requiere autorización' })
  await expect(aviso).toContainText('Por el volumen de datos')
  await expect(aviso).toContainText('Solicitud de exportación #31')
  await expect(aviso).toContainText('Pendiente')
  const enlace = aviso.getByRole('link', { name: /Consultar Aprobaciones/ })
  await expect(enlace).toHaveAttribute('href', '/aprobaciones/31')
  await expect(enlace).toHaveAttribute('target', '_blank')
  await revisarPanel(page, 'autorizacion')
  await aviso.getByRole('button', { name: 'Entendido' }).click()
  await expect(aviso).toHaveCount(0)
  const seguimiento = page.getByRole('status').filter({ hasText: '#31' })
  await expect(seguimiento).toContainText('Pendiente')
  await seguimiento.getByRole('button').click()
  await page.keyboard.press('Escape')
  await expect(aviso).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Exportar CSV' })).toBeDisabled()
  await page.getByRole('button', { name: 'Actualizar estado' }).click()
  await expect(seguimiento).toContainText('Pendiente')
  expect(cuerpos).toHaveLength(1)
  await revisarPanel(page, 'reportes')
  const revisor = await browser.newPage({ baseURL, viewport: page.viewportSize(), colorScheme: test.info().project.use.colorScheme })
  try {
    await instalar(revisor, baseURL)
    let idUsuario = 'qa'
    await revisor.route('**/aprobaciones/accesos', route => route.fulfill({ json: { puedeVer: true, puedeSolicitar: false, pendientesParaMi: 1, diasResaltar: 12 } }))
    await revisor.route('**/auth/me', route => route.fulfill({ json: {
      idUsuario, nombre: 'Revisor QA', email: 'qa@example.invalid', roles: ['ADMIN'],
      permisos: ['seg-exportar-aprobar'], idOrganizacion: null, idAgencia: '001',
    } }))
    await revisor.route('**/api/v1/aprobaciones/31', route => route.fulfill({ json: detalle() }))
    const resultado = accion === 'Aprobar' ? 'Ejecutada' : 'Rechazada'
    await revisor.route('**/api/v1/aprobaciones/31/' + accion.toLowerCase(), route => {
      expect(route.request().method()).toBe('POST')
      if (accion === 'Rechazar') expect(route.request().postDataJSON()).toEqual({ comentario: 'Filtros incorrectos' })
      estado = resultado
      return route.fulfill({ json: { idSolicitud: 31, estado } })
    })
    await revisor.goto('/aprobaciones/31')
    const main = revisor.getByRole('main')
    await expect(main.locator('header').getByText('Pendiente')).toBeVisible()
    await expect(main.getByRole('button', { name: /^(Aprobar|Rechazar)$/ })).toHaveCount(0)
    idUsuario = 'otro'
    await revisor.reload()
    await main.getByRole('button', { name: accion, exact: true }).click()
    const dialogo = revisor.getByRole('dialog')
    if (accion === 'Rechazar') await dialogo.locator('#comentario-aprobacion').fill('Filtros incorrectos')
    await dialogo.getByRole('button', { name: accion, exact: true }).click()
    await expect(main.locator('header').getByText(resultado)).toBeVisible()
  } finally {
    await revisor.close()
  }
  if (accion === 'Aprobar') {
    estado = 'Aprobada'
    await page.getByRole('button', { name: 'Actualizar estado' }).click()
    await expect(seguimiento).toContainText('Aprobada')
    await seguimiento.getByRole('button').click()
    const aprobada = page.getByRole('dialog', { name: 'Exportación aprobada' })
    await aprobada.getByRole('button', { name: 'Cerrar' }).click()
    await expect(aprobada).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Descargar archivo autorizado' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Exportar CSV' })).toBeDisabled()
    expect(cuerpos).toHaveLength(1)
    estado = 'Ejecutada'
  }
  await page.getByRole('button', { name: 'Actualizar estado' }).click()
  if (accion === 'Rechazar') {
    await expect(seguimiento).toContainText('Rechazada')
    await expect(page.getByRole('button', { name: 'Descargar archivo autorizado' })).toHaveCount(0)
    expect(cuerpos).toHaveLength(1)
    return
  }
  const descarga = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Descargar archivo autorizado' }).click()
  const archivo = await descarga
  expect(await (await import('node:fs/promises')).readFile(await archivo.path(), 'utf8')).toBe('SEG-qa\n1')
  await expect(page.getByText('Archivo recibido')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Descargar archivo autorizado' })).toHaveCount(0)
  expect(cuerpos).toEqual([cuerpos[0], cuerpos[0]])
})

test('SEG-I07 · una exportación limitada no se reenvía sola', async ({ page, baseURL }) => {
  await instalar(page, baseURL)
  let envios = 0
  await page.route('**/reportes/CTA-01/exportacion**', route => {
    envios++
    return route.fulfill({ status: 429, contentType: 'application/problem+json', json: { code: 'EXPORTACION_FRECUENTE', traceId: 'qa-traza-1085' } })
  })
  await page.goto('/reportes/CTA-01')
  await page.locator('#rep-filtro-cuenta').fill('501')
  const exportar = page.getByRole('button', { name: 'Exportar CSV' })
  await exportar.click()
  await expect(page.getByText('qa-traza-1085')).toBeVisible()
  await expect(exportar).toBeEnabled()
  expect(envios).toBe(1)
})

function solicitudExportacion(estado: string) {
  return {
    idSolicitud: 145, estado, codigoTransaccion: 'SEG-EXPORTAR', tipoObjetivo: 'Exportacion',
    idObjetivo: 'qa', idAgencia: '001', fechaSolicitud: new Date().toISOString(),
    fechaResolucion: estado === 'Ejecutada' ? new Date().toISOString() : null,
    solicitante: { sujeto: 'qa', nombre: null, idInterno: 7 }, resolutor: null, comentario: null,
    codigoError: null, puedeAprobar: false, puedeRechazar: false, puedeCancelar: false,
  }
}

test('SEG-I07 · recupera el seguimiento sin repetir una entrega de estado desconocido', async ({ page, browser, baseURL }) => {
  test.setTimeout(120000)
  let envios = 0
  let estado = 'Pendiente'
  async function sesion(p: Page) {
    await instalar(p, baseURL)
    await p.route('**/api/v1/aprobaciones?**', route => {
      expect(new URL(route.request().url()).searchParams.get('bandeja')).toBe('mias')
      const items = envios ? [solicitudExportacion(estado)] : []
      return route.fulfill({ json: { items, total: items.length, page: 1, pageSize: 100, pendientesParaMi: 0, diasResaltar: 12 } })
    })
    await p.route('**/api/v1/aprobaciones/145', route => route.fulfill({ json: {
      ...solicitudExportacion(estado), antes: {}, despues: { recurso: 'CTA-01', formato: 'CSV' }, eventos: [],
    } }))
    await p.route('**/reportes/CTA-01/exportacion**', route => {
      envios++
      return route.fulfill({ status: 202, json: { idSolicitud: 145, estado, requiereAprobacion: true } })
    })
    await p.goto('/reportes/CTA-01')
  }
  await sesion(page)
  await page.locator('#rep-filtro-cuenta').fill('filtro-qa-privado')
  await page.getByRole('button', { name: 'Exportar CSV' }).click()
  await page.getByRole('button', { name: 'Entendido' }).click()
  await page.getByRole('link', { name: /A inicial/ }).click()
  await expect(page.getByRole('heading', { name: 'A inicial' })).toBeVisible()
  await page.getByRole('link', { name: /Informe propio/ }).click()
  await expect(page.getByRole('link', { name: /Solicitud #145/ })).toBeVisible()
  estado = 'Ejecutada'
  await page.reload()
  await expect(page.getByText('Ejecutada', { exact: true })).toBeVisible()
  expect(JSON.stringify(await page.context().storageState({ indexedDB: true }))).not.toContain('filtro-qa-privado')
  expect(await page.evaluate(() => JSON.stringify(sessionStorage))).not.toContain('filtro-qa-privado')
  const nueva = await browser.newPage({ baseURL, viewport: page.viewportSize() })
  try {
    await sesion(nueva)
    await expect(nueva.getByRole('link', { name: /Solicitud #145/ })).toBeVisible()
    await expect(nueva.getByRole('button', { name: 'Exportar CSV' })).toBeDisabled()
    await expect(nueva.getByRole('button', { name: 'Descargar archivo autorizado' })).toHaveCount(0)
    await expect(nueva.getByText(/no indica si el archivo/)).toBeVisible()
    expect(envios).toBe(1)
  } finally {
    await nueva.close()
  }
})

for (const caso of ['vencimiento', 'otra solicitud', 'entrega interrumpida']) {
  test('SEG-I07 · descarga autorizada ante ' + caso, async ({ page, baseURL }) => {
    await instalar(page, baseURL)
    let envios = 0
    let consultas = 0
    await page.route('**/reportes/CTA-01/exportacion**', route => {
      envios++
      if (envios === 2 && caso === 'entrega interrumpida') {
        return route.fulfill({ status: 503, json: { code: 'NO_DISPONIBLE', traceId: 'qa-entrega-1085' } })
      }
      return route.fulfill({ status: 202, json: {
        idSolicitud: envios === 1 ? 145 : 146, estado: 'Pendiente', requiereAprobacion: true,
      } })
    })
    await page.route('**/api/v1/aprobaciones/145', route => {
      consultas++
      const edad = caso === 'vencimiento' && consultas > 1 ? 30 * 60_000 : 1000
      return route.fulfill({ json: {
        ...solicitudExportacion('Ejecutada'), fechaResolucion: new Date(Date.now() - edad).toISOString(),
        antes: {}, despues: { recurso: 'CTA-01', formato: 'CSV' }, eventos: [],
      } })
    })
    await page.goto('/reportes/CTA-01')
    await page.locator('#rep-filtro-cuenta').fill('501')
    await page.getByRole('button', { name: 'Exportar CSV' }).click()
    await page.getByRole('button', { name: 'Entendido' }).click()
    await page.getByRole('button', { name: 'Actualizar estado' }).click()
    const descargar = page.getByRole('button', { name: 'Descargar archivo autorizado' })
    await descargar.click()
    if (caso === 'vencimiento') await expect(page.getByText('Vencida', { exact: true })).toBeVisible()
    if (caso === 'otra solicitud') {
      const aviso = page.getByRole('dialog')
      await expect(aviso).toContainText('solicitud #145')
      await expect(aviso).toContainText('Solicitud de exportación #146')
    }
    if (caso === 'entrega interrumpida') {
      await expect(page.getByText('Entrega sin confirmar')).toBeVisible()
      await expect(page.getByText('qa-entrega-1085')).toBeVisible()
    }
    await expect(descargar).toHaveCount(0)
    expect(envios).toBe(caso === 'vencimiento' ? 1 : 2)
  })
}
