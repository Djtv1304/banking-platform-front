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

const plan = {
  idPlan: IdPlan, hashPlan: HashPlan, versionObjetivo: '0000000000000042',
  contenido: JSON.stringify({ ...entrada, IdPlan, PreparadoPor: 91, Alcance: 'EFECTIVO_AHORRO' }),
}
const aprobaciones = '/api/v1/aprobaciones'
const solicitud = aprobaciones + '/37'
const codigoCorte = 'CON-CORTE-E201'

type Opciones = {
  matriz?: boolean
  roles?: string[]
  propia?: boolean
  recuperacion?: boolean
  rechazarMatriz?: boolean
  falloPreparacion?: boolean
  estadoInicial?: 'Pendiente' | 'Aprobada'
  otraOperacion?: boolean
  ejecucionGana?: boolean
}

async function simular(page: Page, permisos: string[], opciones: Opciones = {}) {
  const peticiones: { metodo: string; ruta: string; datos: unknown }[] = []
  const bandejas: string[] = []
  let idAgencia = opciones.matriz === false ? '002' : '001'
  let estado: string = opciones.estadoInicial ?? 'Pendiente'
  let codigoError: string | null = null
  let falloPreparacion = opciones.falloPreparacion
  const solicitante = { sujeto: opciones.propia ? 'user_e201' : 'user_preparador', nombre: 'Preparador QA', idInterno: 91 }
  const agencias = ['001', '002'].map(id => ({ idAgencia: id, codigo: id, estado: 'A' }))
  const resumen = () => ({
    idSolicitud: 37, codigoTransaccion: opciones.otraOperacion ? 'PAR-EDITAR' : codigoCorte,
    tipoObjetivo: opciones.otraOperacion ? 'Parametro' : 'E201.PlanCorte', idObjetivo: opciones.otraOperacion ? '1' : IdPlan,
    idAgencia: null, estado, solicitante, resolutor: null,
    fechaSolicitud: '2026-12-16T20:00:00Z', fechaResolucion: null, comentario: null, codigoError,
    puedeAprobar: estado === 'Pendiente' && !opciones.propia,
    puedeRechazar: estado === 'Pendiente' && !opciones.propia,
    puedeCancelar: estado === 'Pendiente' && opciones.propia === true,
  })
  await page.route('**/api/v1/**', async route => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname
    const matriz = idAgencia === '001'
    if (path.endsWith('/auth/me')) return route.fulfill({ json: {
      idUsuario: 'user_e201', nombre: 'Contador QA', email: 'qa@example.invalid', idOrganizacion: 'org_qa',
      roles: opciones.roles ?? ['CONTADOR'], permisos, idAgencia, autorizacion: { activa: true, version: 'a'.repeat(64), funciones: [], rutas: [] },
    } })
    const contexto = () => ({
      idAgencia, agenciaEsMatriz: matriz, idAgenciaPrincipal: '001', agenciasAsignadas: agencias,
      agenciasPermitidas: agencias, requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false,
    })
    if (path.endsWith('/auth/agencias')) return route.fulfill({ json: contexto() })
    if (path.endsWith('/auth/agencia-activa')) {
      idAgencia = req.postDataJSON().idAgencia
      return route.fulfill({ json: contexto() })
    }
    if (path === aprobaciones + '/accesos') return route.fulfill({ json: { puedeVer: true, puedeSolicitar: true, pendientesParaMi: 1, diasResaltar: 2 } })
    if (path === aprobaciones + '/notificaciones') return route.fulfill({ json: { items: [], total: 0 } })
    if (path === aprobaciones) {
      bandejas.push(url.searchParams.get('bandeja') ?? '')
      const items = matriz || opciones.otraOperacion ? [resumen()] : []
      return route.fulfill({ json: { items, total: items.length, page: 1, pageSize: 20, pendientesParaMi: 1, diasResaltar: 2 } })
    }
    if (path.startsWith(api) || path.startsWith(solicitud)) {
      peticiones.push({ metodo: req.method(), ruta: path, datos: req.postDataJSON() })
      if ((!matriz || opciones.rechazarMatriz) && !opciones.otraOperacion) {
        return route.fulfill({ status: 403, json: { code: 'ACCESO_EXCLUSIVO_MATRIZ' } })
      }
      if (path === api && req.method() === 'POST') {
        if (falloPreparacion) {
          falloPreparacion = false
          return route.fulfill({ status: 503, json: { code: 'NO_DISPONIBLE' } })
        }
        return route.fulfill({ status: 202, json: {
          idPlan: IdPlan, hashPlan: HashPlan, versionObjetivo: plan.versionObjetivo,
          idSolicitud: 37, estado, requiereAprobacion: estado === 'Pendiente',
        } })
      }
      if (path === api + '/' + IdPlan && req.method() === 'GET') return route.fulfill({ json: plan })
      if (path === solicitud && req.method() === 'GET') return route.fulfill({ json: {
        ...resumen(), antes: {}, despues: { idPlan: IdPlan },
        eventos: [{ estadoAnterior: null, estadoNuevo: estado, responsable: null, comentario: 'Evento QA', fechaEvento: '2026-12-16T20:00:00Z' }],
      } })
      if (path === solicitud + '/aprobar') {
        estado = opciones.recuperacion ? 'Aprobada' : 'Ejecutada'
        if (opciones.recuperacion) return route.fulfill({ status: 503, json: { code: 'APROBACION_PENDIENTE_RECUPERACION' } })
      } else if (path === solicitud + '/cancelar') {
        estado = 'Cancelada'
      } else if (path === solicitud + '/revocar') {
        if (opciones.ejecucionGana) {
          estado = 'Ejecutada'
          return route.fulfill({ status: 409, json: { code: 'SOLICITUD_NO_PENDIENTE', detail: 'Consulta el estado de la solicitud.' } })
        }
        estado = 'Fallida'
        codigoError = 'CORTE_REVOCADO'
      } else {
        return route.fulfill({ status: 404, json: { code: 'NO_SIMULADO' } })
      }
      return route.fulfill({ json: { idSolicitud: 37, estado } })
    }
    return route.fulfill({ status: 404, json: { code: 'NO_SIMULADO' } })
  })
  return { peticiones, bandejas }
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
}


const detalle = '/aprobaciones/37'

async function decidir(page: Page, accion: string, comentario: string, obligatorio = true) {
  await page.getByRole('button', { name: accion, exact: true }).click()
  const dialogo = page.getByRole('dialog')
  const boton = dialogo.getByRole('button', { name: accion, exact: true })
  if (obligatorio) {
    await boton.click()
    await expect(dialogo.getByRole('alert')).toContainText('Escribe un comentario.')
  }
  await dialogo.getByLabel(/Comentario/).fill(comentario)
  await boton.click()
}

test('al reintentar una preparación conserva el cuerpo y enlaza la solicitud central', async ({ page }) => {
  const { peticiones } = await simular(page, [preparar], { propia: true, falloPreparacion: true })
  await page.goto(ruta)
  await prepararPlan(page)
  await page.getByRole('button', { name: 'Reintentar preparación' }).click()
  await expect(page.getByText(HashPlan, { exact: true })).toBeVisible()
  expect(peticiones).toEqual(Array(2).fill({ ruta: api, metodo: 'POST', datos: entrada }))
  await page.getByRole('link', { name: 'Ver solicitud en aprobaciones' }).click()
  await expect(page).toHaveURL(/\/aprobaciones\/37$/)
  await expect(page.getByRole('heading', { name: 'Solicitud #37' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Aprobar', exact: true })).toHaveCount(0)
})

test('revisa el manifiesto en la bandeja y aprueba con la huella del servidor', async ({ page }) => {
  const { peticiones } = await simular(page, [aprobar])
  await page.goto('/aprobaciones')
  await page.getByRole('link', { name: '#37' }).click()
  await expect(page.getByText(HashPlan, { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Conciliación de ahorro' })).toBeVisible()
  await decidir(page, 'Aprobar', 'Verificado')
  await expect(page.getByText(/Corte ejecutado/)).toBeVisible()
  expect(peticiones.filter(p => p.metodo === 'POST')).toEqual([
    { ruta: solicitud + '/aprobar', metodo: 'POST', datos: { hashPlan: HashPlan, comentario: 'Verificado' } },
  ])
})

test('el preparador cancela con comentario y sin consultar el manifiesto congelado', async ({ page }) => {
  const { peticiones } = await simular(page, [preparar], { propia: true })
  await page.goto(detalle)
  await decidir(page, 'Cancelar solicitud', 'Corregir evidencia', false)
  await expect(page.getByText(/Solicitud cancelada/)).toBeVisible()
  expect(peticiones.filter(p => p.metodo === 'POST')).toEqual([
    { ruta: solicitud + '/cancelar', metodo: 'POST', datos: { comentario: 'Corregir evidencia' } },
  ])
  expect(peticiones.some(p => p.ruta.startsWith(api))).toBe(false)
})

test('recupera el estado Aprobada y revoca el corte sin efecto', async ({ page }) => {
  const { peticiones, bandejas } = await simular(page, [aprobar], { recuperacion: true })
  await page.goto(detalle)
  await decidir(page, 'Aprobar', 'Verificado')
  await expect(page.getByText(/ejecución o el cierre sigue en recuperación/)).toBeVisible()
  await expect(page.getByText(/Corte ejecutado/)).toHaveCount(0)
  await page.getByRole('link', { name: 'Volver a aprobaciones' }).click()
  await page.getByRole('button', { name: 'Cortes aprobados' }).click()
  await page.getByRole('link', { name: '#37' }).click()
  expect(bandejas).toContain('aprobadas')
  await decidir(page, 'Revocar corte', 'Revocar por recuperación')
  await expect(page.getByText(/Solicitud cerrada sin efecto contable/)).toBeVisible()
  await expect(page.getByText(/CORTE_REVOCADO/)).toBeVisible()
  expect(peticiones.filter(p => p.ruta.endsWith('/revocar'))).toEqual([
    { ruta: solicitud + '/revocar', metodo: 'POST', datos: { comentario: 'Revocar por recuperación' } },
  ])
})

test('al perder la revocación muestra el estado ejecutado y su historial', async ({ page }) => {
  await simular(page, [aprobar], { estadoInicial: 'Aprobada', ejecucionGana: true })
  await page.goto(detalle)
  await decidir(page, 'Revocar corte', 'Revocar por recuperación')
  await expect(page.getByText(/Corte ejecutado/)).toBeVisible()
  await expect(page.getByText('Evento QA')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Revocar corte' })).toHaveCount(0)
})

test('ADMIN con permiso y sin rol CONTADOR queda fuera de la preparación', async ({ page }) => {
  const { peticiones } = await simular(page, [preparar], { roles: ['ADMIN'] })
  await page.goto(ruta)
  await expect(page).toHaveURL(/\/$/)
  expect(peticiones).toHaveLength(0)
})

test('un 403 del servidor solicita la selección de Matriz', async ({ page }) => {
  const { peticiones } = await simular(page, [aprobar], { rechazarMatriz: true })
  await page.goto(detalle)
  await expect(page.getByText(/Selecciona una agencia Matriz activa/)).toBeVisible()
  expect(peticiones.some(p => p.ruta.startsWith(api))).toBe(false)
})

test('las otras operaciones conservan la aprobación con solo comentario fuera de Matriz', async ({ page }) => {
  const { peticiones } = await simular(page, [], { matriz: false, otraOperacion: true })
  await page.goto(detalle)
  await decidir(page, 'Aprobar', '', false)
  await expect(page.getByText('Se aplicó el cambio.')).toBeVisible()
  expect(peticiones.filter(p => p.metodo === 'POST')).toEqual([
    { ruta: solicitud + '/aprobar', metodo: 'POST', datos: { comentario: '' } },
  ])
})


test('al cambiar de agencia se cierra el manifiesto y se actualiza la bandeja', async ({ page }) => {
  const { bandejas } = await simular(page, [aprobar])
  await page.goto(detalle)
  await expect(page.getByText(HashPlan, { exact: true })).toBeVisible()
  await page.getByRole('combobox', { name: 'Seleccionar agencia operativa' }).selectOption('002')
  await page.getByRole('button', { name: 'Cambiar', exact: true }).click()
  await expect(page.getByText(/Selecciona una agencia Matriz activa/)).toBeVisible()
  await expect(page.getByText(HashPlan, { exact: true })).toHaveCount(0)
  await page.goto('/aprobaciones')
  await expect(page.getByText('No hay solicitudes en esta bandeja.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cortes aprobados' })).toHaveCount(0)
  expect(bandejas).toContain('pendientes')
})
