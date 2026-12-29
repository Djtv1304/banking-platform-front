import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC', actionTimeout: 10_000, serviceWorkers: 'block' })
const evento = { id: 42, idEvento: 'QA-42', codigoEvento: 'QA_EVENTO_PERSONAL', modulo: 'QA_MODULO', severidad: 'Informativo', fechaHoraUtc: '2026-12-15T15:00:00Z', fechaHoraLocal: '2026-12-15T10:00:00', usuario: 9, nombreUsuario: 'Guardar personalizado', agencia: '001', canal: 'Canal propio', origen: '192.0.2.1', resultado: 'Exitoso', tipoObjetivo: 'cliente', idObjetivo: '007', correlacion: 'QA-TRAZA-007', descripcion: 'Estado personalizado ñ 007', formatoAnterior: false }
const alerta = { idAlerta: 12, codigoRegla: 'QA_REGLA', nombreRegla: 'Regla personalizada ñ', valorGrupo: 'Grupo propio ñ', inicioVentanaUtc: '2026-12-15T15:00:00Z', finVentanaUtc: '2026-12-15T15:30:00Z', primerEventoId: 42, ultimoEventoId: 42, cantidadEventos: 1, estado: 'Nueva', revisadaPor: null, nombreRevisor: null, notaRevision: null, fechaCreacionUtc: '2026-12-15T15:30:00Z', fechaRevisionUtc: null }
const regla = { codigo: 'QA_REGLA', nombre: 'Regla personalizada ñ', descripcion: 'Descripción propia ñ', codigoEvento: 'QA_EVENTO_PERSONAL', filtroResultado: null, filtroTexto: null, cantidadMinima: 5, ventanaMinutos: 30, agruparPor: 'Usuario', estado: 'A', fechaActualizacionUtc: '2026-12-15T15:00:00Z' }
async function instalar(page: Page, baseURL?: string, exportar = false) {
  const escrituras: string[] = [], busquedas: Record<string, unknown>[] = [], documentos: string[] = []
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', estado: 'A', principal: true }
  const opciones = { agencias: [{ codigo: '001', nombre: 'Agencia personalizada' }], modulos: ['QA_MODULO'], codigosEvento: ['QA_EVENTO_PERSONAL'], tiposObjetivo: [{ codigo: 'cliente', nombre: 'Tipo personalizado' }], canales: ['Canal propio'], idsObjetivo: ['007'], correlaciones: ['QA-TRAZA-007'], limite: 100 }
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  await page.route('**/*', async route => {
    const r = route.request(), u = new URL(r.url()), path = u.pathname.replace('/api/v1', '')
    if (u.origin !== baseURL) return route.abort()
    if (r.resourceType() === 'document') documentos.push(u.pathname)
    if (path === '/auth/refresh' && r.method() === 'POST') return route.fulfill({ status: 204 })
    // Consultas POST respondidas en memoria; ninguna alcanza al backend ni registra auditoría real.
    if (r.method() === 'POST' && path === '/auditoria/eventos/opciones') return route.fulfill({ json: opciones })
    if (r.method() === 'POST' && path === '/auditoria/eventos/busqueda') { busquedas.push(r.postDataJSON()); return route.fulfill({ json: { items: [evento], total: 1, page: 1, pageSize: 25 } }) }
    if (r.method() !== 'GET') { escrituras.push(r.method() + ' ' + path); return route.abort() }
    if (!u.pathname.startsWith('/api/')) return route.continue()
    const fixtures: Record<string, unknown> = {
      '/institucion': { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' },
      '/auth/me': { idUsuario: 'qa', nombre: 'Operador QA', email: 'qa@example.invalid', roles: ['ADMIN'], permisos: exportar ? ['org-exportar'] : ['organizacion-exportar'], idOrganizacion: null, idAgencia: '001' },
      '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false, agenciaEsMatriz: true },
      '/auditoria/eventos/42': { ...evento, cambios: { antes: { nombre: 'Nombre original ñ' }, despues: { nombre: 'Nombre propio ñ' } }, aprobacion: null, relacionados: [] },
      '/auditoria/tipos-evento': [],
      '/auditoria/verificaciones': { items: [{ idVerificacion: 1, secuenciaDesde: 1, secuenciaHasta: 42, resultado: 'Integra', primeraRota: null, ejecutadaPor: null, fechaUtc: '2026-12-15T15:00:00Z' }], total: 1, page: 1, pageSize: 20 },
      '/auditoria/alertas': { items: [alerta], total: 1, nuevas: 1, page: 1, pageSize: 15 },
      '/auditoria/alertas/12': { ...alerta, eventos: [evento] }, '/auditoria/reglas-alerta': [regla],
    }
    if (Object.hasOwn(fixtures, path)) return route.fulfill({ json: fixtures[path] })
    if (path.startsWith('/catalogos/')) return route.fulfill({ json: [] })
    return route.fulfill({ status: 404, json: {} })
  })
  return { escrituras, busquedas, documentos }
}

test('Auditoría · filtros, validación, consulta y detalle sin recarga', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
  const control = await instalar(page, baseURL)
  await page.goto('/auditoria', { timeout: 150_000 })
  await page.locator('#aud-desde').fill('')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('Indica la fecha de inicio.')
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Audit log', exact: true })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveText('Enter the start date.')
  await switchLanguage(page, 'es')
  await page.locator('#aud-desde').fill('2026-12-15')
  await page.locator('#aud-hasta').fill('2026-12-16')
  await page.locator('#aud-origen').fill('192.0.2.1')
  await page.locator('#aud-correlacion').fill('QA-TRAZA-007')
  await page.locator('#aud-resultado').selectOption('Exitoso')
  for (const idioma of ['en', 'es'] as const) {
    await switchLanguage(page, idioma)
    await expect(page.locator('#aud-desde')).toHaveValue('2026-12-15')
    await expect(page.locator('#aud-hasta')).toHaveValue('2026-12-16')
    await expect(page.locator('#aud-origen')).toHaveValue('192.0.2.1')
    await expect(page.locator('#aud-correlacion')).toHaveValue('QA-TRAZA-007')
    await expect(page.locator('#aud-resultado')).toHaveValue('Exitoso')
  }
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  const enlace = page.locator('a[href="/auditoria/eventos/42"]')
  await expect(enlace).toBeVisible()
  expect(control.busquedas.at(-1)).toMatchObject({ desde: '2026-12-15', hasta: '2026-12-16', origen: '192.0.2.1', correlacion: 'QA-TRAZA-007', resultado: 'Exitoso' })
  await switchLanguage(page, 'en')
  await expect(page.getByRole('cell', { name: 'Estado personalizado ñ 007', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Guardar personalizado', exact: true })).toBeVisible()
  await enlace.click()
  await expect(page.getByRole('link', { name: 'Back to audit log', exact: true })).toBeVisible()
  for (const idioma of ['es', 'en', 'es'] as const) {
    await switchLanguage(page, idioma)
    await expect(page.locator('h2[title="QA_EVENTO_PERSONAL"]')).toBeVisible()
    await expect(page.getByText('Estado personalizado ñ 007', { exact: true })).toBeVisible()
    await expect(page.getByText('Nombre propio ñ', { exact: true })).toBeVisible()
  }
  expect(control.escrituras).toEqual([])
  expect(control.documentos).toEqual(['/auditoria'])
})

test('Auditoría integridad · fechas, validación y listado sin ejecutar verificación', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
  const control = await instalar(page, baseURL)
  await page.goto('/auditoria/integridad', { timeout: 150_000 })
  await page.locator('#int-desde').fill('2026-12-16')
  await page.locator('#int-hasta').fill('2026-12-15')
  for (const idioma of ['en', 'es'] as const) {
    await switchLanguage(page, idioma)
    await expect(page.getByRole('heading', { name: idioma === 'en' ? 'Audit log integrity' : 'Integridad de la bitácora', exact: true })).toBeVisible()
    await expect(page.getByRole('alert')).toHaveText(idioma === 'en' ? 'Enter a valid range. The end date cannot be earlier than the start date.' : 'Indica un rango válido: la fecha de fin no puede ser anterior a la de inicio.')
    await expect(page.locator('#int-desde')).toHaveValue('2026-12-16')
    await expect(page.locator('#int-hasta')).toHaveValue('2026-12-15')
  }
  await page.locator('#int-hasta').fill('2026-12-17')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Verificar ahora', exact: true })).toBeEnabled()
  await expect(page.getByRole('cell', { name: '1–42', exact: true })).toBeVisible()
  expect(control.escrituras).toEqual([])
  expect(control.documentos).toEqual(['/auditoria/integridad'])
})

test('Auditoría alertas · nota, regla y filtro conservados con diálogos abiertos', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
  const control = await instalar(page, baseURL)
  await page.goto('/auditoria/alertas', { timeout: 150_000 })
  await page.locator('#alertas-estado').selectOption('Nueva')
  await page.getByRole('button', { name: 'Revisar', exact: true }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('button', { name: 'Marcar como revisada', exact: true }).click()
  await expect(dialogo.getByRole('alert')).toHaveText('Escribe el motivo.')
  await switchLanguage(page, 'en')
  await expect(dialogo.getByRole('textbox', { name: 'Review note', exact: true })).toBeVisible()
  await expect(dialogo.getByRole('alert')).toHaveText('Enter the reason.')
  const borrador = '  Nota propia ñ 007  '
  await dialogo.getByRole('textbox').fill(borrador)
  for (const idioma of ['es', 'en', 'es'] as const) {
    await switchLanguage(page, idioma)
    await expect(dialogo.getByRole('textbox')).toHaveValue(borrador)
    // Fondo oculto por el portal: inspección del valor sin interacción con el fondo.
    await expect(page.locator('#alertas-estado')).toHaveValue('Nueva')
  }
  await dialogo.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await page.getByRole('button', { name: 'Editar', exact: true }).click()
  await page.locator('#regla-cantidadMinima').fill('7')
  await page.locator('#regla-ventanaMinutos').fill('45')
  await page.locator('#regla-agruparPor').selectOption('IP')
  await page.locator('#regla-estado').selectOption('I')
  for (const idioma of ['en', 'es'] as const) {
    await switchLanguage(page, idioma)
    await expect(dialogo).toHaveAccessibleName(idioma === 'en' ? 'Edit rule QA_REGLA' : 'Editar regla QA_REGLA')
    await expect(page.locator('#regla-cantidadMinima')).toHaveValue('7')
    await expect(page.locator('#regla-ventanaMinutos')).toHaveValue('45')
    await expect(page.locator('#regla-agruparPor')).toHaveValue('IP')
    await expect(page.locator('#regla-estado')).toHaveValue('I')
  }
  await dialogo.getByRole('button', { name: 'Cancelar', exact: true }).click()
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Security alerts', exact: true })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Grupo propio ñ', exact: true })).toBeVisible()
  await expect(page.locator('#alertas-estado')).toHaveValue('Nueva')
  await switchLanguage(page, 'es')
  expect(control.escrituras).toEqual([])
  expect(control.documentos).toEqual(['/auditoria/alertas'])
})

for (const conflicto of [false, true]) {
  test('SEG-I07 · recupera bitácora por ID y ' + (conflicto ? 'revalida el conflicto' : 'guarda el corte una sola vez'), async ({ page, browser, baseURL }) => {
    test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
    let solicitudes = 0
    let estado = 'disponible'
    let descargas = 0
    const csv = 'evento,fecha\r\nSEG-QA-145'
    async function sesion(p: Page) {
      const api = await instalar(p, baseURL, true)
      await p.route('**/api/v1/auditoria/eventos/exportacion', route => {
        solicitudes++
        return route.fulfill({ status: 202, json: { idSolicitud: 145, estado: 'Pendiente', requiereAprobacion: true } })
      })
      const solicitud = {
        idSolicitud: 145, estado: 'Ejecutada', codigoTransaccion: 'SEG-EXPORTAR', tipoObjetivo: 'Exportacion',
        idObjetivo: 'qa', idAgencia: '001', fechaSolicitud: new Date().toISOString(), fechaResolucion: new Date().toISOString(),
        solicitante: { sujeto: 'qa', nombre: null, idInterno: 7 }, resolutor: null, comentario: null,
        codigoError: null, puedeAprobar: false, puedeRechazar: false, puedeCancelar: false,
      }
      await p.route('**/api/v1/aprobaciones?**', route => route.fulfill({ json: {
        items: conflicto || solicitudes ? [solicitud] : [], total: Number(conflicto || solicitudes > 0), page: 1, pageSize: 100, pendientesParaMi: 0, diasResaltar: 12,
      } }))
      await p.route('**/api/v1/aprobaciones/145', route => route.fulfill({ json: {
        ...solicitud, antes: {}, despues: { recurso: 'bitacora-auditoria', formato: 'CSV', filas: 1250 }, eventos: [],
      } }))
      const ruta = '**/api/v1/auditoria/eventos/exportacion/145'
      await p.route(ruta, route => route.fulfill({ json: {
        idSolicitud: 145, estado, venceEn: new Date(Date.now() + 60000).toISOString(),
      } }))
      await p.route(ruta + '/descarga', route => {
        expect(route.request().method()).toBe('POST')
        expect(route.request().postData()).toBeNull()
        descargas++
        estado = 'consumida'
        if (conflicto) return route.fulfill({ status: 409, contentType: 'application/problem+json',
          json: { code: 'EXPORTACION_CONSUMIDA', traceId: 'qa-conflicto-1085' } })
        return route.fulfill({ body: csv, contentType: 'text/csv', headers: { 'Content-Disposition': 'attachment; filename="corte.csv"' } })
      })
      return api
    }
    const api = await sesion(page)
    await page.goto('/auditoria')
    const boton = page.getByRole('button', { name: 'Descargar archivo autorizado' })
    if (conflicto) {
      await expect(boton).toBeVisible()
      await page.reload()
    } else {
      await page.locator('#aud-desde').fill('2026-12-15')
      await page.locator('#aud-hasta').fill('2026-12-16')
      await page.getByRole('button', { name: 'Buscar', exact: true }).click()
      await page.getByRole('button', { name: 'Exportar CSV' }).click()
      await expect(page.getByRole('dialog')).toContainText('#145')
      await page.keyboard.press('Escape')
      await page.getByRole('button', { name: 'Actualizar estado' }).click()
    }
    await expect(page.getByText('1250 filas')).toBeVisible()
    await page.getByRole('button', { name: 'Cerrar seguimiento' }).click()
    await expect(boton).toBeHidden()
    await page.getByRole('button', { name: 'Reabrir seguimiento' }).click()
    await expect(boton).toBeVisible()
    for (const [codigo, texto] of [['vencida', 'Vencida'], ['incompatible', 'Incompatible'], ['contenido_no_reproducible', 'Contenido no reproducible']]) {
      estado = codigo
      await page.getByRole('button', { name: 'Actualizar archivo' }).click()
      await expect(page.getByText(texto, { exact: true })).toBeVisible()
      await expect(boton).toHaveCount(0)
    }
    estado = 'disponible'
    await page.getByRole('button', { name: 'Actualizar archivo' }).click()
    if (conflicto) {
      await boton.click()
      await expect(page.getByText('qa-conflicto-1085')).toBeVisible()
    } else {
      const nueva = await browser.newPage({ baseURL, viewport: page.viewportSize() })
      const segunda = await sesion(nueva)
      await nueva.goto('/auditoria')
      const [archivo] = await Promise.all([nueva.waitForEvent('download'), nueva.getByRole('button', { name: 'Descargar archivo autorizado' }).click()])
      expect(archivo.suggestedFilename()).toBe('corte.csv')
      expect(await readFile((await archivo.path())!, 'utf8')).toBe(csv)
      expect(segunda.escrituras).toEqual([])
      expect(segunda.busquedas).toEqual([])
      await nueva.close()
      await page.reload()
    }
    await expect(page.getByText('Consumida', { exact: true })).toBeVisible()
    await expect(boton).toHaveCount(0)
    expect(descargas).toBe(1)
    expect(solicitudes).toBe(conflicto ? 0 : 1)
    expect(api.escrituras).toEqual([])
  })
}
