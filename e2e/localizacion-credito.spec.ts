import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

const agency = { idAgencia: '001', codigo: 'QA', nombre: 'Agencia propia ñ', estado: 'A', principal: true }
const client = {
  idCliente: 42, identificacion: '******4065', tipoDocumento: 'C', tipoCliente: 'Natural',
  nombres: 'Ana QA', apellidos: 'Prueba', razonSocial: null, estado: 'Activo',
  email: 'a***@example.invalid', telefonoCelular: '******4567', telefonoConvencional: null,
  nombreComercial: null, estadoCivil: 'Soltero', idActividadEconomica: null,
  fechaNacimiento: null, fechaNacimientoEnmascarada: '2000', fechaRegistro: '2026-11-06T10:00:00Z',
  direcciones: [], emailVerificado: false, idAgenciaRegistro: '001',
}
const product = {
  idProducto: 9, codigoProducto: 'CRE-QA', nombreProducto: 'Crédito propio ñ', tipoProducto: 'Credito',
  idTipoCredito: 1, montoAperturaMinimo: null, idRed: null, tipoCuenta: null, permiteOperacionesPresenciales: true, estado: 'A',
  subproductos: [{ idSubProducto: 41, idProducto: 9, estado: 'A', fechaRegistro: '2026-01-01T00:00:00', codigoSubProducto: 'CRE-QA', nombreSubProducto: 'Consumo propio ñ', tipoTarjeta: null, estadoCatalogo: 'Activo' }],
}
const application = { idSolicitud: 7, numeroSolicitud: 'QA-0007', estado: 'APROBADA', cuotaReferencial: '100.00', idCliente: 42, nombreCliente: 'Ana QA Prueba', producto: 'Crédito propio ñ', monto: '1000.00', montoAprobado: '1000.00', tasaNominalAnual: '0.12', plazoMeses: 12, idCuentaDestino: 9 }

async function prepare(page: Page, editarNiveles = false) {
  const writes: string[] = []
  const fixtures: Record<string, unknown> = {
    '/auth/me': { idUsuario: 'qa-credito', nombre: 'Operador QA', email: 'qa@example.invalid', roles: ['ADMIN', 'ASESOR', 'APROBADOR_CREDITO', 'SUPERVISOR', 'CAJERO'], permisos: [...(editarNiveles ? ['prd-condicion'] : []), 'prd-consultar', 'cre-pago', 'cre-desembolsar', 'cre-refinanciar', 'cre-documento:validar', 'cre-solicitar:aprobar'], idOrganizacion: null, idAgencia: '001' },
    '/auth/agencias': { idAgencia: '001', agenciasAsignadas: [agency], agenciasPermitidas: [agency], requiereSeleccionAgencia: false, alcanceGlobal: true },
    '/aprobaciones/accesos': { puedeVer: true, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 30 },
    '/catalogos/agencias': [agency], '/catalogos/productos': [product], '/productos': [product],
    '/catalogos/tipos-credito': [{ idTipoCredito: 7, codigoTipoCredito: 'CON', nombre: 'Consumo', descripcion: null }], '/creditos/garantes': [], '/clientes/42': client,
    '/creditos/solicitudes': [application],
    '/creditos/solicitudes/7/expediente-aprobacion': {
      monto: '1000.00', plazoMeses: 12, cuotaReferencial: '100.00', capacidadEvaluada: null,
      nivelRequerido: 3, ingresoMensual: null, gastoMensual: null, cuotaDeudaExterna: null,
      fechaDeclaracion: null, score: null, diasMora: null, deudaSistema: null, fechaReporte: null,
      garantes: [], historial: [],
    },
    '/creditos/solicitudes/desembolsos/pendientes': [application],
    '/creditos/solicitudes/7/desembolso': { ...application, estadoSolicitud: 'APROBADA', requisitos: [{ codigo: 'PAGARE_FIRMADO', estado: 'CUMPLIDO' }], solca: '5.00', neto: '995.00', bloqueos: [], puedeDesembolsar: true, comprobante: null },
    '/creditos/refinanciaciones/pendientes': [],
  }
  await page.addInitScript(() => { if (!localStorage.getItem('enquocoop-language')) localStorage.setItem('enquocoop-language', 'es') })
  await page.route('**/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== 'http://127.0.0.1:5176') return route.abort('blockedbyclient')
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const resource = url.pathname.replace(/^\/api\/v1/, '')
    if (request.method() === 'POST' && resource === '/auth/refresh') return route.fulfill({ status: 204 })
    if (request.method() === 'POST' && resource === '/clientes/busqueda') return route.fulfill({ json: { items: [client], total: 1, page: 1, pageSize: 10 } })
    if (request.method() === 'POST' && resource === '/cuentas/busqueda') return route.fulfill({ json: { items: [], total: 0 } })
    if (request.method() !== 'GET') {
      writes.push(request.method() + ' ' + resource)
      return route.fulfill({ status: 405, json: { code: 'ESCRITURA_PROHIBIDA_EN_PRUEBA' } })
    }
    if (resource === '/clientes/busqueda') return route.fulfill({ json: { items: [client], total: 1, page: 1, pageSize: 10 } })
    if (Object.hasOwn(fixtures, resource)) return route.fulfill({ json: fixtures[resource] })
    return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
  })
  return writes
}

async function verifyHeading(page: Page, path: string, es: string, en: string) {
  await page.goto(path)
  await expect(page.getByRole('heading', { name: es, exact: true })).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: en, exact: true })).toBeVisible()
  await switchLanguage(page, 'es')
  await expect(page.getByRole('heading', { name: es, exact: true })).toBeVisible()
}

test.use({ actionTimeout: 10_000 })

for (const editar of [true, false]) {
  test(`BPM-I01.3 · niveles por tipo de crédito (${editar ? 'propuesta' : 'consulta'})`, async ({ page }) => {
    const escrituras = await prepare(page, editar)
    const propuestas: unknown[] = []
    await page.route('**/api/v1/creditos/configuracion/niveles?*', async route => {
      const request = route.request()
      const alcance = new URL(request.url()).searchParams.get('alcance')
      if (request.method() === 'PUT') {
        propuestas.push({ alcance, ...request.postDataJSON() })
        return route.fulfill({ status: 202, json: { idSolicitud: 88, estado: 'Pendiente' } })
      }
      return route.fulfill({ json: {
        fechaConsulta: '2026-12-31', baseHeredada: null, basePorConfirmar: false,
        versiones: alcance === '7' ? [{
          idConfiguracion: 31, vigenciaDesde: '2026-11-01', vigenciaHasta: null, porConfirmar: false,
          creadoPor: 'Operador QA', idSolicitud: 27,
          filas: [{ montoDesde: '0', montoHasta: null, nivelJerarquiaMinimo: 1, aprobacionesRequeridas: 1 }],
        }] : [],
      } })
    })
    await page.goto('/creditos/configuracion')
    await expect(page.getByRole('link', { name: 'Parámetros institucionales' })).toHaveAttribute('href', '/parametros')
    await page.getByRole('tab', { name: 'Aprobación', exact: true }).click()
    await page.getByRole('combobox', { name: 'Tipo de crédito', exact: true }).selectOption('7')
    await expect(page.getByText('Versión 31 · Desde el 01/11/2026')).toBeVisible()
    await expect(page.getByRole('table', { name: 'Niveles de aprobación' }).getByRole('row')).toHaveCount(2)
    await page.getByRole('tab', { name: 'Historial', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Niveles de aprobación · Versión 31' })).toBeVisible()
    await expect(page.getByText('01/11/2026', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Ver quién la solicitó y el motivo' })).toHaveAttribute('href', '/aprobaciones/27')
    await page.getByRole('tab', { name: 'Configuración vigente', exact: true }).click()
    const enviar = page.getByRole('button', { name: 'Solicitar aprobación' })
    const programar = page.getByRole('button', { name: 'Programar nueva versión' })
    if (!editar) {
      await expect(enviar).toHaveCount(0)
      await expect(programar).toHaveCount(0)
      expect(propuestas).toEqual([])
      return
    }
    await programar.first().click()
    // La fecha se escribe en orden día, mes y año, sin depender del navegador
    await expect(page.getByRole('textbox', { name: 'Día' })).toHaveValue('31')
    await expect(page.getByRole('combobox', { name: 'Mes', exact: true })).toHaveValue('12')
    await page.getByRole('textbox', { name: 'Día' }).fill('30')
    await page.getByRole('textbox', { name: 'Día' }).blur()
    await expect(page.getByText('Escribe una fecha válida en formato dd/mm/aaaa desde el 31/12/2026.')).toBeVisible()
    await expect(enviar).toBeDisabled()
    await page.getByRole('textbox', { name: 'Día' }).fill('31')
    await page.getByLabel('Motivo', { exact: true }).fill('Ajuste por monto')
    await page.getByLabel('Monto hasta (inclusive)').fill('5000')
    await page.getByRole('button', { name: 'Añadir fila' }).click()
    const desde = page.getByLabel('Monto desde (inclusive)').last()
    await expect(desde).toHaveValue('5000.01')
    await page.getByLabel('Nivel jerárquico mínimo').last().fill('2')
    await page.getByLabel('Firmas conjuntas requeridas').last().fill('2')
    const monto = page.getByLabel('Monto a simular (USD)')
    await monto.fill('5000')
    await expect(page.locator('output')).toContainText('Nivel mínimo 1')
    await monto.fill('8000')
    await expect(page.locator('output')).toContainText('Nivel mínimo 2 · Firmas requeridas 2')
    await desde.fill('5000')
    await expect(page.getByText(/se solapa con otro rango/)).toBeVisible()
    await expect(enviar).toBeDisabled()
    await desde.fill('5000,02')
    await expect(page.getByText(/montos sin cubrir/)).toBeVisible()
    await expect(enviar).toBeDisabled()
    expect(propuestas).toEqual([])
    await desde.fill('5000,01')
    await page.getByLabel('Monto hasta (inclusive)').last().fill('20000')
    await monto.fill('20000,01')
    await expect(page.locator('output')).toContainText('decide el Consejo de Administración')
    await page.getByLabel('Monto hasta (inclusive)').last().fill('')
    await monto.fill('8000')
    await switchLanguage(page, 'en')
    await expect(page.locator('output')).toContainText('Minimum level 2')
    await switchLanguage(page, 'es')
    await page.setViewportSize({ width: 375, height: 812 })
    await expect.poll(() => page.locator('output').evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(375)
    await enviar.click()
    await expect(page.getByRole('link', { name: 'Consultar solicitud' })).toHaveAttribute('href', '/aprobaciones/88')
    expect(propuestas).toEqual([{ alcance: '7', vigenciaDesde: '2026-12-31', motivo: 'Ajuste por monto', filas: [
      { montoDesde: '0', montoHasta: '5000', nivelJerarquiaMinimo: 1, aprobacionesRequeridas: 1 },
      { montoDesde: '5000.01', montoHasta: null, nivelJerarquiaMinimo: 2, aprobacionesRequeridas: 2 },
    ] }])
    expect(escrituras).toEqual([])
  })
}
test('Crédito inicio y configuración siguen el idioma ES/EN/ES', async ({ page }) => {
  test.setTimeout(150_000)
  const writes = await prepare(page)
  await page.goto('/creditos')
  await expect(page).toHaveURL(/\/creditos\/aprobaciones$/)
  await verifyHeading(page, '/creditos/configuracion', 'Configuración de créditos', 'Credit configuration')
  expect(writes).toEqual([])
})

test('Crédito simulador y búsqueda conservan condiciones y filtro ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const writes = await prepare(page)
  await page.goto('/creditos/simulador')
  await expect(page.getByRole('heading', { name: 'Simulador de créditos' })).toBeVisible()
  await page.getByLabel('Subproducto').selectOption('41')
  await page.getByLabel('Monto (USD)').fill('500.25')
  await page.getByLabel('Plazo en meses').fill('6')
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Loan simulator' })).toBeVisible()
  await expect(page.getByLabel('Subproduct')).toHaveValue('41')
  await expect(page.getByText('Consumo propio ñ', { exact: true })).toBeAttached()
  await expect(page.getByLabel('Amount (USD)')).toHaveValue('500.25')
  await expect(page.getByLabel('Term in months')).toHaveValue('6')
  await switchLanguage(page, 'es')
  await expect(page.getByLabel('Monto (USD)')).toHaveValue('500.25')
  await page.goto('/creditos/solicitudes')
  await page.getByLabel('Nombre o razón social').fill('Ana QA')
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Loan applications', exact: true })).toBeVisible()
  await expect(page.getByLabel('Name or registered company name')).toHaveValue('Ana QA')
  await switchLanguage(page, 'es')
  await expect(page.getByLabel('Nombre o razón social')).toHaveValue('Ana QA')
  expect(writes).toEqual([])
})

test('Crédito solicitud por cliente conserva borrador ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const writes = await prepare(page)
  await page.goto('/creditos/solicitudes/42')
  await expect(page.getByRole('heading', { name: 'Solicitudes de crédito', exact: true })).toBeVisible()
  await page.getByLabel('Propósito').fill('Borrador propio ñ: inversión')
  await switchLanguage(page, 'en')
  await expect(page.getByLabel('Purpose')).toHaveValue('Borrador propio ñ: inversión')
  await switchLanguage(page, 'es')
  await expect(page.getByLabel('Propósito')).toHaveValue('Borrador propio ñ: inversión')
  expect(writes).toEqual([])
})

test('Garantías oculta el valor personal al cambiar de bien', async ({ page }) => {
  const writes = await prepare(page)
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: {
    idUsuario: 'qa-garantias', nombre: 'Asesor QA', email: 'qa@example.invalid', roles: ['ASESOR'],
    permisos: [], idOrganizacion: 'org-qa-garantias', idAgencia: '001',
  } }))
  await page.route('**/api/v1/creditos/garantes', route => route.fulfill({ json: [
    { idGarante: 42, nombres: 'Garante QA', apellidos: null, esExterno: false },
  ] }))
  await page.route('**/api/v1/creditos/garantes/42/bienes', route => route.fulfill({ json: [
    { idGaranteBien: 15, tipoBien: 'Vehiculo' }, { idGaranteBien: 16, tipoBien: 'Otro' },
  ] }))
  await page.route('**/api/v1/creditos/bienes-garantia/*/campos-adicionales', route => route.fulfill({ json: [] }))
  const personales = '**/api/v1/creditos/bienes-garantia/*/campos-adicionales/personales'
  await page.route(personales, route => route.fulfill({ json: [
    { clave: 'referencia', etiqueta: 'Referencia privada QA', valor: null, obligatorio: true, editable: true, tipo: 'TEXTO' },
  ] }))
  await page.route(`${personales}/revelacion/desafio`, route => route.fulfill({ json: {
    requiereCodigo: true, idDesafio: 'reto-qa', comprobante: 'firma-qa', expiraEn: '2027-01-01T00:00:00Z',
  } }))
  await page.route(`${personales}/revelacion`, route => {
    expect(route.request().url()).toContain('/bienes-garantia/15/')
    expect(route.request().postDataJSON()).toEqual({ clave: 'referencia', idDesafio: 'reto-qa', comprobante: 'firma-qa', codigo: '123456' })
    return route.fulfill({ json: { valor: 'Referencia sintética del primer bien' } })
  })

  await page.goto('/creditos/solicitudes/42')
  await page.getByText('Registrar garantes y bienes', { exact: true }).click()
  await page.getByLabel('Garante propietario').selectOption('42')
  const bien = page.getByLabel('Bien de garantía')
  await bien.selectOption('15')
  await page.getByText('Campos adicionales', { exact: true }).click()
  const panel = page.getByRole('region', { name: 'Campos personales adicionales' })
  const valor = page.getByText('Referencia sintética del primer bien', { exact: true })
  await expect(valor).toBeHidden()
  await panel.getByRole('button', { name: 'Mostrar valor completo: Referencia privada QA' }).click()
  await panel.getByLabel('Código de verificación').fill('123456')
  await panel.getByRole('button', { name: 'Ver valor completo', exact: true }).click()
  await expect(valor).toBeVisible()
  await bien.selectOption('16')
  await expect(valor).toBeHidden()
  await page.getByText('Campos adicionales', { exact: true }).click()
  await expect(panel.getByRole('button', { name: 'Mostrar valor completo: Referencia privada QA' })).toBeVisible()
  await expect(valor).toBeHidden()
  expect(writes).toEqual([])
})

test('Crédito operativo conserva decisión sin enviar, selección y datos propios ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const writes = await prepare(page)
  await page.goto('/creditos/aprobaciones')
  await page.getByRole('button', { name: /QA-0007/ }).click()
  await page.getByLabel('Observación').fill('Motivo propio ñ: revisión')
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Loan approvals', exact: true })).toBeVisible()
  await expect(page.getByLabel('Note')).toHaveValue('Motivo propio ñ: revisión')
  await expect(page.getByRole('button', { name: /QA-0007/ })).toHaveAttribute('aria-pressed', 'true')
  await switchLanguage(page, 'es')
  await expect(page.getByLabel('Observación')).toHaveValue('Motivo propio ñ: revisión')
  await page.goto('/creditos/desembolsos')
  await page.getByRole('button', { name: /QA-0007/ }).click()
  await expect(page.getByText('Crédito propio ñ', { exact: true }).last()).toBeVisible()
  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Disbursements', exact: true })).toBeVisible()
  await expect(page.getByText('Crédito propio ñ', { exact: true }).last()).toBeVisible()
  await switchLanguage(page, 'es')
  expect(writes).toEqual([])
})

test('Crédito cobros y seguimiento ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const writes = await prepare(page)
  await verifyHeading(page, '/creditos/cobros', 'Cobrar cuota de crédito', 'Collect loan installment')
  await verifyHeading(page, '/creditos/seguimiento', 'Seguimiento y liquidación a una fecha', 'Loan tracking and payoff as of a date')
  expect(writes).toEqual([])
})

test('Crédito refinanciaciones y evidencias ES/EN/ES', async ({ page }) => {
  test.setTimeout(90_000)
  const writes = await prepare(page)
  await verifyHeading(page, '/creditos/refinanciaciones', 'Refinanciamiento y reestructuración', 'Refinancing and restructuring')
  await verifyHeading(page, '/creditos/evidencias', 'Validar evidencia de crédito', 'Validate credit evidence')
  expect(writes).toEqual([])
})

test('BPM-I01.3 · criterios, aprobadores y simulación con el contrato de #1099 y #1100', async ({ page }) => {
  test.setTimeout(90_000)
  const escrituras = await prepare(page, true)
  const propuestas: { clase: string; alcance: string | null; filas: unknown }[] = []
  const consultas: URLSearchParams[] = []
  const persona = { idUsuario: 4, nombres: 'Gema', apellidos: 'Gerente', username: 'gema.g', email: 'gema@example.invalid', cedula: '******0001', estado: 'Activo', rol: 'APROBADOR_CREDITO', roles: ['APROBADOR_CREDITO'], idAgencia: '001', vinculado: true, fechaCreacion: '2026-11-01T10:00:00', ultimoAcceso: null, emailVerificado: true, requiereMFA: true }
  await page.route('**/api/v1/catalogos/agencias', route => route.fulfill({ json: [{ ...agency, tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito' }] }))
  await page.route('**/api/v1/usuarios/busqueda', route => route.fulfill({ json: { items: [persona], total: 1, page: 1, pageSize: 100 } }))
  await page.route('**/api/v1/usuarios/4', route => route.fulfill({ json: persona }))
  await page.route('**/api/v1/creditos/configuracion/*', async route => {
    const request = route.request()
    const url = new URL(request.url())
    const clase = url.pathname.split('/').at(-1) ?? ''
    const alcance = url.searchParams.get('alcance')
    if (request.method() === 'PUT') {
      propuestas.push({ clase, alcance, filas: request.postDataJSON().filas })
      return route.fulfill({ status: 202, json: { idSolicitud: 90, estado: 'Pendiente', requiereAprobacion: true } })
    }
    return route.fulfill({ json: { fechaConsulta: '2026-12-31', baseHeredada: null, basePorConfirmar: false, versiones: [] } })
  })
  await page.route('**/api/v1/creditos/niveles-aprobacion?*', route => {
    const params = new URL(route.request().url()).searchParams
    consultas.push(params)
    return route.fulfill({ json: params.getAll('criterio').includes('SUJETO_CUPO')
      ? { nivelRequerido: 2, aprobacionesRequeridas: 2, ponderacionRequerida: 3, organosRequeridos: ['ConsejoAdministracion'], motivos: ['MONTO', 'SUJETO_CUPO', 'MOTIVO_FUTURO'] }
      : { nivelRequerido: 2, aprobacionesRequeridas: 1, ponderacionRequerida: 1, organosRequeridos: [], motivos: ['MONTO'] } })
  })
  await page.goto('/creditos/configuracion')
  const pestana = (name: string) => page.getByRole('tab', { name, exact: true })
  await pestana('Aprobación').click()
  await page.getByRole('combobox', { name: 'Tipo de crédito', exact: true }).selectOption('7')
  await pestana('Simulación').click()

  const resultado = page.getByRole('group', { name: 'Resultado de la simulación' })
  await page.getByLabel('Monto del crédito (USD)').fill('8000')
  await page.getByRole('button', { name: 'Simular', exact: true }).click()
  await expect(resultado).toContainText('Nivel requerido2')
  await expect(resultado).toContainText('Rango de monto')
  await page.getByLabel('Sujeta a cupo').check()
  await expect(resultado).toHaveCount(0)
  await page.getByRole('button', { name: 'Simular', exact: true }).click()
  await expect(resultado).toContainText('Consejo de Administración')
  await expect(resultado).toContainText('MOTIVO_FUTURO')
  expect(consultas.map(c => [c.get('monto'), c.get('idTipoCredito'), c.getAll('criterio')])).toEqual([['8000.00', '7', []], ['8000.00', '7', ['SUJETO_CUPO']]])

  const enviar = page.getByRole('button', { name: 'Solicitar aprobación' })
  await pestana('Configuración vigente').click()
  await page.getByRole('button', { name: 'Programar nueva versión' }).last().click()
  await expect(page.locator('form').getByRole('alert')).toHaveCount(0)
  await page.getByLabel('Motivo', { exact: true }).fill('Oficina nueva')
  await page.getByRole('combobox', { name: 'Criterio', exact: true }).selectOption('OFICINA')
  await page.getByLabel('Oficina del crédito').selectOption('001')
  await page.getByLabel('Nivel jerárquico mínimo').fill('3')
  await page.getByRole('button', { name: 'Añadir fila' }).click()
  await page.getByRole('combobox', { name: 'Criterio', exact: true }).last().selectOption('OFICINA')
  await page.getByLabel('Oficina del crédito').last().selectOption('001')
  await expect(page.getByText(/Este criterio ya está en otra fila/)).toBeVisible()
  await expect(enviar).toBeDisabled()
  await page.getByRole('button', { name: 'Quitar fila' }).last().click()
  // Consultar otra vista conserva el borrador
  await pestana('Historial').click()
  await pestana('Configuración vigente').click()
  await expect(page.getByLabel('Motivo', { exact: true })).toHaveValue('Oficina nueva')
  await enviar.click()
  await expect(page.getByRole('link', { name: 'Consultar solicitud' })).toBeVisible()

  await pestana('Aprobadores').click()
  await expect(page.getByRole('combobox', { name: 'Tipo de crédito', exact: true })).toHaveCount(0)
  const anadir = page.getByRole('button', { name: 'Añadir aprobador' })
  await anadir.click()
  const dialogo = page.getByRole('dialog')
  const aceptar = dialogo.getByRole('button', { name: 'Añadir a la lista' })
  await expect(dialogo.getByLabel('Monto máximo que puede aprobar (USD)')).toHaveCount(0)
  await expect(dialogo.getByLabel(/^Sustento del monto máximo/)).toHaveCount(0)
  // Un solo campo busca y elige; Escape cierra los resultados sin cerrar el diálogo
  const buscador = dialogo.getByRole('combobox', { name: 'Persona', exact: true })
  await buscador.fill('gem')
  await expect(dialogo.getByRole('option', { name: /Gema Gerente/ })).toBeVisible()
  await buscador.press('Escape')
  await expect(dialogo.getByRole('listbox')).toHaveCount(0)
  await buscador.fill('gema')
  await expect(dialogo.getByRole('option', { name: /Gema Gerente/ })).toBeVisible()
  await buscador.press('ArrowDown')
  await buscador.press('Enter')
  await expect(buscador).toHaveValue('Gema Gerente')
  await dialogo.getByLabel('Nivel del aprobador').fill('2')
  await dialogo.getByLabel('Ponderación de su firma').fill('2')
  await dialogo.getByLabel('Órgano que integra').selectOption('Gerencia')
  await aceptar.click()
  await expect(dialogo.getByText('La Gerencia requiere monto máximo y sustento.', { exact: true })).toBeVisible()
  await dialogo.getByLabel('Monto máximo que puede aprobar (USD)').fill('20000')
  await dialogo.getByLabel(/^Sustento del monto máximo/).fill('Estatuto, art. 12')
  await aceptar.click()
  await expect(dialogo).toHaveCount(0)
  const tabla = page.getByRole('table', { name: 'Borrador de aprobadores' })
  await expect(tabla).toContainText('Gema Gerente')
  await expect(tabla).toContainText('Estatuto, art. 12')

  // La misma persona no se repite; al editar sin órgano desaparecen monto y sustento
  await anadir.click()
  await dialogo.getByRole('combobox', { name: 'Persona', exact: true }).click()
  await expect(dialogo.getByRole('option', { name: /Gema Gerente/ })).toHaveAttribute('aria-disabled', 'true')
  await dialogo.getByRole('button', { name: 'Cancelar' }).click()
  const editar = page.getByRole('button', { name: 'Editar a Gema Gerente' })
  await editar.click()
  await dialogo.getByLabel('Ponderación de su firma').fill('3')
  await dialogo.getByLabel('Órgano que integra').selectOption('ConsejoAdministracion')
  await dialogo.getByLabel('Órgano que integra').selectOption('Gerencia')
  await expect(dialogo.getByLabel(/^Sustento del monto máximo/)).toHaveValue('Estatuto, art. 12')
  await dialogo.getByRole('button', { name: 'Guardar en el borrador' }).click()
  await expect(editar).toBeFocused()
  await page.getByLabel('Motivo', { exact: true }).fill('Tope de gerencia')
  await switchLanguage(page, 'en')
  await expect(page.getByRole('button', { name: 'Add approver' })).toBeVisible()
  await switchLanguage(page, 'es')
  await page.setViewportSize({ width: 375, height: 812 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  // La tabla se desplaza dentro de su tarjeta; el resto cabe en la pantalla
  await expect.poll(() => tabla.evaluate(el => el.parentElement!.getBoundingClientRect().right)).toBeLessThanOrEqual(375)
  await expect.poll(() => anadir.evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(375)
  await enviar.click()
  await expect(page.getByRole('link', { name: 'Consultar solicitud' }).last()).toBeVisible()
  expect(propuestas).toEqual([
    { clase: 'escalamientos', alcance: '7', filas: [{ criterio: 'OFICINA', idAgencia: '001', montoDesde: null, nivelJerarquiaMinimo: 3, aprobacionesRequeridas: 1 }] },
    { clase: 'aprobadores', alcance: '0', filas: [{ idUsuario: 4, nivelJerarquia: 2, ponderacion: 3, organo: 'Gerencia', montoMaximo: '20000.00', sustento: 'Estatuto, art. 12' }] },
  ])
  expect(escrituras).toEqual([])
})

test('BPM-I01.3 · refinanciamiento, aprobación y ficha sin números internos de memoria', async ({ page }) => {
  test.setTimeout(90_000)
  const escrituras = await prepare(page)
  const cabe = () => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  const cotizaciones: string[] = []
  const plan = { tasaNominalAnual: '0.12', totalIntereses: '10.00', cuotaReferencial: '85.00', plan: [{ numero: 1, vencimiento: '2027-01-09', capital: '83.33', interes: '1.67', valor: '85.00' }] }
  await page.route('**/api/v1/creditos/clientes/42/cartera', route => route.fulfill({ json: [
    { idCredito: 31, numeroCredito: 'CRE-0031', estado: 'Vigente', capitalPendiente: '500.00', titular: true, garante: false },
    { idCredito: 77, numeroCredito: 'CRE-0077', estado: 'Vigente', capitalPendiente: '900.00', titular: false, garante: true },
  ] }))
  await page.route('**/api/v1/creditos/31/seguimiento', route => route.fulfill({ json: {
    numeroCredito: 'CRE-0031', montoOriginal: '1000.00', capitalPendiente: '500.00', tasaNominalAnual: '0.12', estado: 'Vigente', condicion: 'Normal', fechaDesembolso: '2026-01-09',
    cuotas: [{ vencimiento: '2026-02-09', estado: 'PAGADA' }, { vencimiento: '2027-01-09', estado: 'PENDIENTE' }],
  } }))
  await page.route('**/api/v1/creditos/31/refinanciaciones**', route => {
    cotizaciones.push(new URL(route.request().url()).pathname)
    return route.request().url().endsWith('/cotizacion')
      ? route.fulfill({ json: { saldoCapital: '500.00', interesCapitalizado: '0', versionPlanVigente: 1, planVigente: plan, plan } })
      : route.fulfill({ status: 202, json: { idRevision: 10, estado: 'PENDIENTE', nivelRequerido: 3, aprobacionesRequeridas: 2 } })
  })

  await page.goto('/creditos/refinanciaciones')
  await expect(page.getByLabel('Número interno del crédito')).toHaveCount(0)
  await page.getByLabel('Nuevo plazo en meses').fill('6')
  await page.getByRole('button', { name: 'Calcular propuesta' }).click()
  await expect(page.getByRole('region', { name: 'Crédito', exact: true }).getByRole('alert')).toContainText('Elige un crédito')
  const buscador = page.getByRole('combobox', { name: 'Cliente', exact: true })
  await buscador.fill('an')
  await expect(page.getByRole('listbox').getByRole('option')).toHaveCount(0)
  await buscador.fill('ana')
  await expect(page.getByRole('option', { name: /Ana QA Prueba/ })).toBeVisible()
  await buscador.press('ArrowDown')
  await buscador.press('Enter')
  await expect(buscador).toHaveValue('Ana QA Prueba')
  // Solo se revisan los créditos a su nombre, no los que garantiza
  await expect(page.getByRole('radio')).toHaveCount(1)
  await page.getByRole('radio', { name: /CRE-0031/ }).check()
  const resumen = page.getByRole('region', { name: 'Resumen del crédito CRE-0031' })
  await expect(resumen).toContainText('1 de 2')
  await expect(resumen).toContainText('09/01/2027')
  await expect(page.getByRole('link', { name: 'Ver situación financiera del cliente' })).toHaveAttribute('href', '/clientes-busqueda/42#ficha-situacion-financiera')
  await page.getByRole('button', { name: 'Calcular propuesta' }).click()
  await expect(page.getByRole('table', { name: 'Plan propuesto' })).toBeVisible()
  // Cambiar las condiciones invalida la propuesta anterior
  await page.getByLabel('Nuevo plazo en meses').fill('9')
  await expect(page.getByRole('table', { name: 'Plan propuesto' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Calcular propuesta' }).click()
  await page.getByLabel('Motivo de la solicitud').fill('Ingreso ajustado')
  await page.getByLabel('Confirmo que revisé el plan propuesto.').check()
  await page.setViewportSize({ width: 375, height: 812 })
  await cabe()
  await page.getByRole('button', { name: 'Enviar a aprobación' }).click()
  await expect(page.getByRole('group', { name: 'Aprobación requerida' })).toContainText('Nivel requerido3')
  await cabe()
  expect(cotizaciones).toEqual(['/api/v1/creditos/31/refinanciaciones/cotizacion', '/api/v1/creditos/31/refinanciaciones/cotizacion', '/api/v1/creditos/31/refinanciaciones'])

  await page.route('**/api/v1/creditos/solicitudes/7/expediente-aprobacion', route => route.fulfill({ json: {
    monto: '1000.00', plazoMeses: 12, cuotaReferencial: '100.00', capacidadEvaluada: '300.00', nivelRequerido: 3, aprobacionesRequeridas: 2, ponderacionRequerida: 3,
    organosRequeridos: ['ConsejoAdministracion'], motivos: ['MONTO', 'SUJETO_CUPO'], ingresoMensual: '900.00', gastoMensual: '400.00', cuotaDeudaExterna: '0',
    fechaDeclaracion: '2026-12-01', score: 720, diasMora: 0, deudaSistema: '0', fechaReporte: '2026-12-02', garantes: [],
    historial: [{ fechaHora: '2026-12-30T10:00:00', estadoNuevo: 'REVISION_MANUAL', codigoMotivo: null }],
  } }))
  await page.route('**/api/v1/creditos/solicitudes/7/resolucion', route => {
    expect(route.request().postDataJSON()).toEqual({ decision: 'RECHAZAR', observacion: 'Sin sustento' })
    return route.fulfill({ json: { estado: 'REVISION_MANUAL', votos: 1, requeridos: 2, ponderacion: 2, ponderacionRequerida: 3, organosRequeridos: ['ConsejoAdministracion'], motivos: ['MONTO', 'SUJETO_CUPO'], confirmacionPendiente: false, inicioVigencia: null } })
  })
  await page.goto('/creditos/aprobaciones')
  await page.getByRole('button', { name: /QA-0007/ }).click()
  await expect(page.getByRole('group', { name: 'Solicitud QA-0007' })).toBeFocused()
  const exigencias = page.getByRole('group', { name: 'Aprobación requerida' })
  await expect(exigencias).toContainText('Consejo de Administración')
  await expect(exigencias).toContainText('Firmas conjuntas requeridas2')
  await expect(exigencias.getByRole('listitem')).toHaveText(['Rango de monto', 'Sujeta a cupo'])
  await cabe()
  // La tarjeta y sus medidas caben; el ancho del documento no lo detecta porque el contenido se recorta
  await expect.poll(() => exigencias.evaluate(el => Math.max(...[el, ...el.querySelectorAll('*')].map(n => n.getBoundingClientRect().right)))).toBeLessThanOrEqual(375)
  await page.getByRole('radio', { name: 'Rechazar' }).check()
  await expect(page.getByLabel('Monto reducido, si corresponde')).toHaveCount(0)
  await page.getByLabel('Observación').fill('Sin sustento')
  await page.getByRole('button', { name: 'Registrar decisión' }).click()
  await expect(exigencias).toContainText('Firmas reunidas1 de 2')
  await expect(exigencias).toContainText('Ponderación reunida2 de 3')

  await page.goto('/clientes-busqueda/42#ficha-cartera')
  await expect(page.getByRole('table', { name: 'Créditos a su nombre' })).toContainText('CRE-0031')
  await expect(page.getByRole('table', { name: 'Créditos que garantiza' })).toContainText('CRE-0077')
  await expect(page.getByRole('link', { name: 'Ver seguimiento de CRE-0031' })).toHaveAttribute('href', '/creditos/seguimiento?credito=31')
  await expect(page.getByRole('link', { name: 'Abrir solicitudes en Créditos' })).toBeVisible()
  await cabe()
  await expect(page.getByRole('tab', { name: 'Créditos y garantías' })).toBeInViewport({ ratio: 1 })
  // Con espacio las pestañas pasan a otra línea en vez de desplazarse
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect.poll(() => page.getByRole('tablist', { name: 'Secciones de la ficha' }).evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
  expect(escrituras).toEqual([])
})
