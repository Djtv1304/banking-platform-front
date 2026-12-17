import { expect, test, type Page } from '@playwright/test'

async function prepararUsuarios(page: Page, cajero = false) {
  const agencia = { idAgencia: '001', codigo: 'MATRIZ', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Guayas', ciudad: 'Guayaquil', estado: 'A', principal: true }
  const sucursal = { ...agencia, idAgencia: '002', codigo: 'SUR', nombre: 'Sucursal QA', tipoAgencia: 'Sucursal', principal: false }
  let usuario = {
    idUsuario: 30, username: 'andrea.qa', nombres: 'Andrea', apellidos: 'QA', email: 'andrea@e104.invalid',
    rol: cajero ? 'CAJERO' : 'CONTADOR', roles: [cajero ? 'CAJERO' : 'CONTADOR'], estado: 'Activo', idAgencia: '001', vinculado: true,
    fechaCreacion: '2026-11-09T04:26:40.093000', cedula: '1724016660', ultimoAcceso: null,
    estadoInvitacion: null, bloqueo: null,
  }
  const escrituras: string[] = []
  const control = { permitir: false, error: '' }
  let asignaciones = { idUsuario: 30, idAgenciaPrincipal: '001', agencias: [agencia], version: 1 }
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname.replace('/api/v1', '')
    const metodo = request.method()
    if (!['GET', 'HEAD'].includes(metodo) && !['/auth/refresh', '/usuarios/busqueda'].includes(path)) {
      escrituras.push(path)
      if (!control.permitir) return route.fulfill({ status: 405 })
      if (path === '/usuarios/30' && metodo === 'PATCH') {
        if (control.error) return route.fulfill({ status: control.error === 'SIN_PERMISO' ? 403 : 409, json: { code: control.error, detail: 'Detalle externo propio ñ' } })
        usuario = { ...usuario, ...request.postDataJSON() }
        return route.fulfill({ json: usuario })
      }
      if (path === '/usuarios/30/agencia' && metodo === 'PUT') {
        usuario = { ...usuario, idAgencia: (request.postDataJSON() as { idAgencia: string }).idAgencia }
        return route.fulfill({ json: usuario })
      }
      if (path === '/usuarios/30/roles' && metodo === 'PUT') {
        return route.fulfill({ status: 202, json: { idSolicitud: 42, estado: 'Pendiente', requiereAprobacion: true } })
      }
      if (path === '/usuarios/30/agencias' && metodo === 'PUT') {
        const datos = request.postDataJSON() as { idAgencias: string[]; idAgenciaPrincipal: string | null }
        asignaciones = { idUsuario: 30, idAgenciaPrincipal: datos.idAgenciaPrincipal ?? '001', agencias: [agencia, sucursal].filter(a => datos.idAgencias.includes(a.idAgencia)), version: asignaciones.version + 1 }
        return route.fulfill({ json: asignaciones })
      }
      return route.fulfill({ status: 405 })
    }
    if (path.startsWith('/auditoria/objetivos/')) return route.fulfill({ json: { items: [], page: 1, pageSize: 20, total: 0 } })
    switch (path) {
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'user_e104', nombre: 'Admin QA', email: 'admin@e104.invalid', idOrganizacion: null, idAgencia: '001', roles: ['ADMIN'], permisos: ['usuariosEditar'] } })
      case '/auth/refresh': return route.fulfill({ status: 204 })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia, sucursal], requiereSeleccionAgencia: false, alcanceGlobal: true } })
      case '/catalogos/agencias': return route.fulfill({ json: [agencia, sucursal] })
      case '/usuarios/busqueda': return route.fulfill({ json: { items: [usuario], page: 1, pageSize: 20, total: 1 } })
      case '/usuarios/30': return route.fulfill({ json: usuario })
      case '/usuarios/30/agencias': return route.fulfill({ json: asignaciones })
      case '/aprobaciones/42': return route.fulfill({ json: {
        idSolicitud: 42, codigoTransaccion: 'CAMBIO_ROL', tipoObjetivo: 'Usuario', idObjetivo: '30', idAgencia: '001',
        estado: 'Rechazada', fechaSolicitud: '2026-11-09T04:26:40Z',
        solicitante: { sujeto: 'qa', nombre: 'Admin QA', idInterno: 29 }, resolutor: null,
        fechaResolucion: null, comentario: null, codigoError: null,
        puedeAprobar: false, puedeRechazar: false, puedeCancelar: false, antes: {}, despues: {}, eventos: [],
      } })
      default: return route.fulfill({ status: 404, json: { detail: 'Ruta ajena al escenario' } })
    }
  })
  return { escrituras, control }
}

test('Usuarios conserva filtros y borrador al cambiar idioma', async ({ page }) => {
  const { escrituras } = await prepararUsuarios(page)
  await page.goto('/usuarios')
  await expect(page.getByRole('heading', { name: 'Usuarios del sistema' })).toBeVisible()
  await page.getByLabel('Buscar', { exact: true }).fill('Andrea')
  await expect(page.getByRole('link', { name: 'andrea.qa' })).toBeVisible()
  const documento = await page.evaluateHandle(() => document)
  await page.getByRole('button', { name: 'Idioma' }).click()
  await page.getByRole('menuitemradio', { name: /English/ }).click()
  await expect(page.getByRole('heading', { name: 'System users' })).toBeVisible()
  await expect(page.getByLabel('Search', { exact: true })).toHaveValue('Andrea')
  await page.getByRole('link', { name: 'andrea.qa' }).click()
  await expect(page.getByRole('heading', { name: 'Andrea QA' })).toBeVisible()
  await page.getByRole('button', { name: 'Block', exact: true }).click()
  const dialogo = page.getByRole('dialog')
  await expect(dialogo).toBeVisible()
  await dialogo.getByLabel('Reason').fill('Borrador exacto ñ 123')
  await dialogo.getByLabel('Notes (optional)').fill('Nota propia')
  await dialogo.getByLabel('Reason').fill('')
  await dialogo.getByRole('button', { name: 'Lock user' }).click()
  await expect(dialogo.getByText('Enter the reason for locking.')).toBeVisible()
  await dialogo.getByLabel('Notes (optional)').fill('Nota propia ñ 123')
  await dialogo.getByRole('button', { name: 'Language' }).click()
  await page.getByRole('menuitemradio', { name: /Español/ }).click()
  await expect(dialogo.getByLabel('Motivo')).toHaveValue('')
  await expect(dialogo.getByLabel('Observaciones (opcional)')).toHaveValue('Nota propia ñ 123')
  await expect(dialogo.getByText('Escribe el motivo del bloqueo.')).toBeVisible()
  expect(await page.evaluate((doc) => doc === document, documento)).toBe(true)
  expect(escrituras).toEqual([])
})


test('Usuarios conserva alta y edición y localiza avisos de cambios simulados', async ({ page }, testInfo) => {
  const { escrituras, control } = await prepararUsuarios(page)
  await page.goto('/usuarios')
  await page.getByRole('button', { name: 'Nuevo usuario' }).click()
  const alta = page.getByRole('dialog')
  await alta.locator('#usuario-nombres').fill('Nombre exacto ñ')
  await alta.locator('#usuario-email').fill('borrador@e104.invalid')
  await alta.locator('#usuario-rol').selectOption('CONTADOR')
  await alta.locator('#usuario-agencia').selectOption('001')
  await alta.getByRole('button', { name: 'Idioma' }).click()
  await page.getByRole('menuitemradio', { name: /English/ }).click()
  await expect(alta.locator('#usuario-nombres')).toHaveValue('Nombre exacto ñ')
  await expect(alta.locator('#usuario-email')).toHaveValue('borrador@e104.invalid')
  await expect(alta.locator('#usuario-rol')).toHaveValue('CONTADOR')
  await testInfo.attach('alta-english', { body: await page.screenshot({ path: testInfo.outputPath('alta-english.png') }), contentType: 'image/png' })
  await alta.getByRole('button', { name: 'Language' }).click()
  await page.getByRole('menuitemradio', { name: /Español/ }).click()
  await expect(alta.locator('#usuario-nombres')).toHaveValue('Nombre exacto ñ')
  await expect(alta.locator('#usuario-email')).toHaveValue('borrador@e104.invalid')
  await alta.getByRole('button', { name: 'Cancelar' }).click()
  await page.getByRole('button', { name: 'Idioma' }).click()
  await page.getByRole('menuitemradio', { name: /English/ }).click()
  await expect(page.getByRole('heading', { name: 'System users' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('listado-english.png') })
  await page.getByRole('link', { name: 'andrea.qa' }).click()
  await page.getByRole('region', { name: 'Personal details' }).getByRole('button', { name: 'Edit' }).click()
  const editar = page.locator('form[aria-label="Edit personal details"]')
  await editar.locator('#editar-nombres').fill('Andrea borrador ñ')
  await page.getByRole('button', { name: 'Language' }).click()
  await page.getByRole('menuitemradio', { name: /Español/ }).click()
  await expect(page.locator('#editar-nombres')).toHaveValue('Andrea borrador ñ')
  await page.getByRole('button', { name: 'Idioma' }).click()
  await page.getByRole('menuitemradio', { name: /English/ }).click()
  control.permitir = true
  control.error = 'SIN_PERMISO'
  await editar.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('You do not have permission to make this change.')).toBeVisible()
  control.error = 'CODIGO_EXTERNO'
  await editar.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Detalle externo propio ñ')).toBeVisible()
  control.error = ''
  await editar.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Personal details saved.')).toBeVisible()
  const agencias = page.getByRole('region', { name: /^(Agency assignments|Asignaciones de agencias)$/ })
  await agencias.getByRole('checkbox', { name: /Sucursal QA/ }).check()
  await page.getByRole('button', { name: 'Language' }).click()
  await page.getByRole('menuitemradio', { name: /Español/ }).click()
  await expect(agencias.getByRole('checkbox', { name: /Sucursal QA/ })).toBeChecked()
  await agencias.getByRole('button', { name: 'Guardar asignaciones' }).click()
  await expect(page.getByText('Guardamos las asignaciones y la agencia principal.')).toBeVisible()
  const roles = page.getByRole('region', { name: 'Rol y agencia' })
  await roles.getByRole('button', { name: 'Cambiar', exact: true }).first().click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('checkbox', { name: /Auditor/i }).check()
  await dialogo.getByRole('button', { name: 'Idioma' }).click()
  await page.getByRole('menuitemradio', { name: /English/ }).click()
  await expect(dialogo.getByRole('checkbox', { name: /Auditor/i })).toBeChecked()
  await dialogo.getByRole('button', { name: 'Save roles' }).click()
  await expect(page.getByText(/Role request #42/)).toBeVisible()
  await page.getByRole('button', { name: 'Refresh request status' }).click()
  await expect(page.getByText(/The request was rejected/)).toBeVisible()
  await page.getByRole('button', { name: 'Language' }).click()
  await page.getByRole('menuitemradio', { name: /Español/ }).click()
  await expect(page.getByText(/La solicitud quedó rechazada/)).toBeVisible()
  expect(escrituras).toEqual(['/usuarios/30', '/usuarios/30', '/usuarios/30', '/usuarios/30/agencias', '/usuarios/30/roles'])
})


test('Cambio de agencia conserva la selección y el aviso simulado', async ({ page }) => {
  const { control, escrituras } = await prepararUsuarios(page, true)
  await page.goto('/usuarios/30')
  const roles = page.getByRole('region', { name: 'Rol y agencia' })
  await roles.getByRole('listitem').filter({ hasText: 'Agencia principal' }).getByRole('button', { name: 'Cambiar' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Agencia', { exact: true }).selectOption('002')
  await dialogo.getByRole('button', { name: 'Idioma' }).click()
  await page.getByRole('menuitemradio', { name: /English/ }).click()
  await expect(dialogo.getByLabel('Branch', { exact: true })).toHaveValue('002')
  control.permitir = true
  await dialogo.getByRole('button', { name: 'Save branch' }).click()
  await expect(dialogo).toBeHidden()
  const aviso = page.getByRole('status').filter({ hasText: 'Andrea QA' })
  await expect(aviso).toContainText(/Andrea QA.*Sucursal QA/)
  await page.getByRole('button', { name: 'Language' }).click()
  await page.getByRole('menuitemradio', { name: /Español/ }).click()
  await expect(aviso).toContainText('Andrea QA ahora opera en la agencia')
  expect(escrituras).toEqual(['/usuarios/30/agencia'])
})
