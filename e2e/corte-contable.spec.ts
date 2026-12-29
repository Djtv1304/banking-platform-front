import { expect, test, type Page } from '@playwright/test'

import { seguroDePrueba } from '../src/features/contabilidad/lib/seguro-depositos.fixture'

const ruta = '/contabilidad/reclasificacion'
const api = '/api/v1/contabilidad/cortes-e201'
const preparar = 'con-reclasificacion-preparar'
const aprobar = 'con-reclasificacion-aprobar'
const IdPlan = '0679d652-a051-4b64-b749-cd7b40aeed65'
const HashPlan = 'AB12'.repeat(16)
const entrada = {
  IdCorte: '14d3a014-b8fc-4f55-8963-b9c07e5e98fa', FechaCorte: '2026-11-30',
  NumeroAsiento: 'CORTE-01', IdFechaContable: 15, IdAgencia: '001',
  Controles: ['11010505', '11010510', '11010515', '21013505', '21013510'].map((CodigoAuxiliar, i) => ({
    CodigoAuxiliar, IdCustodio: 'C' + i, Fuente: 'Libro QA', Evidencia: 'Acta QA', Monto: String(i),
  })),
  ConciliacionAhorro: { Libro210135: "7", LibroPN: "3", LibroPJ: "4", OperativoPN: "3", OperativoPJ: "4", LineasSinMapeo: 0, EsEnsayo: false, Evidencia: 'Conciliación QA' },
}

const contexto = {
  idAgencia: '001', idFechaContable: 15, fechaContable: entrada.FechaCorte, fechaCaptura: '2026-11-30T18:30:00Z',
  libro110105: '3', libro210135: '7', lineasSinMapeo: 0, diferenciaEfectivo: '0', diferenciaAhorro: '0',
  auxiliares: entrada.Controles.map(c => ({ codigoAuxiliar: c.CodigoAuxiliar, saldoContable: c.Monto, saldoOperativo: c.Monto })),
  custodios: entrada.Controles.slice(0, 3).map((c, i) => ({
    codigoAuxiliar: c.CodigoAuxiliar, idCustodio: c.IdCustodio, nombre: 'Custodio QA ' + i, saldoOperativo: c.Monto,
  })),
}
const controles = {
  controlesFisicos: entrada.Controles.slice(0, 3).map(c => ({
    codigoAuxiliar: c.CodigoAuxiliar, idCustodio: c.IdCustodio, monto: Number(c.Monto), fuente: c.Fuente, evidencia: c.Evidencia,
  })),
  evidenciaConciliacion: 'Conciliación QA',
}

const plan = {
  idPlan: IdPlan, hashPlan: HashPlan, versionObjetivo: '0000000000000042',
  contenido: JSON.stringify({ ...entrada, ContextoSistema: contexto, IdPlan, PreparadoPor: 91, Alcance: 'EFECTIVO_AHORRO' }),
}
const aprobaciones = '/api/v1/aprobaciones'
const solicitud = aprobaciones + '/37'
const codigoCorte = 'CON-CORTE-E201'
const controlAnual = '/api/v1/contabilidad/redenciones-aportes/control-anual'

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
  fechaContable?: boolean
  consultarCierres?: boolean
  feriados?: boolean
  plataforma?: boolean
  conDiferencias?: boolean
}

async function simular(page: Page, permisos: string[], opciones: Opciones = {}) {
  const peticiones: { metodo: string; ruta: string; datos: unknown }[] = []
  const bandejas: string[] = []
  const claves: (string | null)[] = []
  let idAgencia = opciones.matriz === false ? '002' : '001'
  let estado: string = opciones.estadoInicial ?? 'Pendiente'
  let codigoError: string | null = null
  let falloPreparacion = opciones.falloPreparacion
  let estadosAprobados = false
  const feriados: Array<{ idFeriado: number; nombre: string; fechaDesde: string; fechaHasta: string;
    fechaOriginal: string | null; motivoTraslado: string | null; esTrasladado: boolean;
    festivaNacional: boolean; idCiudad: number | null }> = [
    { idFeriado: 12, nombre: 'Feriado anterior', fechaDesde: '2026-11-26', fechaHasta: '2026-11-26',
      fechaOriginal: null, motivoTraslado: null, esTrasladado: false, festivaNacional: true, idCiudad: null },
    { idFeriado: 13, nombre: 'Feriado local', fechaDesde: '2026-12-07', fechaHasta: '2026-12-07',
      fechaOriginal: null, motivoTraslado: null, esTrasladado: false, festivaNacional: false, idCiudad: 3 },
  ]
  const solicitante = { sujeto: opciones.propia ? 'user_e201' : 'user_preparador', nombre: 'Preparador QA', idInterno: 91 }
  const admin = opciones.roles?.includes('ADMIN') && !opciones.roles.includes('CONTADOR')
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
      idUsuario: 'user_e201', nombre: 'Contador QA', email: 'qa@example.invalid', idOrganizacion: 'org_qa', administradorPlataforma: opciones.plataforma ?? false,
      roles: opciones.roles ?? ['CONTADOR'], permisos, idAgencia, autorizacion: { activa: true, version: 'a'.repeat(64), funciones: opciones.fechaContable ? ['contabilidad.fecha.consultar', 'contabilidad.cierreMensual.solicitar',
        ...(opciones.consultarCierres ? ['contabilidad.cierre.consultar', 'contabilidad.cierreMensual.consultar', 'contabilidad.seguroDepositos.consultar'] : [])] : [], rutas: [] },
    } })
    const contextoAgencia = () => ({
      idAgencia, agenciaEsMatriz: matriz, idAgenciaPrincipal: '001', agenciasAsignadas: agencias,
      agenciasPermitidas: agencias, requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false,
    })
    if (opciones.fechaContable && path.endsWith('/fechas-contables/actual')) return route.fulfill({ json: {
      idFechaContable: 15, fecha: '2026-11-30', esDiaContable: true, esFeriado: false, esFinDeSemana: false, horaCorte: '18:00:00',
    } })
    if (opciones.consultarCierres && req.method() === 'GET') {
      const pasos = [{ codigo: 'JORNADAS_ABIERTAS', nombre: 'Jornadas de caja cerradas', estado: 'FALLIDO', cantidad: 1, detalle: 'Queda una jornada abierta.' }]
      if (path.endsWith('/cierres-diarios/pendiente')) return route.fulfill({ json: {
        fecha: '2026-11-27', idFechaContable: 14, primerCierre: false, ultimoCerrado: '2026-11-26', puedeCerrar: false, pasos,
      } })
      if (path.endsWith('/periodos/2026/10/cierre')) return route.fulfill({ json: {
        anio: 2026, mes: 10, estado: 'ABIERTO', fechaCierre: null, puedeSolicitar: false, pasos, solicitud: null,
      } })
      if (path.endsWith('/periodos/2026/10/seguro-depositos')) return route.fulfill({ json: seguroDePrueba({ mes: 10, fechaCorte: '2026-10-30' }) })
      if (path.endsWith('/cuentas-contables')) return route.fulfill({ json: [] })
    }
    if (opciones.feriados && path === '/api/v1/catalogos/paises/ECU/ciudades') return route.fulfill({ json: [
      { idCiudad: 1, codigoPais: 'ECU', nombre: 'Quito', provincia: 'Pichincha' },
      { idCiudad: 3, codigoPais: 'ECU', nombre: 'Guayaquil', provincia: 'Guayas' },
    ] })
    if (opciones.feriados && path.startsWith('/api/v1/parametros/feriados')) {
      if (req.method() === 'GET') return route.fulfill({ json: feriados })
      const datos = req.postDataJSON()
      peticiones.push({ metodo: req.method(), ruta: path, datos })
      if (req.method() === 'POST') {
        const feriado = { idFeriado: 14, fechaOriginal: null, motivoTraslado: null, esTrasladado: false,
          festivaNacional: datos.idCiudad === undefined, idCiudad: null, ...datos }
        feriados.push(feriado)
        return route.fulfill({ status: 201, json: feriado })
      }
      if (req.method() === 'PATCH') {
        Object.assign(feriados[2], datos)
        return route.fulfill({ json: feriados[2] })
      }
      if (req.method() === 'DELETE') {
        feriados.pop()
        return route.fulfill({ status: 204 })
      }
    }
    if (opciones.consultarCierres && req.method() === 'GET') {
      const pasos = [{ codigo: 'JORNADAS_ABIERTAS', nombre: 'Jornadas de caja cerradas', estado: 'FALLIDO', cantidad: 1, detalle: 'Queda una jornada abierta.' }]
      if (path.endsWith('/cierres-diarios/pendiente')) return route.fulfill({ json: {
        fecha: '2026-11-27', idFechaContable: 14, primerCierre: false, ultimoCerrado: '2026-11-26', puedeCerrar: false, pasos,
      } })
      if (path.endsWith('/periodos/2026/10/cierre')) return route.fulfill({ json: {
        anio: 2026, mes: 10, estado: 'ABIERTO', fechaCierre: null, puedeSolicitar: false, pasos, solicitud: null,
      } })
      if (path.endsWith('/periodos/2026/10/seguro-depositos')) return route.fulfill({ json: seguroDePrueba({ mes: 10, fechaCorte: '2026-10-30' }) })
      if (path.endsWith('/cuentas-contables')) return route.fulfill({ json: [] })
    }
    if (opciones.feriados && path.includes('/fechas-contables/')) {
      const fecha = path.split('/').at(-1) ?? ''
      const esFeriado = feriados.some(f => f.festivaNacional && f.fechaDesde <= fecha && fecha <= f.fechaHasta)
      return route.fulfill({ json: { idFechaContable: 16, fecha, esFeriado, esDiaContable: !esFeriado,
        esFinDeSemana: false, horaCorte: '18:00:00' } })
    }
    if (opciones.fechaContable && path === controlAnual) {
      peticiones.push({ metodo: req.method(), ruta: path, datos: null })
      if (!matriz || opciones.rechazarMatriz) return route.fulfill({ status: 403, json: { code: 'ACCESO_EXCLUSIVO_MATRIZ' } })
      return route.fulfill({ json: {
        anio: 2026, fechaContable: '2026-11-30', cierreEjercicioAnterior: '2025-12-31',
        estadosAprobados, fechaAprobacionEstados: estadosAprobados ? '2026-05-12' : null,
        aplicaTope: true, capitalReferencia: '500000.00', porcentaje: '5', topeAnual: '25000.00',
        montoAsignado: '5000.00', montoUtilizado: '3000.00', saldoRestante: '22000.00', saldoPorAsignar: '20000.00',
        distribucionPorAgencia: [{ idAgencia: '001', asignado: '5000.00', pagado: '3000.00', solicitudes: 2 }],
        bloqueos: estadosAprobados ? [] : [{ codigo: 'ESTADOS_PENDIENTES', detalle: 'Falta la aprobación de estados financieros.' }],
      } })
    }
    if (opciones.fechaContable && path.endsWith('/aprobacion-estados') && req.method() === 'POST') {
      peticiones.push({ metodo: req.method(), ruta: path, datos: req.postDataJSON() })
      estadosAprobados = true
      return route.fulfill({ status: 201, json: {} })
    }
    if (path.endsWith('/auth/agencias')) return route.fulfill({ json: contextoAgencia() })
    if (path.endsWith('/auth/agencia-activa')) {
      idAgencia = req.postDataJSON().idAgencia
      return route.fulfill({ json: contextoAgencia() })
    }
    const pendientesParaMi = admin ? 0 : 1
    if (path === aprobaciones + '/accesos') return route.fulfill({ json: { puedeVer: true, puedeSolicitar: true, pendientesParaMi, diasResaltar: 2 } })
    if (path === aprobaciones + '/notificaciones') return route.fulfill({ json: { items: [], total: 0 } })
    if (path === aprobaciones + '/historial/busqueda') {
      const filtro = req.postDataJSON()
      const items = matriz ? [
        { ...resumen(), aprobador: null, antiguedadDias: 3, vencida: true, resultadoEjecucion: null },
        { ...resumen(), idSolicitud: 38, estado: 'Ejecutada', aprobador: solicitante, antiguedadDias: 0,
          vencida: false, resultadoEjecucion: null, fechaResolucion: '2026-12-17T20:00:00Z' },
        { ...resumen(), idSolicitud: 39, codigoTransaccion: 'PAR-EDITAR', aprobador: null, antiguedadDias: 0,
          vencida: false, resultadoEjecucion: null },
      ].filter(item => (!filtro.estado || item.estado === filtro.estado)
        && (!filtro.operacion || item.codigoTransaccion === filtro.operacion)) : []
      return route.fulfill({ json: { items, total: items.length, page: 1, pageSize: 20, diasAlerta: 2 } })
    }
    if (path === aprobaciones + '/indicadores') return route.fulfill({ json: {
      ...req.postDataJSON(), agencia: null, total: 2, porOperacion: [], porcentajeAprobadas: 50,
      porcentajeRechazadas: 0, medianaResolucionHoras: null, resueltasPorRelevo: 0,
    } })
    if (path === aprobaciones) {
      const bandeja = url.searchParams.get('bandeja') ?? ''
      bandejas.push(bandeja)
      const items = (matriz || opciones.otraOperacion) && !(admin && bandeja === 'pendientes') ? [resumen()] : []
      return route.fulfill({ json: { items, total: items.length, page: 1, pageSize: 20, pendientesParaMi, diasResaltar: 2 } })
    }
    if (path.startsWith(api) || path.startsWith(solicitud)) {
      peticiones.push({ metodo: req.method(), ruta: path, datos: req.postDataJSON() })
      if ((!matriz || opciones.rechazarMatriz) && !opciones.otraOperacion) {
        return route.fulfill({ status: 403, json: { code: 'ACCESO_EXCLUSIVO_MATRIZ' } })
      }
      if (path === api + '/contexto') return route.fulfill({
        json: opciones.conDiferencias ? { ...contexto, lineasSinMapeo: 1, diferenciaAhorro: '2.00' } : contexto,
      })
      if (path === api && req.method() === 'POST') {
        claves.push(req.headers()['idempotency-key'] ?? null)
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
  return { peticiones, bandejas, claves }
}
async function prepararPlan(page: Page) {
  await expect(page.getByText('Saldos del sistema')).toBeVisible()
  await page.screenshot({ path: 'test-results/enquo/corte.png', fullPage: true, animations: 'disabled' })
  for (const [i, c] of controles.controlesFisicos.entries()) {
    const grupo = page.getByRole('group', { name: new RegExp('Custodio QA ' + i) })
    const monto = grupo.getByLabel('Monto contado (USD)')
    if (i === 0) {
      await monto.evaluate(input => {
        const clipboardData = new DataTransfer()
        clipboardData.setData('text/plain', '1e3')
        input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
      })
      await expect(monto).toHaveValue('')
      await expect(grupo.getByRole('status')).toContainText('Ingresa un monto válido')
    }
    await monto.fill(String(c.monto))
    await grupo.getByLabel('Fuente').fill(c.fuente)
    await grupo.getByLabel('Evidencia').fill(c.evidencia)
  }
  await page.getByLabel('Evidencia de conciliación').fill('Conciliación QA')
  await page.getByRole('button', { name: 'Revisar controles' }).click()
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
  const { peticiones, claves } = await simular(page, [preparar], { propia: true, falloPreparacion: true })
  await page.goto('/contabilidad/cortes-e201')
  await expect(page).toHaveURL(ruta)
  await prepararPlan(page)
  await page.getByRole('button', { name: 'Reintentar preparación' }).click()
  await expect(page.getByText(HashPlan, { exact: true })).toBeVisible()
  expect(peticiones.filter(p => p.metodo === 'POST')).toEqual(Array(2).fill({ ruta: api, metodo: 'POST', datos: controles }))
  expect(claves[0]).toMatch(/^[a-f0-9-]{36}$/)
  expect(claves[1]).toBe(claves[0])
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

test('ADMIN con permiso de preparación pero sin CONTADOR solo puede consultar', async ({ page }) => {
  const { peticiones } = await simular(page, [preparar], { roles: ['ADMIN'] })
  await page.goto(ruta)
  await expect(page.getByRole('heading', { name: 'Saldos del sistema' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Revisar controles' })).toHaveCount(0)
  expect(peticiones.map(({ metodo }) => metodo)).toEqual(['GET'])
})

test('ADMIN supervisa saldos, custodios y solicitudes desde la página de Reclasificación contable', async ({ page }) => {
  const { peticiones } = await simular(page, [], { roles: ['ADMIN'], fechaContable: true, conDiferencias: true })
  await page.goto('/contabilidad/fecha-contable')
  await expect(page.getByRole('tab', { name: /Reclasificación/ })).toHaveCount(0)
  await page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Reclasificación contable', exact: true }).click()
  await expect(page).toHaveURL(ruta)
  await expect(page.getByRole('heading', { name: 'Reclasificación contable', level: 1 })).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: 'Bloqueos del corte' })).toContainText('Hay líneas de ahorro sin mapeo.')
  await expect(page.getByRole('heading', { name: 'Saldos del sistema' })).toBeVisible()
  await expect(page.getByText('Diferencia de ahorro', { exact: true })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Saldos y diferencias por auxiliar' })).toBeVisible()
  await expect(page.getByRole('rowheader', { name: 'Custodio QA 0' })).toBeVisible()
  await expect(page.getByLabel('Monto contado (USD)')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Revisar controles' })).toHaveCount(0)

  await page.getByRole('link', { name: 'Historial de aprobaciones' }).click()
  await expect(page).toHaveURL(ruta + '?vista=historial')
  await expect(page.getByRole('row').filter({ hasText: '#37' })).toContainText('Pendiente')
  await expect(page.getByRole('row').filter({ hasText: '#38' })).toContainText('Ejecutada')
  await expect(page.getByRole('link', { name: '#39' })).toHaveCount(0)
  await expect(page.getByText(/E2-01|CON-CORTE-E201/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Antigüedad (pendientes)' }).click()
  await expect(page.getByRole('link', { name: '#38' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: '#39' })).toHaveCount(0)
  await page.getByRole('link', { name: '#37' }).click()
  await expect(page.getByText(HashPlan, { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Manifiesto de efectivo y ahorro' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^(Aprobar|Rechazar|Cancelar solicitud|Revocar corte)$/ })).toHaveCount(0)
  await page.getByRole('link', { name: 'Volver al historial de reclasificación' }).click()
  await expect(page.getByRole('heading', { name: 'Historial de solicitudes' })).toBeVisible()
  await page.getByRole('link', { name: /Aprobaciones .* pendientes para mí/ }).click()
  await page.getByRole('button', { name: /Pendientes para mí/ }).click()
  await expect(page.getByText('No hay solicitudes en esta bandeja.')).toBeVisible()
  expect(peticiones.filter(p => p.ruta.startsWith(api)).map(p => [p.metodo, p.ruta])).toEqual([
    ['GET', api + '/contexto'], ['GET', api + '/' + IdPlan],
  ])
})

test('ADMIN consulta el control anual sin registrar el acta ni distribuir el tope', async ({ page }) => {
  const { peticiones } = await simular(page, [], { roles: ['ADMIN'], fechaContable: true })
  await page.goto('/contabilidad/fecha-contable')
  await page.getByRole('tab', { name: 'Redenciones de certificados de aportación' }).click()
  await expect(page.getByText('Tope anual', { exact: true })).toBeVisible()
  await expect(page.getByText('Falta la aprobación de estados financieros.')).toBeVisible()
  await expect(page.getByRole('rowheader', { name: '001' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Registrar aprobación de estados|Distribuir el tope anual/ })).toHaveCount(0)
  expect(peticiones).toEqual([{ metodo: 'GET', ruta: controlAnual, datos: null }])
})

test('ADMIN recibe el aviso de Matriz cuando el servidor deniega las consultas', async ({ page }) => {
  await simular(page, [], { roles: ['ADMIN'], fechaContable: true, rechazarMatriz: true })
  await page.goto(ruta)
  await expect(page.getByText(/Selecciona una agencia Matriz activa/)).toBeVisible()
  await page.goto('/contabilidad/fecha-contable')
  await page.getByRole('tab', { name: 'Redenciones de certificados de aportación' }).click()
  await expect(page.getByText('Selecciona la agencia matriz para acceder a esta sección.')).toBeVisible()
})

test('fuera de Matriz, ADMIN no ve la opción ni carga el historial desde la URL directa', async ({ page }) => {
  const { peticiones } = await simular(page, [], { roles: ['ADMIN'], matriz: false })
  await page.goto(ruta + '?vista=historial')
  await expect(page.getByText('Selecciona la agencia matriz para acceder a esta sección.')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Reclasificación contable' })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Historial de solicitudes' })).toHaveCount(0)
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

test('consulta las redenciones en su pestaña y refresca el estado aprobado', async ({ page }) => {
  const { peticiones } = await simular(page, [], { fechaContable: true })
  await page.goto('/contabilidad/fecha-contable')
  await expect(page.getByRole('tablist')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Control anual de redenciones' })).toHaveCount(0)
  await page.getByRole('tab', { name: 'Redenciones de certificados de aportación' }).click()
  await expect(page.getByText('Falta la aprobación de estados financieros.')).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: '001' })).toBeVisible()
  await page.getByLabel('Fecha de aprobación').fill('2026-05-12')
  await page.getByRole('button', { name: 'Registrar aprobación de estados' }).click()
  await expect(page.getByText('Aprobación de estados registrada.')).toBeVisible()
  await expect(page.getByText('Falta la aprobación de estados financieros.')).toHaveCount(0)
  expect(peticiones.find(p => p.ruta.endsWith('/aprobacion-estados'))?.datos).toEqual({ anioEjercicio: 2025, fechaAprobacion: '2026-05-12' })
})

test('sin el permiso de plataforma registra solo feriados de una ciudad, sin tocar el calendario contable', async ({ page }) => {
  const { peticiones } = await simular(page, [], { fechaContable: true, feriados: true })
  await page.goto('/contabilidad/fecha-contable')
  await expect(page.getByText('Local: Guayaquil', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Registrar feriado' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Nombre', { exact: true }).fill('Fundación de Quito')
  await dialogo.getByLabel('Primer día de descanso').fill('2026-12-01')
  await dialogo.getByLabel('Último día de descanso').fill('2026-12-01')
  // Sin el permiso de plataforma no hay alcance que elegir: siempre es de una ciudad
  await expect(dialogo.getByLabel('Rige solo en una ciudad')).toHaveCount(0)
  await dialogo.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(dialogo.getByText('Elige la ciudad.', { exact: true })).toBeVisible()
  await dialogo.getByRole('combobox', { name: 'Ciudad' }).click()
  await page.getByRole('option', { name: 'Quito (Pichincha)' }).click()
  await dialogo.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(page.getByText('Local: Quito', { exact: true })).toBeVisible()
  const dia = page.getByRole('region', { name: 'Próximos días' }).getByRole('listitem').filter({ has: page.locator('time[datetime="2026-12-01"]') })
  await expect(dia.getByText('Hábil')).toBeVisible()
  await page.getByRole('button', { name: 'Editar Fundación de Quito' }).click()
  await expect(dialogo.getByLabel('Rige solo en una ciudad')).toHaveCount(0)
  await dialogo.getByRole('combobox', { name: 'Ciudad' }).click()
  await page.getByRole('option', { name: 'Guayaquil (Guayas)' }).click()
  await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByText('Actualizamos el feriado Fundación de Quito.')).toBeVisible()
  expect(peticiones.map(({ metodo, datos }) => ({ metodo, datos }))).toEqual([
    { metodo: 'POST', datos: { nombre: 'Fundación de Quito', fechaDesde: '2026-12-01', fechaHasta: '2026-12-01', idCiudad: 1 } },
    { metodo: 'PATCH', datos: { idCiudad: 3 } },
  ])
})

test('los errores de feriados dejan el código de soporte', async ({ page }) => {
  await simular(page, [], { fechaContable: true, feriados: true, plataforma: true })
  let consultaFalla = true
  await page.route('**/api/v1/parametros/feriados**', (route) => {
    const metodo = route.request().method()
    if (metodo === 'GET' && !consultaFalla) return route.fallback()
    const [status, code] = metodo === 'GET' ? [422, 'CONSULTA_QA'] : [409, 'OTRA_COOPERATIVA_LO_IMPIDE']
    return route.fulfill({ status, json: { code, detail: `Rechazo ${metodo}`, traceId: `qa-feriado-${metodo}` } })
  })
  await page.goto('/contabilidad/fecha-contable')
  await expect(page.getByText('qa-feriado-GET', { exact: true })).toBeVisible()
  consultaFalla = false
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await page.getByRole('button', { name: 'Eliminar Feriado local' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('button', { name: 'Eliminar', exact: true }).click()
  await expect(page.getByText('qa-feriado-DELETE', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Registrar feriado' }).click()
  await dialogo.getByLabel('Nombre', { exact: true }).fill('Feriado de prueba')
  await dialogo.getByLabel('Primer día de descanso').fill('2026-12-01')
  await dialogo.getByLabel('Último día de descanso').fill('2026-12-01')
  await dialogo.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(dialogo.getByText('Rechazo POST')).toBeVisible()
  await expect(dialogo.getByText('qa-feriado-POST', { exact: true })).toBeVisible()
})

test('el administrador de plataforma gestiona feriados nacionales futuros y refresca los próximos días', async ({ page }) => {
  const { peticiones } = await simular(page, [], { fechaContable: true, feriados: true, plataforma: true })
  await page.goto('/contabilidad/fecha-contable')
  await expect(page.getByRole('tab', { name: 'Calendario y feriados' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('Feriado anterior', { exact: true })).toBeVisible()
  await expect(page.getByText('Feriado local', { exact: true })).toBeVisible()
  await page.screenshot({ path: 'test-results/enquo/fecha.png', fullPage: true, animations: 'disabled' })
  await expect(page.getByRole('button', { name: /Editar Feriado anterior|Eliminar Feriado anterior/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Editar Feriado local|Eliminar Feriado local/ })).toHaveCount(2)
  const dia = page.getByRole('region', { name: 'Próximos días' }).getByRole('listitem').filter({ has: page.locator('time[datetime="2026-12-01"]') })
  await expect(dia.getByText('Hábil')).toBeVisible()
  await page.getByRole('button', { name: 'Registrar feriado' }).click()
  const dialogo = page.getByRole('dialog')
  await expect(dialogo.getByLabel('Rige solo en una ciudad')).not.toBeChecked()
  await dialogo.getByLabel('Nombre', { exact: true }).fill('Feriado de prueba')
  await dialogo.getByLabel('Primer día de descanso').fill('2026-12-01')
  await dialogo.getByLabel('Último día de descanso').fill('2026-12-01')
  await dialogo.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(dia.getByText('Feriado', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Editar Feriado de prueba' }).click()
  await dialogo.getByLabel('Nombre', { exact: true }).fill('Feriado actualizado')
  await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click()
  await page.getByRole('button', { name: 'Eliminar Feriado actualizado' }).click()
  await expect(page.getByRole('dialog')).toContainText('de todas las cooperativas')
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar', exact: true }).click()
  await expect(dia.getByText('Hábil')).toBeVisible()
  expect(peticiones.map(p => p.metodo)).toEqual(['POST', 'PATCH', 'DELETE'])
})

test('muestra los bloqueos de cierre y consulta el seguro del período anterior', async ({ page }) => {
  await simular(page, [], { fechaContable: true, consultarCierres: true, feriados: true })
  await page.goto('/contabilidad/fecha-contable')
  await page.getByRole('tab', { name: 'Cierre diario' }).click()
  await expect(page.getByText('Queda una jornada abierta.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cerrar día' })).toHaveCount(0)
  await page.getByRole('tab', { name: 'Cierre mensual' }).click()
  await expect(page.getByRole('button', { name: 'Solicitar cierre' })).toBeDisabled()
  await page.getByRole('tab', { name: 'Seguro de depósitos' }).click()
  await expect(page.getByRole('table', { name: 'Prima del seguro de depósitos' })).toBeVisible()
})

test('sin permiso de consulta explica las restricciones de cada pestaña', async ({ page }) => {
  await simular(page, [], { fechaContable: true, feriados: true })
  await page.goto('/contabilidad/fecha-contable')
  for (const name of ['Cierre diario', 'Cierre mensual', 'Seguro de depósitos']) {
    await page.getByRole('tab', { name }).click()
    await expect(page.getByText(/No tienes permiso para consultar/)).toBeVisible()
    await expect(page.getByRole('tabpanel').getByRole('button')).toHaveCount(0)
  }
})
