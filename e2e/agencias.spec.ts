import { expect, test, type Browser, type Page } from '@playwright/test'

const agencias = '/api/v1/organizacion/agencias'
const catalogo = '/api/v1/catalogos/agencias'

async function ingresar(page: Page, usuario = 'solicitante', destino = '/organizacion/agencias') {
  await page.goto(`/api/v1/auth/login?usuario=${usuario}&return_to=${encodeURIComponent(destino)}`)
}

async function solicitarBaja(page: Page, codigo: string, conAviso = false) {
  await page.getByRole('button', { name: `Desactivar ${codigo}` }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Motivo').fill('Cierre temporal')
  if (conAviso) {
    const aviso = new Date(Date.now() - 10 * 86_400_000)
    await dialogo.getByLabel('Día').fill(String(aviso.getUTCDate()).padStart(2, '0'))
    await dialogo.getByLabel('Mes').selectOption(String(aviso.getUTCMonth() + 1).padStart(2, '0'))
    await dialogo.getByLabel('Año').fill(String(aviso.getUTCFullYear()))
  } else {
    await dialogo.getByLabel('La suspensión la dispuso el organismo de control').check()
  }
  await dialogo.getByRole('button', { name: 'Solicitar desactivación' }).click()
  return dialogo
}

test('el encabezado muestra agencia e ingreso anterior de la sesión', async ({ page }) => {
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: {
    idUsuario: 'user_fixture_perfil', nombre: 'Operador QA', email: 'operador@example.invalid',
    roles: ['ADMIN'], permisos: [], idOrganizacion: null, idAgencia: '001',
    nombreAgencia: 'Matriz QA', ultimaConexion: '2026-12-11T17:00:00Z',
  } }))
  await page.route('**/api/v1/auth/agencias', route => route.fulfill({ json: {
    idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [],
    agenciasPermitidas: [{ idAgencia: '001', codigo: 'Matriz QA', estado: 'A' }],
    requiereSeleccionAgencia: false,
  } }))
  await page.route(`**${catalogo}`, route => route.fulfill({ json: [] }))
  await ingresar(page)
  await expect(page.getByText('Operador QA', { exact: true })).toBeVisible()
  await expect(page.getByRole('banner').getByText(/(?:Agencia|Branch) Matriz QA/)).toBeVisible()
  await expect(page.getByText(/Último ingreso|Last sign-in/)).toBeVisible()
  await page.setViewportSize({ width: 480, height: 820 })
  await page.getByRole('button', { name: /Menú de usuario|User menu/ }).click()
  await expect(page.getByRole('menu').getByText(/Último ingreso|Last sign-in/)).toBeVisible()
})

test('Aprobaciones aplica el mismo filtro de estado al historial y su CSV', async ({ page }) => {
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { idUsuario: 'user_fixture_aprobaciones', nombre: 'Admin QA', email: 'admin@example.invalid', roles: ['ADMIN'], permisos: ['agencias:aprobar', 'org-exportar'], idOrganizacion: null, idAgencia: null } }))
  const solicitante = { sujeto: 'user_solicitante_qa', nombre: 'Solicitante QA', idInterno: 21 }
  const base = {
    codigoTransaccion: 'OPE-BAJA', tipoObjetivo: 'Agencia', idAgencia: '001', solicitante,
    fechaSolicitud: '2026-11-30T12:00:00Z', resolutor: null, fechaResolucion: null,
    comentario: null, codigoError: null, puedeAprobar: false, puedeRechazar: false, puedeCancelar: false,
  }
  const historial = [
    { ...base, idSolicitud: 79, idObjetivo: '001', estado: 'Rechazada' },
    { ...base, idSolicitud: 80, idObjetivo: '002', estado: 'Ejecutada' },
  ]
  await page.route(/\/api\/v1\/aprobaciones(?:\?.*)?$/, route => {
    const url = new URL(route.request().url())
    const estado = url.searchParams.get('estado')
    if (url.searchParams.get('formato') === 'csv') {
      expect(url.searchParams.get('bandeja')).toBe('resueltas')
      expect(estado).toBe('Rechazada')
      return route.fulfill({ contentType: 'text/csv; charset=utf-8', body: 'idSolicitud,estado\n79,Rechazada\n' })
    }
    const items = url.searchParams.get('bandeja') === 'resueltas' ? historial.filter(fila => !estado || fila.estado === estado) : []
    return route.fulfill({ json: { items, total: items.length, page: 1, pageSize: 20, pendientesParaMi: 2, diasResaltar: 12 } })
  })
  await ingresar(page, 'solicitante', '/aprobaciones')
  await page.getByRole('button', { name: 'Resueltas' }).click()
  await expect(page.getByRole('link', { name: '#80' })).toBeVisible()
  await page.getByLabel('Estado del historial').selectOption('Rechazada')
  await expect(page.getByRole('link', { name: '#79' })).toBeVisible()
  await expect(page.getByRole('link', { name: '#80' })).toHaveCount(0)
  const descarga = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar página CSV' }).click()
  expect((await descarga).suggestedFilename()).toBe('aprobaciones.csv')
})

test('alta inactiva por teclado, duplicado, edición y reactivación', async ({ page }) => {
  await ingresar(page)
  const nueva = page.getByRole('button', { name: 'Nueva agencia' })
  await expect(nueva).toBeEnabled()
  await nueva.focus()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Código o ID')).toBeFocused()
  expect(await page.getByLabel('Código o ID').evaluate((el) => el.matches(':focus-visible') && getComputedStyle(el).boxShadow !== 'none')).toBe(true)
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  const dialogo = page.getByRole('dialog')
  await expect(dialogo.getByLabel('Código', { exact: true })).toBeFocused()
  await page.keyboard.type('SUC-SUR')
  await page.keyboard.press('Tab')
  await expect(dialogo.getByRole('combobox', { name: 'Tipo' })).toBeFocused()
  await page.keyboard.press('Enter')
  await page.getByRole('option', { name: 'Sucursal' }).press('Enter')
  await page.keyboard.press('Tab')
  await expect(dialogo.getByRole('combobox', { name: 'Ciudad' })).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(dialogo.getByRole('combobox', { name: 'Ciudad' })).toHaveText('Quito (Pichincha)')
  await expect(dialogo.getByRole('combobox', { name: 'Ciudad' })).toBeFocused()
  for (const etiqueta of ['Teléfono', 'Dirección', 'Código SEPS', 'Responsable', 'Resolución del Consejo (apertura)', 'Permiso de funcionamiento']) {
    await page.keyboard.press('Tab')
    await expect(dialogo.getByLabel(etiqueta)).toBeFocused()
  }
  await dialogo.getByLabel('Resolución del Consejo (apertura)').fill('RES-1')
  await dialogo.getByLabel('Permiso de funcionamiento').fill('PER-1')
  await dialogo.getByRole('button', { name: 'Crear agencia' }).press('Enter')
  await expect(dialogo.getByText('Ya existe una agencia con ese código.')).toBeVisible()
  await expect(dialogo.getByLabel('Código', { exact: true })).toBeFocused()
  await dialogo.getByLabel('Código', { exact: true }).fill('SUC-NUEVA')
  await dialogo.getByRole('button', { name: 'Crear agencia' }).click()
  await expect(nueva).toBeFocused()
  const fila = page.getByRole('row').filter({ hasText: 'SUC-NUEVA' })
  await expect(fila).toContainText('Inactiva')
  await page.getByLabel('Estado', { exact: true }).selectOption('I')
  await expect(page.getByRole('row').filter({ hasText: 'SUC-NORTE' })).toHaveCount(0)
  await page.getByLabel('Código o ID').fill('SIN-COINCIDENCIAS')
  await expect(page.getByText('No hay agencias que coincidan con los filtros.')).toBeVisible()
  await page.getByLabel('Código o ID').clear()
  await page.getByLabel('Estado', { exact: true }).selectOption('')
  expect(await (await page.request.get(catalogo)).json()).not.toContainEqual(expect.objectContaining({ codigo: 'SUC-NUEVA' }))

  await fila.getByRole('button', { name: 'Editar SUC-NUEVA' }).click()
  await dialogo.getByLabel('Dirección').fill('Av. Amazonas')
  await dialogo.getByRole('button', { name: 'Guardar cambios' }).click()
  await expect(page.getByText('Guardamos los cambios de la agencia SUC-NUEVA.')).toBeVisible()
  await fila.getByRole('button', { name: 'Editar SUC-NUEVA' }).click()
  await expect(dialogo.getByLabel('Dirección')).toHaveValue('Av. Amazonas')
  await page.keyboard.press('Escape')
  await expect(fila.getByRole('button', { name: 'Editar SUC-NUEVA' })).toBeFocused()

  await fila.getByRole('button', { name: 'Activar SUC-NUEVA' }).click()
  await dialogo.getByLabel('Motivo').fill('Apertura')
  await dialogo.getByRole('button', { name: 'Activar', exact: true }).click()
  await expect(dialogo.getByText('Bóveda Mayor activa de la agencia')).toBeVisible()
  await expect(dialogo.getByText('Bóveda Pulmón activa de la agencia vinculada a la Mayor')).toBeVisible()
  await dialogo.getByRole('button', { name: 'Cancelar' }).click()
  await fila.getByRole('button', { name: 'Configurar bóvedas de SUC-NUEVA' }).click()
  for (const configuracion of [
    { tipo: 'Mayor', superior: 'GEN-MTZ · Agencia 001', codigo: 'MAY-NUEVA' },
    { tipo: 'Menor', superior: 'MAY-NUEVA · Agencia 005', codigo: 'PUL-NUEVA' },
  ]) {
    await dialogo.getByLabel('Tipo de bóveda').selectOption(configuracion.tipo)
    await dialogo.getByLabel('Bóveda superior').selectOption({ label: configuracion.superior })
    await dialogo.getByLabel('Código').fill(configuracion.codigo)
    await dialogo.getByLabel('Límite mínimo (USD)').fill('0')
    await dialogo.getByLabel('Límite máximo (USD)').fill('5000')
    await dialogo.getByRole('button', { name: 'Registrar bóveda' }).click()
    await expect(dialogo.getByText(`Bóveda ${configuracion.codigo} registrada.`)).toBeVisible()
  }
  await expect(dialogo.getByText('Falta para activar la agencia')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await fila.getByRole('button', { name: 'Activar SUC-NUEVA' }).click()
  await dialogo.getByLabel('Motivo').fill('Apertura')
  const activacion = page.waitForRequest((r) => r.method() === 'PATCH')
  await dialogo.getByRole('button', { name: 'Activar', exact: true }).click()
  expect((await activacion).postDataJSON()).toEqual({ estado: 'A', motivo: 'Apertura' })
  await expect(fila.getByText('Activa', { exact: true })).toBeVisible()
  expect(await (await page.request.get(catalogo)).json()).toContainEqual(expect.objectContaining({ codigo: 'SUC-NUEVA' }))
})

test('bloqueos y baja pendiente hasta que otra sesión aprueba en E0-08', async ({ page, browser }) => {
  await ingresar(page)
  const bloqueada = await solicitarBaja(page, 'SUC-CAJA')
  await expect(bloqueada.getByRole('alert').getByRole('listitem')).toHaveText(['jornadas de caja abiertas', 'bóvedas activas'])
  await page.keyboard.press('Escape')

  const suspension = page.waitForRequest((r) => r.method() === 'PATCH')
  await solicitarBaja(page, 'SUC-NORTE', true)
  const enviado = (await suspension).postDataJSON()
  expect(enviado).toMatchObject({ estado: 'I', fechaAvisoCierre: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) })
  expect(enviado).not.toHaveProperty('cierreDispuestoPorControl')
  const fila = page.getByRole('row').filter({ hasText: 'SUC-NORTE' })
  await expect(fila.getByText('Activa', { exact: true })).toBeVisible()
  const enlace = page.getByRole('link', { name: 'Consultar solicitud' })
  const destino = await enlace.getAttribute('href')
  const id = destino?.split('/').at(-1)
  expect(Number(id)).toBeGreaterThan(0)
  expect(await (await page.request.get(catalogo)).json()).toContainEqual(expect.objectContaining({ idAgencia: '003' }))
  await enlace.click()
  await expect(page.getByRole('heading', { name: `Solicitud #${id}` })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Aprobar', exact: true })).toHaveCount(0)
  const propia = await page.request.post(`/api/v1/aprobaciones/${id}/aprobar`, { data: { comentario: '' } })
  expect(propia.status()).toBe(403)
  expect(await propia.json()).toMatchObject({ codigo: 'APROBADOR_ES_SOLICITANTE' })

  const segunda = await browser.newContext()
  try {
    const aprobador = await segunda.newPage()
    await ingresar(aprobador, 'aprobador', '/aprobaciones')
    await aprobador.getByRole('link', { name: `#${id}` }).click()
    await expect(aprobador.getByText('Solicitante: Ana Solicitante')).toBeVisible()
    await aprobador.getByRole('button', { name: 'Aprobar', exact: true }).click()
    await aprobador.getByRole('dialog').getByRole('button', { name: 'Aprobar', exact: true }).click()
    await expect(aprobador.getByText('Ejecutada', { exact: true }).first()).toBeVisible()
    await expect(aprobador.getByText('Responsable de la decisión: Luis Aprobador')).toBeVisible()
  } finally {
    await segunda.close()
  }

  await page.goto('/organizacion/agencias')
  await expect(fila.getByText('Inactiva', { exact: true })).toBeVisible()
  expect(await (await page.request.get(catalogo)).json()).not.toContainEqual(expect.objectContaining({ idAgencia: '003' }))
  expect(await (await page.request.get(`${agencias}/003`)).json()).toMatchObject({ idAgencia: '003', estado: 'I' })
})

test('pide confirmación, conserva la agencia tras eliminarla y la restaura como inactiva', async ({ page, browser }) => {
  await ingresar(page)
  const fila = page.getByRole('row').filter({ hasText: 'SUC-SUR' })
  await fila.getByRole('button', { name: 'Eliminar SUC-SUR' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Motivo').fill('Sucursal duplicada')
  await dialogo.getByLabel('Escribe ELIMINAR para confirmar').fill('eliminar')
  await dialogo.getByRole('button', { name: 'Solicitar eliminación' }).click()
  await expect(dialogo.getByText('Escribe ELIMINAR exactamente.')).toBeVisible()
  await dialogo.getByLabel('Escribe ELIMINAR para confirmar').fill('ELIMINAR')
  await dialogo.getByRole('button', { name: 'Solicitar eliminación' }).click()
  await expect(fila.getByText('Inactiva', { exact: true })).toBeVisible()
  const id = (await page.getByRole('link', { name: 'Consultar solicitud' }).getAttribute('href'))?.split('/').at(-1)
  expect(Number(id)).toBeGreaterThan(0)
  const propia = await page.request.post(`/api/v1/aprobaciones/${id}/aprobar`, { data: {} })
  expect(propia.status()).toBe(403)

  const segunda = await browser.newContext()
  try {
    const aprobador = await segunda.newPage()
    await ingresar(aprobador, 'aprobador', '/aprobaciones')
    const aprobada = await aprobador.request.post(`/api/v1/aprobaciones/${id}/aprobar`, { data: {} })
    expect(await aprobada.json()).toMatchObject({ estado: 'Ejecutada' })
  } finally {
    await segunda.close()
  }

  await page.reload()
  await expect(fila).toHaveCount(0)
  await page.getByRole('link', { name: 'Directorios' }).click()
  await expect(fila).toContainText('Eliminado')
  await fila.getByRole('button', { name: 'Restaurar SUC-SUR' }).click()
  await dialogo.getByLabel('Motivo').fill('Se conserva la sucursal')
  await dialogo.getByRole('button', { name: 'Restaurar', exact: true }).click()
  await expect(page.getByText('Restauramos la agencia SUC-SUR.')).toBeVisible()
  await expect(fila).toContainText('Inactivo')
  await page.goto('/organizacion/agencias')
  await expect(fila).toContainText('ID 004')
  await expect(fila).toContainText('Inactiva')
})

test('carga, error recuperable, lista vacía y acceso denegado', async ({ page }) => {
  let peticiones = 0
  let liberar!: () => void
  const espera = new Promise<void>((resolve) => { liberar = resolve })
  await page.route(agencias, async (route) => {
    peticiones += 1
    if (peticiones === 1) {
      await espera
      return route.fulfill({ status: 500, json: { detail: 'Error de prueba' } })
    }
    return route.fulfill({ status: 200, json: [] })
  })
  await ingresar(page)
  await expect(page.getByText('Cargando agencias…')).toBeVisible()
  liberar()
  await expect(page.getByRole('alert')).toContainText('Error de prueba')
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByText('Todavía no hay agencias registradas.')).toBeVisible()
  await page.unroute(agencias)
  await ingresar(page, 'asesor')
  await expect(page.getByRole('alert')).toContainText('No tienes permiso para administrar agencias.')
  await expect(page.getByRole('button', { name: 'Nueva agencia' })).toHaveCount(0)
  expect((await page.request.get(agencias)).status()).toBe(403)
})


test('Parametros conserva Global y la agencia al abrir y volver del detalle', async ({ page }) => {
  const agencia = { idAgencia: '001', codigo: 'MATRIZ', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { idUsuario: 'user_fixture_parametros', nombre: 'Admin QA', email: 'admin@example.invalid', roles: ['ADMIN'], permisos: [], idOrganizacion: null, idAgencia: '001' } }))
  await page.route('**/api/v1/auth/agencias', route => route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, accesoTodasAgencias: true } }))
  await page.route(/\/api\/v1\/parametros(?:\/VIGENCIA_QA)?(?:\?.*)?$/, route => {
    const url = new URL(route.request().url())
    const idAgencia = url.searchParams.get('idAgencia')
    const valorActual = {
      idParametroValor: idAgencia ? 2 : 1, idAgencia, valor: idAgencia ? '14' : '6',
      vigenciaDesde: '2026-11-30', vigenciaHasta: null, estado: 'A',
      creadoPor: null, responsable: 'QA', fechaCreacion: '2026-11-30T12:00:00Z',
    }
    const item = {
      clave: 'VIGENCIA_QA', modulo: 'Creditos', descripcion: 'Vigencia QA', tipoDato: 'Entero',
      unidad: 'meses', minimo: null, maximo: null, puedeEditar: false, valoresPermitidos: null,
      esSensible: false, admiteAgencia: true, estado: 'A', valorActual, proximoValor: null,
      valoresProgramados: [], historial: [], agenciaConsultada: idAgencia, fechaConsulta: '2026-11-30',
    }
    return route.fulfill({ json: url.pathname.endsWith('/VIGENCIA_QA') ? item : { items: [item], total: 1, page: 1, pageSize: 20, modulos: ['Creditos'] } })
  })
  await ingresar(page, 'solicitante', '/parametros')
  const alcance = page.getByLabel('Alcance de consulta')
  const vigente = page.getByRole('heading', { name: 'Valor vigente', exact: true }).locator('..')
  await expect(alcance).toHaveValue('001')
  await alcance.selectOption('')
  await page.getByRole('link', { name: 'Ver detalle' }).click()
  await expect(page).toHaveURL(/idAgencia=$/)
  await expect(vigente.getByText('6 meses', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Volver a parámetros' }).click()
  await expect(alcance).toHaveValue('')
  await alcance.selectOption('001')
  await page.getByRole('link', { name: 'Ver detalle' }).click()
  await expect(page).toHaveURL(/idAgencia=001$/)
  await expect(vigente.getByText('14 meses', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Volver a parámetros' }).click()
  await expect(alcance).toHaveValue('001')
  await page.getByRole('link', { name: 'Ver detalle' }).click()
  const cobertura = page.getByRole('region', { name: 'Cobertura por agencia' })
  await cobertura.getByRole('row', { name: /^Global / }).getByRole('link', { name: 'Ver' }).click()
  await expect(page).toHaveURL(/idAgencia=$/)
  await expect(vigente.getByText('6 meses', { exact: true })).toBeVisible()
})

async function aprobar(browser: Browser, id: string, comprobar: (aprobador: Page) => Promise<void>) {
  const segunda = await browser.newContext()
  try {
    const aprobador = await segunda.newPage()
    await ingresar(aprobador, 'aprobador', `/aprobaciones/${id}`)
    await comprobar(aprobador)
    await aprobador.getByRole('button', { name: 'Aprobar', exact: true }).click()
    await aprobador.getByRole('dialog').getByRole('button', { name: 'Aprobar', exact: true }).click()
    await expect(aprobador.getByText('Ejecutada', { exact: true }).first()).toBeVisible()
  } finally {
    await segunda.close()
  }
}

const idSolicitud = async (page: Page) => (await page.getByRole('link', { name: 'Consultar solicitud' }).getAttribute('href'))!.split('/').at(-1)!

test('PAR-I01: crea la ventanilla Agencia Norte sin desembolsos y la cierra reasignando sus cuentas', async ({ page, browser }) => {
  await ingresar(page)
  await page.getByRole('button', { name: 'Nueva agencia' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Código', { exact: true }).fill('agencia-norte')
  await dialogo.getByRole('combobox', { name: 'Tipo' }).click()
  await page.getByRole('option', { name: 'Ventanilla' }).click()
  await dialogo.getByRole('combobox', { name: 'Ciudad' }).click()
  await page.getByRole('option', { name: 'Quito (Pichincha)' }).click()
  await dialogo.getByRole('button', { name: 'Crear agencia' }).click()
  const fila = page.getByRole('row').filter({ hasText: 'AGENCIA-NORTE' })
  await expect(fila).toContainText('Ventanilla')

  await page.getByRole('link', { name: 'Actividades permitidas' }).click()
  await page.getByLabel('Tipo de oficina').selectOption('Ventanilla')
  await expect(page.getByText(/todo lo que no quede permitido se bloquea/)).toBeVisible()
  await page.getByRole('checkbox', { name: 'Desembolso de crédito' }).uncheck()
  // Las interbancarias ya vienen con el código que configuró la institución
  await expect(page.getByRole('checkbox', { name: 'Transferencia SPI' })).toBeChecked()
  await page.getByLabel('Motivo').fill('Ventanilla sin desembolsos')
  const envio = page.waitForRequest((r) => r.method() === 'PUT')
  await page.getByRole('button', { name: 'Solicitar aprobación de la matriz' }).click()
  // La matriz viaja completa, con lo permitido y lo bloqueado
  const { actividades } = (await envio).postDataJSON()
  expect(actividades).toHaveLength(9)
  expect(actividades).toContainEqual({ codigoTransaccion: 'Transferencia_SPI', idProducto: null, permitida: true })
  expect(actividades).toContainEqual({ codigoTransaccion: 'Desembolso_Credito', idProducto: null, permitida: false })
  await aprobar(browser, await idSolicitud(page), async (aprobador) => {
    await expect(aprobador.getByRole('row', { name: /Desembolso de crédito/ })).toContainText('Bloqueada')
  })

  await page.goto('/organizacion/agencias')
  const cerrar = () => fila.getByRole('button', { name: 'Cerrar oficina AGENCIA-NORTE' }).click()
  await cerrar()
  await dialogo.getByLabel('Oficina de destino').selectOption('001')
  await dialogo.getByLabel('Motivo').fill('Traspaso por cierre')
  await dialogo.getByRole('button', { name: 'Solicitar reasignación' }).click()
  await aprobar(browser, await idSolicitud(page), async (aprobador) => {
    await expect(aprobador.getByText('Cuentas por reasignar')).toBeVisible()
    await expect(aprobador.getByText('Cuenta contable 2101: USD 15.50')).toBeVisible()
  })

  await cerrar()
  await dialogo.getByLabel('Resolución del Consejo (cierre)').fill('RES-CIERRE-1')
  await dialogo.getByLabel('El cierre lo dispuso el organismo de control').check()
  await dialogo.getByLabel('Motivo').fill('Cierre de la oficina')
  await dialogo.getByRole('button', { name: 'Solicitar cierre' }).click()
  await aprobar(browser, await idSolicitud(page), async (aprobador) => {
    await expect(aprobador.getByRole('row', { name: /Estado/ })).toContainText('Cerrada')
  })

  await page.reload()
  await expect(fila).toHaveCount(0)
  await page.getByLabel('Estado', { exact: true }).selectOption('C')
  await expect(fila).toContainText('Cerrada')
  await expect(fila.getByRole('button', { name: 'Informe a la Asamblea de AGENCIA-NORTE' })).toBeVisible()
})

test('PAR-I01: registra una autorización por segmento y queda pendiente de otra persona', async ({ page }) => {
  await ingresar(page)
  let enviado: unknown
  await page.route('**/api/v1/organizacion/autorizaciones-operacion', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: [] })
    enviado = route.request().postDataJSON()
    return route.fulfill({ status: 202, json: { idSolicitud: 77, estado: 'Pendiente', requiereAprobacion: true } })
  })
  await page.getByRole('link', { name: 'Autorizaciones por segmento' }).click()
  await expect(page.getByText('No hay autorizaciones registradas.')).toBeVisible()
  const solicitar = page.getByRole('button', { name: 'Solicitar aprobación de la autorización' })
  await solicitar.click()
  await expect(page.getByLabel('Segmento')).toHaveAttribute('aria-invalid', 'true')
  expect(enviado).toBeUndefined()

  await page.getByLabel('Segmento').selectOption('4')
  await page.getByLabel('Transacción').selectOption('Transferencia_SPI')
  await page.getByLabel('Suspender').check()
  await page.getByLabel('Motivo').fill('Resolución del organismo de control')
  await solicitar.click()
  await expect(page.getByText('Solicitud #77 pendiente de aprobación. El cambio aún no se aplica.')).toBeVisible()
  expect(enviado).toMatchObject({ segmento: 4, codigoTransaccion: 'Transferencia_SPI', permitida: false, motivo: 'Resolución del organismo de control' })
})
