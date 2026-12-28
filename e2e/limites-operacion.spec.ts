import { expect, test, type Page } from '@playwright/test'

/*
 * E1-11 (#368) · Límites operativos institucionales con respuestas simuladas del contrato de develop
 * (parametros/limites_api.py y la cola E0-08). No certifica nada contra Azure.
 */

const agencias = [
  { idAgencia: '001', codigo: 'Matriz QA', nombre: 'Matriz QA', estado: 'A', principal: true },
  { idAgencia: '002', codigo: 'Norte QA', nombre: 'Norte QA', estado: 'A', principal: false },
]
/* GET /catalogos/canales con la forma del backend (contract/catalogos.json, `Canal`): activos por nombre y SIS sin
   modo (ce0df672), como en Azure. Ese nulo dejaba vacío el selector de canales. */
const canales = [
  { idCanal: 2, codigoCanal: 'ATM', nombreCanal: 'Cajero automático', requiereTarjeta: true, requierePin: true, requiereTerminal: true, requiereJornadaCaja: false, modo: 'Presencial' },
  { idCanal: 3, codigoCanal: 'SIS', nombreCanal: 'Procesos internos', requiereTarjeta: false, requierePin: false, requiereTerminal: false, requiereJornadaCaja: false, modo: null },
  { idCanal: 1, codigoCanal: 'VENT', nombreCanal: 'Ventanilla', requiereTarjeta: false, requierePin: false, requiereTerminal: false, requiereJornadaCaja: true, modo: 'Presencial' },
]
const limites = [
  { idLimiteOperacion: 7, codigoTipoTransaccion: 'Retiro', idCanal: 1, grupoId: null, idAgencia: '001', montoRequiereAprobacion: '200.00', montoMaximoOperacion: '300.00', montoMaximoDiario: '500.00', vigenciaDesde: '2026-12-01', vigenciaHasta: null, estado: 'A' },
  { idLimiteOperacion: 8, codigoTipoTransaccion: 'Deposito', idCanal: 1, grupoId: 3, idAgencia: null, montoRequiereAprobacion: null, montoMaximoOperacion: '10000.00', montoMaximoDiario: null, vigenciaDesde: '2027-01-01', vigenciaHasta: null, estado: 'A' },
  { idLimiteOperacion: 9, codigoTipoTransaccion: 'Deposito', idCanal: 2, grupoId: null, idAgencia: null, montoRequiereAprobacion: '1000.00', montoMaximoOperacion: null, montoMaximoDiario: null, vigenciaDesde: '2026-01-01', vigenciaHasta: '2026-11-30', estado: 'A' },
]

interface Escenario {
  roles: string[]
  matriz?: boolean
  rechazo?: string
  /** GET /limites-operacion/grupos; 'falla' responde 500 */
  grupos?: { grupoId: number; roles: string[] }[] | 'falla'
  /** GET /catalogos/canales; 'falla' responde 500 */
  canalesFallan?: boolean
}

async function preparar(page: Page, { roles, matriz = true, rechazo, grupos = [{ grupoId: 3, roles: ['CAJERO', 'SUPERVISOR'] }], canalesFallan = false }: Escenario) {
  await page.clock.setFixedTime(new Date('2026-12-15T10:00:00-05:00'))
  const escrituras: { metodo: string; recurso: string; body: unknown }[] = []
  const consultas: (string | null)[] = []
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const recurso = url.pathname.replace('/api/v1', '')
    switch (recurso) {
      case '/institucion':
        return route.fulfill({ json: { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' } })
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'qa', nombre: 'Operador QA', email: 'qa@example.invalid', roles, permisos: [], idOrganizacion: null, idAgencia: '001' } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencias[0]], agenciasPermitidas: agencias, requiereSeleccionAgencia: false, alcanceGlobal: roles.includes('ADMIN'), accesoTodasAgencias: roles.includes('ADMIN'), agenciaEsMatriz: matriz } })
      case '/catalogos/canales':
        if (canalesFallan) return route.fulfill({ status: 500, json: { code: 'ERROR_INTERNO', detail: 'Error del servidor.' } })
        return route.fulfill({ json: canales })
      case '/organizacion/agencias':
        return route.fulfill({ json: agencias.map((a) => ({ ...a, tipoAgencia: a.principal ? 'Matriz' : 'Sucursal' })) })
      case '/aprobaciones/accesos':
        return route.fulfill({ json: { puedeVer: true, puedeSolicitar: true, pendientesParaMi: 0, diasResaltar: 5 } })
      case '/parametros/limites-operacion/grupos':
        if (grupos === 'falla') return route.fulfill({ status: 500, json: { code: 'ERROR_INTERNO', detail: 'Error del servidor.' } })
        return route.fulfill({ json: grupos })
      case '/parametros/limites-operacion/acumulado':
        return route.fulfill({ json: { idCliente: 31, acumuladoCuenta: '150.00', acumuladoPersona: '150.00' } })
      case '/parametros/limites-operacion':
        if (request.method() === 'GET') {
          consultas.push(url.searchParams.get('idAgencia'))
          return route.fulfill({ json: limites })
        }
        escrituras.push({ metodo: request.method(), recurso, body: request.postDataJSON() })
        if (rechazo) return route.fulfill({ status: 422, json: { code: rechazo, detail: 'Rechazo del backend' } })
        return route.fulfill({ status: 202, json: { idSolicitud: 81, estado: 'Pendiente', requiereAprobacion: true } })
      case '/parametros/limites-operacion/7':
        escrituras.push({ metodo: request.method(), recurso, body: request.postDataJSON() })
        return route.fulfill({ status: 202, json: { idSolicitud: 82, estado: 'Pendiente', requiereAprobacion: true } })
      case '/aprobaciones/82':
        return route.fulfill({ json: {
          idSolicitud: 82, codigoTransaccion: 'PAR-EDITAR', tipoObjetivo: 'LimiteOperacion', idObjetivo: 'a1b2c3', idAgencia: '001',
          estado: 'Pendiente', fechaSolicitud: '2026-12-15T10:05:00-05:00', solicitante: { sujeto: 'qa', nombre: 'Operador QA', idInterno: 4 },
          resolutor: null, fechaResolucion: null, comentario: null, codigoError: null, puedeAprobar: false, puedeRechazar: false, puedeCancelar: true, eventos: [],
          antes: { ...limites[0] },
          despues: { codigoTipoTransaccion: 'Retiro', idCanal: 1, grupoId: null, idAgencia: '001', montoRequiereAprobacion: '200.00', montoMaximoOperacion: '350.00', montoMaximoDiario: '500.00', vigenciaDesde: '2027-01-01', vigenciaHasta: null },
        } })
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return { escrituras, consultas }
}

const tabla = (page: Page) => page.getByRole('table', { name: 'Límites operativos' })

test('límite diario compartido y consulta de retiros acumulados', async ({ page }) => {
  const { escrituras } = await preparar(page, { roles: ['ADMIN'] })
  await page.goto('/parametros/limites-operacion')
  const consulta = page.getByRole('region', { name: 'Acumulado diario de retiros' })
  await consulta.getByLabel('ID de cuenta').fill('5')
  const respuesta = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/limites-operacion/acumulado'))
  await consulta.getByRole('button', { name: 'Consultar', exact: true }).click()
  expect(new URL((await respuesta).url()).searchParams.get('idCuenta')).toBe('5')
  await expect(consulta.getByText('Cliente 31', { exact: true })).toBeVisible()
  await expect(consulta.getByText(/150/)).toHaveCount(2)

  await page.getByRole('button', { name: 'Nuevo límite' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Nuevo límite operativo' })
  await dialogo.getByLabel('Tipo de transacción').selectOption('Retiro')
  await dialogo.getByLabel('Canal', { exact: true }).selectOption('todos')
  await dialogo.getByLabel('Máximo diario').fill('200')
  await dialogo.getByLabel('Vigente desde').fill('2026-12-15')
  await dialogo.getByRole('button', { name: 'Solicitar aprobación' }).click()
  await expect(page.getByText('Solicitud #81 pendiente de aprobación.')).toBeVisible()
  expect(escrituras[0]?.body).toMatchObject({
    codigoTipoTransaccion: 'Retiro', idCanal: null, montoMaximoDiario: '200.00',
    montoRequiereAprobacion: null, montoMaximoOperacion: null,
  })
})

test('el administrador de la Matriz solicita un límite nuevo y queda pendiente de aprobación', async ({ page }) => {
  const { escrituras } = await preparar(page, { roles: ['ADMIN'] })
  await page.goto('/parametros')
  await page.getByRole('link', { name: 'Límites operativos por transacción y canal' }).click()
  await expect(page.getByRole('heading', { name: 'Límites operativos' })).toBeVisible()
  const filas = tabla(page).getByRole('row')
  await expect(filas).toHaveCount(4)
  await expect(filas.nth(1)).toContainText('Retiro')
  await expect(filas.nth(1)).toContainText('Vigente')
  await expect(filas.nth(2)).toContainText(/Global · Grupo 3 · \S+/)
  await expect(filas.nth(2)).toContainText('Programado')
  await expect(filas.nth(3)).toContainText('Finalizado')
  await expect(filas.nth(3).getByRole('button')).toHaveCount(0)

  await page.getByRole('button', { name: 'Nuevo límite' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Nuevo límite operativo' })
  await dialogo.getByRole('button', { name: 'Solicitar aprobación' }).click()
  await expect(dialogo.getByText('Elige el tipo de transacción.')).toBeVisible()
  await expect(dialogo.getByText('Define al menos uno de los tres límites.')).toBeVisible()

  await dialogo.getByLabel('Tipo de transacción').selectOption('Retiro')
  await dialogo.getByLabel('Canal').selectOption('2')
  await dialogo.getByLabel('Alcance').selectOption('002')
  await dialogo.getByLabel('Grupo de usuarios (opcional)').selectOption('3')
  await dialogo.getByLabel('Pide aprobación desde').fill('800')
  await dialogo.getByLabel('Máximo por operación').fill('500')
  await dialogo.getByLabel('Vigente desde').fill('2027-01-01')
  await dialogo.getByRole('button', { name: 'Solicitar aprobación' }).click()
  await expect(dialogo.getByText('El monto que pide aprobación no puede superar el máximo por operación.')).toBeVisible()
  expect(escrituras).toHaveLength(0)

  await dialogo.getByLabel('Máximo por operación').fill('1.500,00')
  await dialogo.getByRole('button', { name: 'Solicitar aprobación' }).click()
  await expect(dialogo).toBeHidden()
  await expect(page.getByText('Solicitud #81 pendiente de aprobación.')).toBeVisible()
  expect(escrituras).toEqual([{
    metodo: 'POST',
    recurso: '/parametros/limites-operacion',
    body: {
      codigoTipoTransaccion: 'Retiro', idCanal: 2, grupoId: 3, idAgencia: '002',
      montoRequiereAprobacion: '800.00', montoMaximoOperacion: '1500.00', montoMaximoDiario: null,
      vigenciaDesde: '2027-01-01', vigenciaHasta: null,
    },
  }])
})

test('un límite vigente se sustituye desde una fecha futura y la aprobación muestra el cambio', async ({ page }) => {
  const { escrituras } = await preparar(page, { roles: ['ADMIN'] })
  await page.goto('/parametros/limites-operacion')
  await tabla(page).getByRole('button', { name: /^Programar cambio: Retiro · Ventanilla/ }).click()
  const dialogo = page.getByRole('dialog', { name: 'Programar cambio del límite' })
  await expect(dialogo.getByLabel('Tipo de transacción')).toHaveCount(0)
  await dialogo.getByLabel('Máximo por operación').fill('350')
  await dialogo.getByLabel('Vigente desde').fill('2026-12-15')
  await dialogo.getByRole('button', { name: 'Solicitar aprobación' }).click()
  await expect(dialogo.getByText('Este límite ya rige: el cambio empieza desde una fecha futura.')).toBeVisible()

  await dialogo.getByLabel('Vigente desde').fill('2027-01-01')
  await dialogo.getByRole('button', { name: 'Solicitar aprobación' }).click()
  await expect(page.getByText('Solicitud #82 pendiente de aprobación.')).toBeVisible()
  expect(escrituras).toEqual([{
    metodo: 'PATCH',
    recurso: '/parametros/limites-operacion/7',
    body: { montoRequiereAprobacion: '200.00', montoMaximoOperacion: '350.00', montoMaximoDiario: '500.00', vigenciaDesde: '2027-01-01', vigenciaHasta: null },
  }])

  await page.getByRole('link', { name: 'Consultar solicitud' }).click()
  await expect(page.getByText('Cambio de límite operativo · Retiro · canal 1 · agencia 001 · Agencia 001')).toBeVisible()
  const cambio = page.getByRole('region', { name: 'Cambio propuesto' })
  await expect(cambio.getByRole('rowheader', { name: /Máximo por operación/ })).toBeVisible()
  await expect(cambio.getByText(/\$\s?350,00/)).toBeVisible()
})

test('un rechazo del backend se explica y deja corregir', async ({ page }) => {
  await preparar(page, { roles: ['ADMIN'], rechazo: 'VIGENCIA_SOLAPADA' })
  await page.goto('/parametros/limites-operacion')
  await page.getByRole('button', { name: 'Nuevo límite' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Nuevo límite operativo' })
  await dialogo.getByLabel('Tipo de transacción').selectOption('Retiro')
  await dialogo.getByLabel('Canal').selectOption('1')
  await dialogo.getByLabel('Alcance').selectOption('001')
  await dialogo.getByLabel('Máximo diario').fill('900')
  await dialogo.getByLabel('Vigente desde').fill('2026-12-20')
  await dialogo.getByRole('button', { name: 'Solicitar aprobación' }).click()
  await expect(dialogo.getByText('Ya hay otro límite activo para el mismo tipo, canal y alcance en esas fechas.')).toBeVisible()
  await expect(dialogo.getByRole('button', { name: 'Solicitar aprobación' })).toBeEnabled()
})

test('sin grupos configurados, o si no se pueden consultar, el alta sigue sin grupo y lo explica', async ({ page }) => {
  const { escrituras } = await preparar(page, { roles: ['ADMIN'], grupos: [] })
  await page.goto('/parametros/limites-operacion')
  await page.getByRole('button', { name: 'Nuevo límite' }).click()
  let dialogo = page.getByRole('dialog', { name: 'Nuevo límite operativo' })
  await expect(dialogo.getByLabel('Grupo de usuarios (opcional)')).toBeDisabled()
  await expect(dialogo.getByText('La institución no tiene grupos configurados.')).toBeVisible()
  await dialogo.getByLabel('Tipo de transacción').selectOption('Retiro')
  await dialogo.getByLabel('Canal').selectOption('1')
  await dialogo.getByLabel('Máximo diario').fill('900')
  await dialogo.getByLabel('Vigente desde').fill('2026-12-20')
  await dialogo.getByRole('button', { name: 'Solicitar aprobación' }).click()
  await expect(dialogo).toBeHidden()
  expect(escrituras).toEqual([expect.objectContaining({ body: expect.objectContaining({ grupoId: null, idAgencia: null }) })])

  await page.unrouteAll()
  await preparar(page, { roles: ['ADMIN'], grupos: 'falla' })
  await page.reload()
  await page.getByRole('button', { name: 'Nuevo límite' }).click()
  dialogo = page.getByRole('dialog', { name: 'Nuevo límite operativo' })
  await expect(dialogo.getByText(/^No pudimos consultar los grupos/)).toBeVisible()
  await expect(dialogo.getByLabel('Grupo de usuarios (opcional)')).toBeDisabled()
})

test('con el catálogo real de canales, Retiro ofrece VENT y ATM y el grupo se puede elegir', async ({ page }) => {
  await preparar(page, { roles: ['ADMIN'], grupos: [{ grupoId: 3, roles: ['CAJERO', 'SUPERVISOR'] }, { grupoId: 5, roles: ['ASESOR'] }] })
  await page.goto('/parametros/limites-operacion')
  await page.getByRole('button', { name: 'Nuevo límite' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Nuevo límite operativo' })
  await dialogo.getByLabel('Tipo de transacción').selectOption('Retiro')
  const canal = dialogo.getByLabel('Canal')
  await expect(canal.getByRole('option')).toHaveText(['Selecciona', 'Cajero automático', 'Procesos internos', 'Ventanilla'])
  await canal.selectOption({ label: 'Ventanilla' })
  await canal.selectOption({ label: 'Cajero automático' })
  await expect(canal).toHaveValue('2')
  const grupo = dialogo.getByLabel('Grupo de usuarios (opcional)')
  await expect(grupo).toBeEnabled()
  await expect(grupo.getByRole('option')).toHaveCount(3)
  await grupo.selectOption('5')
  await expect(grupo).toHaveValue('5')
})

test('si el catálogo de canales falla, el diálogo lo dice en lugar de mostrar el selector vacío', async ({ page }) => {
  await preparar(page, { roles: ['ADMIN'], canalesFallan: true })
  await page.goto('/parametros/limites-operacion')
  await page.getByRole('button', { name: 'Nuevo límite' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Nuevo límite operativo' })
  await expect(dialogo.getByText(/^No pudimos consultar los canales:/)).toBeVisible()
  await expect(dialogo.getByLabel('Canal')).toHaveAttribute('aria-invalid', 'true')
})

test('el supervisor consulta sin escribir y el administrador fuera de la Matriz recibe la indicación', async ({ page }) => {
  const { consultas } = await preparar(page, { roles: ['SUPERVISOR'] })
  await page.goto('/parametros/limites-operacion')
  await expect(tabla(page).getByRole('row')).toHaveCount(4)
  await expect(page.getByRole('button', { name: 'Nuevo límite' })).toHaveCount(0)
  await expect(tabla(page).getByRole('button')).toHaveCount(0)
  expect(consultas).toEqual([null])

  await page.unrouteAll()
  await preparar(page, { roles: ['ADMIN'], matriz: false })
  await page.goto('/parametros/limites-operacion')
  await expect(page.getByText('Para solicitar altas o cambios de límites, trabaja desde la Matriz.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Nuevo límite' })).toHaveCount(0)
})
