import { expect, test, type Page } from '@playwright/test'

/*
 * Bandejas del supervisor (Dotaciones y Cierres por confirmar) con respuestas simuladas que aplican el alcance
 * de develop: CAJ-02 lista las jornadas de todas las agencias a un ADMIN sin CAJERO ni ASESOR cuando no se pide
 * agencia, pero las solicitudes, cuadres y devoluciones de una jornada solo se consultan en la agencia operativa
 * (`verificar_alcance` con SUPERVISOR responde 404 JORNADA_NO_ENCONTRADA). No sustituye la prueba en Azure.
 */

type Agencia = '001' | '002' | '003'
const AGENCIAS = {
  '001': { idAgencia: '001', codigo: 'Quito Centro', nombre: 'Quito Centro', estado: 'A', principal: true },
  '002': { idAgencia: '002', codigo: 'Quito Norte', nombre: 'Quito Norte', estado: 'A', principal: false },
  '003': { idAgencia: '003', codigo: 'Cuenca', nombre: 'Cuenca', estado: 'A', principal: false },
} as const

const cajas = [
  { idCajaFisica: 18, idAgencia: '001', codigoCaja: 'CAJA001', estado: true, limiteEfectivoCaja: 8000 },
  { idCajaFisica: 19, idAgencia: '001', codigoCaja: 'CAJA002', estado: true, limiteEfectivoCaja: 8000 },
  { idCajaFisica: 30, idAgencia: '002', codigoCaja: 'NORTE-01', estado: true, limiteEfectivoCaja: 8000 },
  { idCajaFisica: 40, idAgencia: '003', codigoCaja: 'CUENCA-01', estado: true, limiteEfectivoCaja: 8000 },
]
const bovedas: Record<Agencia, { idBoveda: number; codigoBoveda: string }> = {
  '001': { idBoveda: 4, codigoBoveda: 'BOV-CENTRO' },
  '002': { idBoveda: 8, codigoBoveda: 'BOV-NORTE' },
  '003': { idBoveda: 9, codigoBoveda: 'BOV-CUENCA' },
}
const jornada = (idJornadaCaja: number, idCajaFisica: number, idAgencia: Agencia) => ({
  idJornadaCaja, idUsuario: 100 + idJornadaCaja, idCajaFisica, idAgencia, estado: 'ABIERTA',
  fechaHoraApertura: '2026-12-15T08:30:00-05:00', fechaHoraCierre: null, dineroInicial: 0,
})
const JORNADAS = [jornada(55, 18, '001'), jornada(57, 19, '001'), jornada(60, 30, '002'), jornada(70, 40, '003')]
const denominaciones = [{ idDenominacion: 1, tipoPieza: 'Billete', valor: 100, descripcion: 'Billete de 100' }]

const solicitudDotacion = (idSolicitud: number, idJornada: number, idBoveda: number, monto: number) => ({
  idSolicitud, idJornada, idBoveda, autorizadoPor: 9, fechaSolicitud: `2026-12-15T08:${30 + idSolicitud % 20}:00-05:00`,
  tipoDotacion: 'INICIAL', desglose: [{ idDenominacion: 1, cantidad: monto / 100 }], monto, observacion: null,
  estado: 'PENDIENTE', asignadaAMi: true,
})
const cuadre = (idJornadaCaja: number) => ({
  idCuadreCaja: 500 + idJornadaCaja, idJornadaCaja, saldoInicial: 5000, saldoEsperado: 5000, saldoFinalFisico: 4995,
  diferenciaDinero: -5, estadoCuadre: 'FALTANTE', idAutorizadoPor: null,
})
const devolucion = (idJornada: number, idBovedaDestino: number) => ({
  clave: `devolucion-${idJornada}`, autorizadoPor: 9, monto: 4900,
  datos: { idCuadreCaja: 500 + idJornada, idBovedaDestino, desglose: [{ idDenominacion: 1, cantidad: 49 }] },
})

/** Lo pendiente de cada jornada; la 57 queda vacía salvo que el escenario la haga fallar */
const DOTACIONES: Record<number, ReturnType<typeof solicitudDotacion>[]> = {
  55: [solicitudDotacion(31, 55, 4, 5000)],
  57: [],
  60: [solicitudDotacion(41, 60, 8, 3000)],
  70: [solicitudDotacion(51, 70, 9, 2000)],
}
const CUADRES: Record<number, ReturnType<typeof cuadre> | null> = { 55: cuadre(55), 57: null, 60: cuadre(60), 70: cuadre(70) }
const DEVOLUCIONES: Record<number, ReturnType<typeof devolucion>[]> = {
  55: [devolucion(55, 4)], 57: [], 60: [devolucion(60, 8)], 70: [devolucion(70, 9)],
}

interface Escenario {
  roles: string[]
  /** Agencia operativa con la que empieza la sesión; null exige elegirla */
  operativa: Agencia | null
  permitidas: Agencia[]
  alcanceGlobal?: boolean
  /** Agencias cuyas jornadas abiertas existen; por defecto todas */
  conJornadas?: Agencia[]
  /** La jornada 57 (agencia 001) responde 404 aunque es de la agencia operativa */
  jornada57Inexistente?: boolean
}

interface Registro {
  listados: (string | null)[]
  porJornada: string[]
  bovedas: (string | null)[]
  escrituras: { ruta: string; cuerpo: unknown }[]
}

const adminGlobal = (roles: string[]) => roles.includes('ADMIN') && !roles.includes('CAJERO') && !roles.includes('ASESOR')

async function preparar(page: Page, escenario: Escenario): Promise<Registro> {
  const registro: Registro = { listados: [], porJornada: [], bovedas: [], escrituras: [] }
  let operativa = escenario.operativa
  const resueltas = new Set<string>()
  const jornadas = JORNADAS.filter((j) => (escenario.conJornadas ?? ['001', '002', '003']).includes(j.idAgencia))
  const contexto = () => ({
    idAgencia: operativa, idAgenciaPrincipal: escenario.permitidas[0], agenciaEsMatriz: operativa === '001',
    agenciasAsignadas: escenario.permitidas.map((id) => AGENCIAS[id]),
    agenciasPermitidas: escenario.permitidas.map((id) => AGENCIAS[id]),
    requiereSeleccionAgencia: operativa === null, alcanceGlobal: escenario.alcanceGlobal ?? false,
    accesoTodasAgencias: escenario.alcanceGlobal ?? false,
  })
  const noEncontrada = { status: 404, json: { code: 'JORNADA_NO_ENCONTRADA', detail: 'La jornada no existe.' } }

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const recurso = url.pathname.replace('/api/v1', '')
    const porJornada = /^\/caja\/jornadas\/(\d+)\/(solicitudes-dotacion|cuadre|solicitudes-devolucion|cuadre\/autorizacion|devoluciones)$/.exec(recurso)
    if (porJornada) {
      const idJornada = Number(porJornada[1])
      const recursoJornada = porJornada[2]
      registro.porJornada.push(`${request.method()} ${idJornada} ${recursoJornada}`)
      const fila = jornadas.find((j) => j.idJornadaCaja === idJornada)
      // SUPERVISOR solo alcanza la agencia operativa: lo demás no existe para él
      if (!fila || fila.idAgencia !== operativa || (idJornada === 57 && escenario.jornada57Inexistente)) return route.fulfill(noEncontrada)
      if (request.method() === 'POST') {
        registro.escrituras.push({ ruta: recurso, cuerpo: request.postDataJSON() })
        resueltas.add(`${recursoJornada} ${idJornada}`)
        if (recursoJornada === 'devoluciones') return route.fulfill({ status: 201, json: { idDevolucionCaja: 700, superaLimiteMaximo: false } })
        return route.fulfill({ json: { ...cuadre(idJornada), idAutorizadoPor: 9, observaciones: 'Faltante revisado' } })
      }
      if (recursoJornada === 'solicitudes-dotacion') {
        return route.fulfill({ json: DOTACIONES[idJornada].map((s) => (resueltas.has(`dotacion ${s.idSolicitud}`) ? { ...s, estado: 'CONFIRMADA' } : s)) })
      }
      if (recursoJornada === 'cuadre') {
        const actual = CUADRES[idJornada]
        if (!actual) return route.fulfill({ status: 404, json: { code: 'CUADRE_NO_ENCONTRADO', detail: 'Sin cuadre.' } })
        return route.fulfill({ json: resueltas.has(`cuadre/autorizacion ${idJornada}`) ? { ...actual, idAutorizadoPor: 9 } : actual })
      }
      return route.fulfill({ json: resueltas.has(`devoluciones ${idJornada}`) ? [] : DEVOLUCIONES[idJornada] })
    }
    const resolucion = /^\/caja\/solicitudes-dotacion\/(\d+)\/(confirmacion|rechazo)$/.exec(recurso)
    if (resolucion) {
      const idSolicitud = Number(resolucion[1])
      const solicitud = Object.values(DOTACIONES).flat().find((s) => s.idSolicitud === idSolicitud)
      const fila = jornadas.find((j) => j.idJornadaCaja === solicitud?.idJornada)
      registro.escrituras.push({ ruta: recurso, cuerpo: request.postDataJSON() })
      if (!solicitud || fila?.idAgencia !== operativa) return route.fulfill({ status: 403, json: { code: 'SIN_ACCESO_AGENCIA', detail: 'La agencia operativa no coincide.' } })
      resueltas.add(`dotacion ${idSolicitud}`)
      if (resolucion[2] === 'confirmacion') return route.fulfill({ json: { idDotacionCaja: 900, idJornadaCaja: solicitud.idJornada, monto: solicitud.monto, bovedaBajoMinimo: false } })
      return route.fulfill({ json: { ...solicitud, estado: 'RECHAZADA', motivo: 'Monto incorrecto' } })
    }
    switch (recurso) {
      case '/institucion':
        return route.fulfill({ json: { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' } })
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'usuario_qa', nombre: 'Supervisión de prueba', email: 'supervision@example.invalid', roles: escenario.roles, permisos: [], idOrganizacion: null, idAgencia: operativa } })
      case '/auth/agencias':
        return route.fulfill({ json: contexto() })
      case '/auth/agencia-activa':
        operativa = (request.postDataJSON() as { idAgencia: Agencia }).idAgencia
        return route.fulfill({ json: contexto() })
      case '/aprobaciones/accesos':
        return route.fulfill({ json: { puedeVer: false, puedeSolicitar: false, pendientesParaMi: 0, diasResaltar: 5 } })
      case '/catalogos/denominaciones':
        return route.fulfill({ json: denominaciones })
      case '/caja/cajas-fisicas':
        return route.fulfill({ json: cajas })
      case '/boveda/bovedas': {
        const idAgencia = url.searchParams.get('idAgencia') as Agencia | null
        registro.bovedas.push(idAgencia)
        return route.fulfill({ json: idAgencia ? [{ ...bovedas[idAgencia], tipoBoveda: 'Principal', idAgencia, estado: 'A', denominaciones: [] }] : [] })
      }
      case '/caja/jornadas': {
        const pedida = url.searchParams.get('idAgencia')
        registro.listados.push(pedida)
        if (pedida === null && !adminGlobal(escenario.roles) && operativa === null) {
          return route.fulfill({ status: 403, json: { code: 'AGENCIA_NO_ASIGNADA', detail: 'Su usuario no tiene una agencia asignada.' } })
        }
        // Como agencia_de_consulta: el ADMIN global sin agencia recibe todas; los demás, la operativa
        const alcance = pedida ?? (adminGlobal(escenario.roles) ? null : operativa)
        if (alcance !== null && !adminGlobal(escenario.roles) && !escenario.permitidas.includes(alcance as Agencia)) {
          return route.fulfill({ status: 403, json: { code: 'SIN_ACCESO_AGENCIA', detail: 'No tiene acceso a esa agencia.' } })
        }
        const items = jornadas.filter((j) => alcance === null || j.idAgencia === alcance)
        return route.fulfill({ json: { items, total: items.length, page: 1, pageSize: 100 } })
      }
      default:
        return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return registro
}

const ADMIN_SUPERVISOR_CONTADOR: Escenario = { roles: ['ADMIN', 'SUPERVISOR', 'CONTADOR'], operativa: '001', permitidas: ['001', '002', '003'], alcanceGlobal: true }
const SOLO_SUPERVISOR: Escenario = { roles: ['SUPERVISOR'], operativa: '001', permitidas: ['001'] }
const SUPERVISOR_CAJERO: Escenario = { roles: ['SUPERVISOR', 'CAJERO'], operativa: '001', permitidas: ['001'] }
const MULTIAGENCIA: Escenario = { roles: ['SUPERVISOR'], operativa: '001', permitidas: ['001', '002'] }

const tarjetas = (page: Page) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 2 }) })
const sinErrorDeCarga = async (page: Page) => {
  await expect(page.getByText(/No pudimos cargar/)).toHaveCount(0)
  await expect(page.getByText(/No encontramos la jornada/)).toHaveCount(0)
}
/** Solo se consultaron jornadas de la agencia operativa */
const soloJornadasDe = (registro: Registro, ids: number[]) =>
  expect(new Set(registro.porJornada.map((linea) => Number(linea.split(' ')[1])))).toEqual(new Set(ids))

for (const [nombre, escenario] of [
  ['ADMIN + SUPERVISOR + CONTADOR', ADMIN_SUPERVISOR_CONTADOR],
  ['SUPERVISOR sin otros roles', SOLO_SUPERVISOR],
  ['SUPERVISOR + CAJERO', SUPERVISOR_CAJERO],
  ['SUPERVISOR con varias agencias', MULTIAGENCIA],
] as const) {
  test(`Dotaciones por confirmar con ${nombre} solo muestra la agencia operativa`, async ({ page }) => {
    const registro = await preparar(page, escenario)
    await page.goto('/caja/dotaciones')
    await expect(page.getByRole('heading', { name: /CAJA001 · \$\s?5[.,]000/ })).toBeVisible()
    await expect(page.getByText('Sale de BOV-CENTRO')).toBeVisible()
    await expect(page.getByText('Entra a BOV-CENTRO')).toBeVisible()
    await expect(tarjetas(page)).toHaveCount(2)
    await sinErrorDeCarga(page)
    expect(registro.listados).toEqual(['001'])
    expect(registro.bovedas.every((id) => id === '001')).toBe(true)
    soloJornadasDe(registro, [55, 57])
  })

  test(`Cierres por confirmar con ${nombre} solo muestra la agencia operativa`, async ({ page }) => {
    const registro = await preparar(page, escenario)
    await page.goto('/caja/cierres')
    await expect(page.getByRole('heading', { name: /CAJA001 · Faltante de \$\s?5[.,]00/ })).toBeVisible()
    await expect(page.getByText('Entra a BOV-CENTRO')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Autorizar diferencia' })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'Confirmar que lo recibí' })).toHaveCount(1)
    await sinErrorDeCarga(page)
    expect(registro.listados).toEqual(['001'])
    soloJornadasDe(registro, [55, 57])
  })
}

test('confirma y rechaza dotaciones de la agencia operativa', async ({ page }) => {
  const registro = await preparar(page, ADMIN_SUPERVISOR_CONTADOR)
  await page.goto('/caja/dotaciones')
  await page.getByRole('button', { name: 'Confirmar entrega' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar entrega' }).click()
  await expect(page.getByText(/Entrega confirmada: \$\s?5[.,]000[.,]00 a CAJA001/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Confirmar entrega' })).toHaveCount(0)
  await expect(page.getByText('Entra a BOV-CENTRO')).toBeVisible()
  expect(registro.escrituras.map((e) => e.ruta)).toEqual(['/caja/solicitudes-dotacion/31/confirmacion'])

  await page.unroute('**/api/v1/**')
  const otro = await preparar(page, ADMIN_SUPERVISOR_CONTADOR)
  await page.goto('/caja/dotaciones')
  await page.getByRole('button', { name: 'Rechazar' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Motivo').fill('Monto incorrecto')
  await dialogo.getByRole('button', { name: 'Rechazar' }).click()
  await expect(page.getByText('Solicitud de CAJA001 rechazada.')).toBeVisible()
  expect(otro.escrituras).toEqual([{ ruta: '/caja/solicitudes-dotacion/31/rechazo', cuerpo: { motivo: 'Monto incorrecto' } }])
})

test('autoriza la diferencia y confirma la devolución de la agencia operativa', async ({ page }) => {
  const registro = await preparar(page, ADMIN_SUPERVISOR_CONTADOR)
  await page.goto('/caja/cierres')
  await page.getByRole('button', { name: 'Autorizar diferencia' }).click()
  const autorizar = page.getByRole('dialog')
  await autorizar.getByLabel('Observación').fill('Faltante revisado')
  await autorizar.getByRole('button', { name: 'Autorizar' }).click()
  await expect(page.getByText('Diferencia de CAJA001 autorizada.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Autorizar diferencia' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Confirmar que lo recibí' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar que lo recibí' }).click()
  await expect(page.getByText(/Recibiste \$\s?4[.,]900[.,]00 de CAJA001/)).toBeVisible()
  await expect(page.getByText('No hay cierres por confirmar.')).toBeVisible()
  expect(registro.escrituras.map((e) => e.ruta)).toEqual(['/caja/jornadas/55/cuadre/autorizacion', '/caja/jornadas/55/devoluciones'])
  expect(registro.escrituras[0].cuerpo).toEqual({ observaciones: 'Faltante revisado' })
  await sinErrorDeCarga(page)
})

test('al cambiar de agencia operativa las bandejas muestran solo la nueva agencia', async ({ page }) => {
  const registro = await preparar(page, MULTIAGENCIA)
  await page.goto('/caja/dotaciones')
  await expect(page.getByRole('heading', { name: /CAJA001/ })).toHaveCount(2)

  const selector = page.getByLabel('Seleccionar agencia operativa')
  await selector.selectOption('002')
  registro.listados.length = 0
  registro.porJornada.length = 0
  registro.bovedas.length = 0

  await selector.locator('..').getByRole('button', { name: 'Cambiar', exact: true }).click()
  await expect(page).toHaveURL('/caja/dotaciones')
  await expect(page.getByRole('heading', { name: /NORTE-01 · \$\s?3[.,]000/ })).toBeVisible()
  await expect(page.getByText('Sale de BOV-NORTE')).toBeVisible()
  await expect(page.getByRole('heading', { name: /CAJA001/ })).toHaveCount(0)
  expect(registro.listados).toEqual(['002'])
  expect(registro.bovedas.every((id) => id === '002')).toBe(true)
  soloJornadasDe(registro, [60])

  await page.goto('/caja/cierres')
  await expect(page.getByRole('heading', { name: /NORTE-01 · Faltante/ })).toBeVisible()
  await expect(page.getByText('Entra a BOV-NORTE')).toBeVisible()
  await expect(page.getByRole('heading', { name: /CAJA001/ })).toHaveCount(0)
  await sinErrorDeCarga(page)
})

test('con jornadas abiertas solo en otras agencias las bandejas quedan vacías sin errores', async ({ page }) => {
  const registro = await preparar(page, { ...ADMIN_SUPERVISOR_CONTADOR, conJornadas: ['002', '003'] })
  await page.goto('/caja/dotaciones')
  await expect(page.getByText('No hay jornadas de caja abiertas en tu agencia.')).toBeVisible()
  await page.goto('/caja/cierres')
  await expect(page.getByText('No hay jornadas de caja abiertas en tu agencia.')).toBeVisible()
  await sinErrorDeCarga(page)
  expect(registro.listados).toEqual(['001', '001'])
  expect(registro.porJornada).toEqual([])
})

test('con jornadas abiertas sin pendientes las bandejas lo dicen', async ({ page }) => {
  await preparar(page, { ...SOLO_SUPERVISOR, conJornadas: ['001'] })
  await page.route('**/api/v1/caja/jornadas/55/**', (route) => {
    const ruta = new URL(route.request().url()).pathname
    if (ruta.endsWith('/cuadre')) return route.fulfill({ status: 404, json: { code: 'CUADRE_NO_ENCONTRADO', detail: 'Sin cuadre.' } })
    return route.fulfill({ json: [] })
  })
  await page.goto('/caja/dotaciones')
  await expect(page.getByText('No hay dotaciones ni devoluciones por confirmar.')).toBeVisible()
  await page.goto('/caja/cierres')
  await expect(page.getByText('No hay cierres por confirmar.')).toBeVisible()
  await sinErrorDeCarga(page)
})

test('un 404 legítimo dentro de la agencia operativa se sigue mostrando', async ({ page }) => {
  await preparar(page, { ...ADMIN_SUPERVISOR_CONTADOR, jornada57Inexistente: true })
  await page.goto('/caja/dotaciones')
  await expect(page.getByText(/No pudimos cargar las solicitudes de una ventanilla\. No encontramos la jornada/)).toBeVisible()
  await expect(page.getByRole('heading', { name: /CAJA001/ })).toHaveCount(2)

  await page.goto('/caja/cierres')
  await expect(page.getByText(/No pudimos cargar el cierre de una ventanilla/)).toBeVisible()
  await expect(page.getByRole('heading', { name: /CAJA001 · Faltante/ })).toBeVisible()
})

test('sin agencia operativa elegida no consulta jornadas de ninguna agencia', async ({ page }) => {
  const registro = await preparar(page, { ...MULTIAGENCIA, operativa: null })
  await page.goto('/caja/dotaciones')
  await expect(page.getByText('Elige tu agencia operativa para ver las ventanillas que supervisas.')).toBeVisible()
  expect(registro.listados).toEqual([])
  expect(registro.porJornada).toEqual([])
})
