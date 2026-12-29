import { expect, test, type Page } from '@playwright/test'

const agencia = { idAgencia: '001', codigo: 'MATRIZ', nombre: 'Matriz', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }
const persona = (idUsuario: number, nombres: string) => ({
  idUsuario, username: nombres.toLowerCase(), nombres, apellidos: 'QA', email: `${idUsuario}@qa.invalid`, rol: 'SUPERVISOR', roles: ['SUPERVISOR'],
  estado: 'Activo', idAgencia: '001', vinculado: true, fechaCreacion: '2026-12-01',
})

/** Primer y quinto día del mes siguiente, como pide el criterio de #882. */
function mesSiguiente() {
  const [anio, mes] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Guayaquil' }).format(new Date()).split('-').map(Number)
  const prefijo = mes === 12 ? `${anio + 1}-01` : `${anio}-${String(mes + 1).padStart(2, '0')}`
  return { desde: `${prefijo}-01`, hasta: `${prefijo}-05` }
}

async function simular(page: Page, roles: string[]) {
  const unidades: Record<string, unknown>[] = []
  const cargos: Record<string, unknown>[] = []
  const encargos: Record<string, unknown>[] = []
  const escrituras: { ruta: string; cuerpo: Record<string, unknown> }[] = []
  const avisos = roles.includes('CAJERO')
    ? [{ idEncargo: 9, idDelegante: 31, delegante: 'Ana QA', idSustituto: 32, sustituto: 'Luis QA', desde: '2026-12-01', hasta: '2026-12-05', motivo: 'Vacaciones', estado: 'Terminado' }]
    : []

  await page.route('**/api/v1/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const ruta = url.pathname.replace('/api/v1', '')
    if (ruta === '/auth/me') return route.fulfill({ json: { idUsuario: 'user_qa', nombre: 'Persona QA', email: 'qa@qa.invalid', idOrganizacion: null, idAgencia: '001', roles, permisos: [] } })
    if (ruta === '/auth/refresh') return route.fulfill({ status: 204 })
    if (ruta === '/auth/agencias') return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, agenciaEsMatriz: true } })
    if (ruta === '/aprobaciones/accesos') return route.fulfill({ json: { puedeVer: true, puedeSolicitar: false, pendientesParaMi: 2, diasResaltar: 5 } })
    if (ruta === '/organizacion/encargos/avisos') return route.fulfill({ json: avisos })
    if (ruta === '/usuarios/busqueda') return route.fulfill({ json: { page: 1, pageSize: 100, total: 2, items: [persona(31, 'Ana'), persona(32, 'Luis')] } })
    if (ruta === '/organizacion/organigrama') {
      const fecha = url.searchParams.get('fecha')!
      return route.fulfill({ json: { fecha, unidades, cargos } })
    }
    if (ruta === '/organizacion/encargos' && req.method() === 'GET') return route.fulfill({ json: encargos })
    if (req.method() !== 'GET' && ruta.startsWith('/organizacion/')) {
      const cuerpo = req.postDataJSON()
      escrituras.push({ ruta, cuerpo })
      if (ruta === '/organizacion/unidades') {
        const unidad = { idUnidad: 1, ...cuerpo }
        unidades.push(unidad)
        return route.fulfill({ status: 201, json: unidad })
      }
      if (ruta === '/organizacion/cargos') {
        const cargo = { idCargo: 1, ...cuerpo, ocupantes: [] }
        cargos.push(cargo)
        return route.fulfill({ status: 201, json: cargo })
      }
      if (ruta === '/organizacion/ocupaciones') {
        ;(cargos[0].ocupantes as unknown[]).push({ idOcupacion: 1, usuarioId: cuerpo.usuarioId, nombre: 'Ana QA', desde: cuerpo.desde, hasta: cuerpo.hasta })
        return route.fulfill({ status: 201, json: { idOcupacion: 1, ...cuerpo } })
      }
      if (ruta === '/organizacion/encargos') return route.fulfill({ status: 202, json: { idSolicitud: 41, estado: 'Pendiente', requiereAprobacion: true } })
    }
    return route.fulfill({ status: 404, json: { detail: 'Ruta ajena al escenario' } })
  })

  /** Lo que hace el segundo administrador desde Aprobaciones. */
  const aprobar = () => {
    const { idDelegante, idSustituto, desde, hasta, motivo } = escrituras.at(-1)!.cuerpo
    encargos.push({ idEncargo: 1, idDelegante, delegante: 'Ana QA', idSustituto, sustituto: 'Luis QA', desde, hasta, motivo, estado: 'Programado' })
  }
  return { escrituras, aprobar }
}

test('#882 crea Crédito con su jefatura y encarga sus aprobaciones del 1 al 5 del mes siguiente', async ({ page }) => {
  const api = await simular(page, ['ADMIN'])
  const { desde, hasta } = mesSiguiente()
  await page.goto('/organizacion/organigrama')
  const dialogo = page.getByRole('dialog')
  const guardar = dialogo.getByRole('button', { name: 'Guardar' })

  const nueva = page.getByRole('button', { name: 'Nueva unidad' })
  await nueva.click()
  await page.keyboard.press('Escape')
  await expect(nueva).toBeFocused()
  await nueva.click()
  await dialogo.getByLabel('Código').fill('cre')
  await dialogo.getByLabel('Nombre').fill('Crédito')
  await guardar.click()
  await expect(page.getByRole('heading', { name: 'Crédito CRE' })).toBeVisible()

  await page.getByRole('button', { name: 'Agregar cargo en Crédito' }).click()
  await dialogo.getByLabel('Código').fill('jef-cre')
  await dialogo.getByLabel('Nombre').fill('Jefatura de Crédito')
  await dialogo.getByLabel('Funciones').fill('Dirigir el área')
  await dialogo.getByLabel('Responsabilidades').fill('Aprobar operaciones')
  await dialogo.getByLabel('Perfil requerido').fill('Tercer nivel')
  await guardar.click()

  await page.getByRole('button', { name: 'Asignar persona a Jefatura de Crédito' }).click()
  await dialogo.getByRole('combobox', { name: 'Persona' }).selectOption('31')
  await guardar.click()
  await expect(page.getByText(/^Ana QA · Desde el/)).toBeVisible()

  await page.getByRole('button', { name: 'Nuevo encargo' }).click()
  await dialogo.getByRole('combobox', { name: 'Titular ausente' }).selectOption('31')
  await dialogo.getByRole('combobox', { name: 'Reemplazo' }).selectOption('32')
  await dialogo.getByLabel('Desde').fill(hasta)
  await dialogo.getByLabel('Hasta').fill(desde)
  await dialogo.getByLabel('Motivo').fill('Vacaciones')
  await dialogo.getByLabel('Buscar en Reemplazo').press('Enter')
  await expect(dialogo.getByText('La fecha final no puede ser anterior a la inicial.')).toHaveCount(0)
  await guardar.click()
  await expect(dialogo.getByText('La fecha final no puede ser anterior a la inicial.')).toBeVisible()
  await expect(dialogo.getByLabel('Hasta')).toHaveAttribute('aria-invalid', 'true')
  expect(api.escrituras.filter((e) => e.ruta === '/organizacion/encargos')).toEqual([])

  await dialogo.getByLabel('Desde').fill(desde)
  await dialogo.getByLabel('Hasta').fill(hasta)
  await guardar.click()
  await expect(dialogo).toHaveCount(0)
  await expect(page.getByText('Solicitud #41 pendiente de aprobación. El cambio aún no se aplica.')).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Programado' })).toHaveCount(0)
  expect(api.escrituras.at(-1)).toEqual({ ruta: '/organizacion/encargos', cuerpo: { idDelegante: 31, idSustituto: 32, desde, hasta, motivo: 'Vacaciones' } })

  api.aprobar()
  await page.reload()
  await expect(page.getByRole('row', { name: /Ana QA Luis QA.*Vacaciones.*Programado/ })).toBeVisible()
  const revocar = page.getByRole('button', { name: 'Revocar encargo de Luis QA' })
  await revocar.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()
  await expect(revocar).toBeFocused()
})

test('quien consulta no ve acciones de escritura', async ({ page }) => {
  await simular(page, ['AUDITOR'])
  await page.goto('/organizacion/organigrama')
  await expect(page.getByRole('heading', { name: 'Organigrama' })).toBeVisible()
  await expect(page.getByText('No hay encargos registrados.')).toBeVisible()
  await expect(page.getByRole('button', { name: /Nueva unidad|Nuevo cargo|Nuevo encargo|Revocar/ })).toHaveCount(0)
})

test('quien reemplaza sin ser administrador ve Aprobaciones y el aviso de fin, no el organigrama', async ({ page }) => {
  await simular(page, ['CAJERO'])
  await page.goto('/')
  await expect(page.getByRole('navigation').getByRole('link', { name: /^Aprobaciones/ })).toBeVisible()
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Organigrama' })).toHaveCount(0)
  await expect(page.getByText(/Terminó el encargo de Luis QA como reemplazo de Ana QA/)).toBeVisible()
})

// PAR-I06 · El reemplazo no tiene rol de jefe: si puede decidir (y en qué rango) lo dice el servidor en cada solicitud.
const responsable = (sujeto: string, nombre: string, idInterno: number) => ({ sujeto, nombre, idInterno })
async function solicitudPorEncargo(page: Page, dentroDelRango: boolean) {
  await simular(page, ['CAJERO'])
  const decisiones: string[] = []
  const solicitud = () => ({
    idSolicitud: 7, codigoTransaccion: 'ORG-AGENCIA-EDITAR', tipoObjetivo: 'Agencia', idObjetivo: '002', idAgencia: '001',
    estado: decisiones.length ? 'Ejecutada' : 'Pendiente', fechaSolicitud: '2026-12-02T10:00:00', solicitante: responsable('user_sol', 'Eva QA', 3),
    resolutor: decisiones.length ? responsable('user_qa', 'Luis QA', 32) : null, fechaResolucion: null, comentario: null, codigoError: null,
    puedeAprobar: dentroDelRango && !decisiones.length, puedeRechazar: dentroDelRango && !decisiones.length, puedeCancelar: false,
    delegante: decisiones.length ? responsable('user_ana', 'Ana QA', 31) : null,
    antes: { idAgencia: '002', estado: 'A' }, despues: { idAgencia: '002', estado: 'I' }, eventos: [],
  })
  await page.route('**/api/v1/aprobaciones/7**', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: solicitud() })
    decisiones.push(new URL(route.request().url()).pathname)
    return route.fulfill({ json: { idSolicitud: 7, estado: 'Ejecutada' } })
  })
  await page.goto('/aprobaciones/7')
  await expect(page.getByRole('heading', { name: 'Solicitud #7' })).toBeVisible()
  return decisiones
}

test('PAR-I06: el reemplazo sin rol de jefe aprueba dentro del rango y queda a nombre de quien reemplaza', async ({ page }) => {
  const decisiones = await solicitudPorEncargo(page, true)
  await page.getByRole('button', { name: 'Aprobar' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Aprobar' }).click()
  await expect(page.getByText('Decidió como reemplazo de Ana QA(31)')).toBeVisible()
  expect(decisiones).toEqual(['/api/v1/aprobaciones/7/aprobar'])
})

test('PAR-I06: fuera del rango el reemplazo no tiene con qué decidir', async ({ page }) => {
  const decisiones = await solicitudPorEncargo(page, false)
  await expect(page.getByRole('button', { name: 'Actualizar estado' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^(Aprobar|Rechazar)$/ })).toHaveCount(0)
  expect(decisiones).toEqual([])
})

// PAR-I01 · Una solicitud de dinero que choca con una restricción se explica, al verla y al aprobarla
test('PAR-I01: el detalle explica la restricción de certificados sin mostrar el código', async ({ page }) => {
  await simular(page, ['SUPERVISOR'])
  const solicitud = (codigoError: string | null) => ({
    idSolicitud: 8, codigoTransaccion: 'CAJ-TRANSFERENCIA', tipoObjetivo: 'Cuenta', idObjetivo: '5', idAgencia: '001',
    estado: codigoError ? 'Fallida' : 'Pendiente', fechaSolicitud: '2026-12-02T10:00:00', solicitante: responsable('user_sol', 'Eva QA', 3),
    resolutor: null, fechaResolucion: null, comentario: null, codigoError, puedeAprobar: !codigoError, puedeRechazar: false, puedeCancelar: false,
    antes: {}, despues: {}, eventos: [],
  })
  let fallida = false
  await page.route('**/api/v1/aprobaciones/8**', async (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: solicitud(fallida ? 'OPERACION_SOLO_SOCIOS' : null) })
    return route.fulfill({ status: 409, json: { code: 'OPERACION_SOLO_SOCIOS', detail: 'Cooperativa cerrada: el cliente debe hacerse socio.' } })
  })
  await page.goto('/aprobaciones/8')
  await page.getByRole('button', { name: 'Aprobar' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('button', { name: 'Aprobar' }).click()
  await expect(dialogo.getByText(/necesita su cuenta de certificados de aportación/)).toBeVisible()
  fallida = true
  await page.reload()
  await expect(page.getByText(/necesita su cuenta de certificados de aportación/)).toBeVisible()
  await expect(page.getByText(/SOCIOS|socio/)).toHaveCount(0)
})

// PAR-I06 · Reemplazo sin el rol: el servidor simulado solo atiende las rutas delegables; cualquier otra lectura da 403.
const encargoDe = (accion: string) => ({ idEncargo: 3, idDelegante: 31, delegante: 'Ana QA', hasta: '2026-12-31', acciones: [accion] })
async function reemplazo(page: Page, accion: string, respuestas: Record<string, unknown>, escritura: (ruta: string) => { status?: number; json: unknown }, refrescoCaido = false) {
  await simular(page, ['ASESOR'])
  const rechazadas: string[] = []
  const escrituras: string[] = []
  const consultas = { encargos: 0 }
  await page.route('**/api/v1/organizacion/encargos/mios-vigentes', (route) => ++consultas.encargos > 1 && refrescoCaido
    ? route.fulfill({ status: 503, json: { code: 'SERVICIO_NO_DISPONIBLE' } })
    : route.fulfill({ json: [encargoDe(accion)] }))
  await page.route(/\/api\/v1\/(caja|boveda|creditos)\//, async (route) => {
    const ruta = new URL(route.request().url()).pathname.replace('/api/v1', '')
    if (route.request().method() !== 'GET') {
      escrituras.push(ruta)
      return route.fulfill(escritura(ruta))
    }
    if (Object.hasOwn(respuestas, ruta)) return route.fulfill({ json: respuestas[ruta] })
    rechazadas.push(ruta)
    return route.fulfill({ status: 403, json: { code: 'SIN_PERMISO' } })
  })
  await page.route('**/api/v1/catalogos/denominaciones', (route) => route.fulfill({ json: [{ idDenominacion: 1, tipoPieza: 'Billete', valor: 100, descripcion: 'Cien' }] }))
  return { rechazadas, escrituras, consultas }
}

test('PAR-I06: un reemplazo sin rol de caja confirma la dotación y ve los nombres sin lecturas rechazadas', async ({ page }) => {
  const jornada = { idJornadaCaja: 4, idUsuario: 32, idCajaFisica: 2, idAgencia: '001', fechaHoraApertura: '2026-12-29T08:00:00-05:00', dineroInicial: 0, estado: 'ABIERTA' }
  const pedido = { idSolicitud: 5, idJornada: 4, idBoveda: 6, autorizadoPor: 31, fechaSolicitud: '2026-12-29T09:00:00-05:00', tipoDotacion: 'ADICIONAL', desglose: [{ idDenominacion: 1, cantidad: 2 }], monto: 200, estado: 'PENDIENTE' }
  const { rechazadas, escrituras } = await reemplazo(page, 'caja.dotacion.confirmar', {
    '/caja/jornadas': { items: [jornada], page: 1, pageSize: 100, total: 1 },
    '/caja/cajas-fisicas': [{ idCajaFisica: 2, codigoCaja: 'VENT-02' }],
    '/boveda/bovedas': [{ idBoveda: 6, codigoBoveda: 'BOV-QA', tipoBoveda: 'Mayor', idAgencia: '001', estado: 'A', denominaciones: [] }],
    '/caja/jornadas/4/solicitudes-dotacion': [pedido],
  }, () => ({ json: { idDotacionCaja: 8, idJornadaCaja: 4, idBoveda: 6, tipoDotacion: 'ADICIONAL', monto: 200, fechaDotacion: '2026-12-29T09:05:00-05:00', estado: 'ENTREGADA', desglose: pedido.desglose } }))
  await page.goto('/caja/dotaciones')
  await expect(page.getByText(/Actúas por reemplazo de Ana QA/)).toBeVisible()
  await expect(page.getByRole('heading', { name: /VENT-02/ })).toBeVisible()
  await expect(page.getByText(/Sale de BOV-QA/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rechazar', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Confirmar entrega' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar entrega' }).click()
  await expect(page.getByText(/Entrega confirmada/)).toBeVisible()
  expect(escrituras).toEqual(['/caja/solicitudes-dotacion/5/confirmacion'])
  expect(rechazadas).toEqual([])
})

test('PAR-I06: en créditos el reemplazo distingue lo propio y se retira el formulario en lo del delegante', async ({ page }) => {
  const fila = (idSolicitud: number, estado: string) => ({ idSolicitud, numeroSolicitud: `SOL-${idSolicitud}`, monto: '1000.00', plazoMeses: 12, estado })
  const expediente = { monto: '1000.00', plazoMeses: 12, cuotaReferencial: '90.00', capacidadEvaluada: null, nivelRequerido: 1, ingresoMensual: null, gastoMensual: null, cuotaDeudaExterna: null, fechaDeclaracion: null, score: null, diasMora: null, deudaSistema: null, fechaReporte: null, garantes: [], historial: [] }
  const { rechazadas, escrituras, consultas } = await reemplazo(page, 'creditos.solicitud.resolver', {
    '/creditos/solicitudes': [fila(11, 'REVISION_MANUAL'), fila(12, 'REVISION_MANUAL'), fila(13, 'APROBADA'), fila(14, 'REVISION_MANUAL')],
    '/creditos/solicitudes/14/expediente-aprobacion': { ...expediente, puedeDecidir: false },
    '/creditos/solicitudes/11/expediente-aprobacion': expediente,
    '/creditos/solicitudes/12/expediente-aprobacion': expediente,
  }, (ruta) => ruta.includes('/12/')
    ? { status: 403, json: { code: 'SEPARACION_FUNCIONES_ENCARGO', detail: 'No puede decidir por encargo sobre algo del delegante.' } }
    : { json: { estado: 'APROBADA', votos: 1, requeridos: 1, confirmacionPendiente: false, inicioVigencia: null } }, true)
  await page.goto('/creditos/aprobaciones')
  await expect(page.getByText(/Actúas por reemplazo de Ana QA/)).toBeVisible()
  await expect(page.getByRole('button', { name: /SOL-13.*No está en revisión/ })).toBeDisabled()
  const decidir = async (numero: string) => {
    await page.getByRole('button', { name: new RegExp(numero) }).click()
    await page.getByLabel('Observación').fill('Cumple')
    await page.getByRole('button', { name: 'Registrar decisión' }).click()
  }
  await page.getByRole('button', { name: /SOL-14/ }).click()
  await expect(page.getByText(/No puedes decidir esto/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Registrar decisión' })).toHaveCount(0)
  await decidir('SOL-12')
  await expect(page.getByRole('alert')).toContainText('No puede decidir por encargo')
  await expect(page.getByRole('button', { name: 'Registrar decisión' })).toHaveCount(0)
  // El 403 volvió a pedir los encargos y esa consulta falló: el reemplazo sigue donde estaba
  await expect.poll(() => consultas.encargos).toBeGreaterThan(1)
  await expect(page.getByText(/Actúas por reemplazo de Ana QA/)).toBeVisible()
  await decidir('SOL-11')
  await expect(page.getByRole('status').filter({ hasText: 'Votos' })).toBeVisible()
  expect(escrituras).toEqual(['/creditos/solicitudes/12/resolucion', '/creditos/solicitudes/11/resolucion'])
  expect(rechazadas).toEqual([])
})

test('PAR-I06: la refinanciación que no puede decidirse no ofrece decisión, y aplicar no depende de ese indicador', async ({ page }) => {
  await simular(page, ['APROBADOR_CREDITO'])
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: { idUsuario: 'user_qa', nombre: 'Persona QA', email: 'qa@qa.invalid', idOrganizacion: null, idAgencia: '001', roles: ['APROBADOR_CREDITO'], permisos: ['cre-solicitar:aprobar'] } }))
  const revision = (idRevision: number, estado: string) => ({ idCredito: 1, idRevision, numeroCredito: `CRE-${idRevision}`, tipo: 'Refinanciacion', estado, capital: '900.00', plazoMeses: 6, cuotaPropuesta: '160.00', interesCapitalizado: '0.00', motivo: 'Flujo', puedeDecidir: false })
  await page.route('**/api/v1/creditos/**', (route) => route.fulfill({ json: new URL(route.request().url()).pathname.endsWith('/pendientes') ? [revision(21, 'PENDIENTE'), revision(22, 'PENDIENTE_APLICACION')] : [] }))
  await page.goto('/creditos/aprobaciones')
  await page.getByRole('button', { name: /CRE-21/ }).click()
  await expect(page.getByRole('note')).toContainText('No puedes decidir esto')
  await expect(page.getByRole('button', { name: /(Aprobar|Rechazar) revisión/ })).toHaveCount(0)
  await page.getByRole('button', { name: /CRE-22/ }).click()
  await expect(page.getByRole('button', { name: 'Aplicar plan' })).toBeVisible()
})
