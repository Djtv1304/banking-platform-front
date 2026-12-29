import { expect, test, type Page, type Request } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

/** #869 (PAR-I03): regla de calendario del subproducto y series de tasas e índices, con la API simulada. Toda ruta no prevista responde 404 */
test.use({ locale: 'es-EC' })

const HOY = '2026-12-29'
type Respuesta = { status?: number; json: unknown }
type Ruta = unknown | ((peticion: Request, url: URL) => Respuesta)

const agencia = { idAgencia: '001', codigo: '001', nombre: 'Matriz QA', estado: 'A', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', principal: true }
const producto = {
  idProducto: 9, codigoProducto: 'CRE-QA', nombreProducto: 'Crédito QA', descripcion: null, tipoProducto: 'Credito', tipoCuenta: null, idGrupoProducto: 3, codigoGrupo: 'CRE', nombreGrupo: 'Créditos',
  permiteOperacionesPresenciales: true, estado: 'A', estadoCatalogo: 'Activo', subproductos: [],
}
const modelo = { idSubProducto: 41, idProducto: 9, codigoSubProducto: 'CRE-QA-01', nombreSubProducto: 'Consumo QA', estado: 'A', estadoCatalogo: 'Activo', fechaRegistro: '2026-11-19T12:00:00Z' }
const base = { desplazamiento: 'NINGUNO', baseDias: 360, conteoMeses: 'COMPLETOS' }
const opcionesCredito = { desplazamientos: ['NINGUNO', 'SIGUIENTE', 'ANTERIOR'], basesDias: [360], conteosMeses: ['COMPLETOS', 'REALES'] }

async function preparar(page: Page, rutas: Record<string, Ruta>, rol = 'ADMIN') {
  const inesperadas: string[] = []
  const admin = rol === 'ADMIN'
  const comunes: Record<string, Ruta> = {
    'POST /auth/refresh': () => ({ status: 204, json: null }),
    '/auth/me': { idUsuario: 'qa', nombre: 'Personal QA', email: 'qa@example.invalid', idOrganizacion: null, idAgencia: '001', roles: [rol], permisos: admin ? ['prd-consultar', 'prd-editar', 'prd-condicion'] : ['prd-consultar'] },
    '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, agenciaEsMatriz: true },
    '/aprobaciones/accesos': { puedeVer: true, puedeSolicitar: true, pendientesParaMi: 0, diasResaltar: 30 },
    '/aprobaciones/notificaciones': { items: [], total: 0 },
    '/catalogos/agencias': [agencia],
    '/institucion': { nombre: 'Cooperativa QA', sitioWeb: null, logoUrl: null, origen: 'ENTIDAD' },
    '/productos/subproductos/41/ficha': { producto, subproducto: modelo, elegibilidad: { edadMinima: 18, tipoClientePermitido: 'Ambos' }, tasas: [], comisiones: [], seguros: [], sistemasAmortizacion: [], cupos: [] },
  }
  await page.addInitScript(() => { if (!localStorage.getItem('enquocoop-language')) localStorage.setItem('enquocoop-language', 'es') })
  await page.route('**/*', (route) => {
    const peticion = route.request(), url = new URL(peticion.url())
    if (url.origin !== 'http://127.0.0.1:5176') return route.abort('blockedbyclient')
    if (!url.pathname.startsWith('/api/')) return route.continue()
    const ruta = url.pathname.replace(/^\/api\/v1/, ''), metodo = peticion.method()
    const clave = metodo === 'GET' ? ruta : `${metodo} ${ruta}`
    const prevista = rutas[clave] ?? comunes[clave]
    if (prevista === undefined) {
      if (metodo !== 'GET') inesperadas.push(clave)
      return route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
    const { status = 200, json } = typeof prevista === 'function' ? prevista(peticion, url) as Respuesta : { json: prevista }
    return status === 204 ? route.fulfill({ status }) : route.fulfill({ status, json })
  })
  return inesperadas
}

test('programa que los vencimientos pasen al siguiente día hábil y deja la solicitud a otra persona', async ({ page }) => {
  let enviado: unknown = null
  const inesperadas = await preparar(page, {
    '/productos/subproductos/41/regla-calendario': () => ({ json: {
      fechaConsulta: HOY, vigente: base, opciones: opcionesCredito, solicitudPendiente: enviado ? 77 : null,
      historial: [{ ...base, idRegla: 5, vigenciaDesde: '2026-12-01', revision: 1, estado: 'Vigente', responsable: 'Ana QA(7)', fechaCreacion: '2026-11-30T15:00:00Z' }],
    } }),
    'PUT /productos/subproductos/41/regla-calendario': (peticion) => {
      enviado = peticion.postDataJSON()
      return { status: 202, json: { idSolicitud: 77, estado: 'Pendiente', requiereAprobacion: true } }
    },
  })
  await page.goto('/productos/subproductos/41/condiciones?tab=calendario')
  const main = page.getByRole('main')
  await expect(main.getByRole('tab', { name: 'Calendario', exact: true })).toHaveAttribute('aria-selected', 'true')
  const vigente = main.getByRole('tabpanel', { name: 'Calendario' })
  await expect(vigente).toContainText('No se mueve')
  await expect(vigente).toContainText('360 días')
  await expect(main.getByRole('row', { name: /1\/12\/2026/ })).toContainText('Ana QA(7)')

  await vigente.getByRole('button', { name: 'Programar cambio' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Programar cambio de calendario' })
  await expect(dialogo.getByLabel('Base de cálculo')).toHaveCount(0)
  await dialogo.getByRole('button', { name: 'Enviar solicitud' }).click()
  await expect(dialogo.getByText('Elige una fecha.')).toBeVisible()
  await dialogo.getByLabel('Vigente desde').fill('2027-01-04')
  await dialogo.getByLabel('Si el vencimiento cae en día no hábil').click()
  await page.getByRole('option', { name: 'Pasa al siguiente día hábil' }).click()
  await dialogo.getByRole('button', { name: 'Enviar solicitud' }).click()

  await expect(dialogo).toBeHidden()
  expect(enviado).toEqual({ vigenciaDesde: '2027-01-04', desplazamiento: 'SIGUIENTE', baseDias: 360, conteoMeses: 'COMPLETOS' })
  await expect(main.getByText('Solicitud #77 pendiente de aprobación.')).toBeVisible()
  await expect(vigente.getByRole('button', { name: 'Programar cambio' })).toBeDisabled()
  expect(inesperadas).toEqual([])
})

test('explica el rechazo sin perder lo escrito', async ({ page }) => {
  await preparar(page, {
    '/productos/subproductos/41/regla-calendario': { fechaConsulta: HOY, vigente: base, opciones: opcionesCredito, historial: [], solicitudPendiente: null },
    'PUT /productos/subproductos/41/regla-calendario': () => ({ status: 422, json: { code: 'SIN_CAMBIOS', detail: 'x' } }),
  })
  await page.goto('/productos/subproductos/41/condiciones?tab=calendario')
  await page.getByRole('button', { name: 'Programar cambio' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByLabel('Vigente desde').fill('2027-01-04')
  await dialogo.getByRole('button', { name: 'Enviar solicitud' }).click()
  await expect(dialogo.getByRole('alert')).toContainText('Esa regla ya es la que rige en la fecha elegida.')
  await expect(dialogo.getByLabel('Vigente desde')).toHaveValue('2027-01-04')
})

test('quien sólo consulta ve la regla y no puede proponer cambios', async ({ page }) => {
  await preparar(page, { '/productos/subproductos/41/regla-calendario': { fechaConsulta: HOY, vigente: base, opciones: opcionesCredito, historial: [], solicitudPendiente: 12 } }, 'SUPERVISOR')
  await page.goto('/productos/subproductos/41/condiciones?tab=calendario')
  const main = page.getByRole('main')
  await expect(main.getByText('Solo tiene permisos de lectura.')).toBeVisible()
  await expect(main.getByRole('link', { name: 'Ver solicitud #12' })).toBeVisible()
  await expect(main.getByText('Este subproducto no tiene cambios de calendario.')).toBeVisible()
  await expect(main.getByRole('button', { name: 'Programar cambio' })).toHaveCount(0)
  await switchLanguage(page, 'en')
  await expect(main.getByRole('tabpanel', { name: 'Calendar' })).toContainText('It does not move')
})

test('con el back anterior a PAR-I03 la pestaña avisa y el resto del subproducto sigue igual', async ({ page }) => {
  await preparar(page, {})
  await page.goto('/productos/subproductos/41/condiciones?tab=calendario')
  await expect(page.getByRole('main').getByText('Las reglas de calendario todavía no están habilitadas.')).toBeVisible()
  await expect(page.getByRole('main').getByRole('tab', { name: 'Tasas y cargos' })).toBeVisible()
})

test('quien aprueba ve el cambio de calendario con palabras', async ({ page }) => {
  const persona = { sujeto: 'qa-solicitante', nombre: 'Ana QA', idInterno: 7 }
  const comun = { subproducto: 'Consumo QA', producto: 'Crédito QA', vigenciaDesde: '2027-01-04', baseDias: 360, conteoMeses: 'COMPLETOS' }
  await preparar(page, {
    '/aprobaciones/77': {
      idSolicitud: 77, codigoTransaccion: 'PRD-CONDICION', tipoObjetivo: 'SubProductoCalendario', idObjetivo: '41', idAgencia: null, estado: 'Pendiente', fechaSolicitud: '2026-12-29T10:00:00-05:00',
      solicitante: persona, resolutor: null, fechaResolucion: null, comentario: null, codigoError: null, puedeAprobar: true, puedeRechazar: true, puedeCancelar: false,
      antes: { ...comun, desplazamiento: 'NINGUNO' }, despues: { ...comun, desplazamiento: 'SIGUIENTE' }, eventos: [],
    },
  })
  await page.goto('/aprobaciones/77')
  const cambio = page.getByRole('region', { name: 'Cambio propuesto' })
  await expect(cambio).toContainText('Consumo QA · Crédito QA')
  await expect(cambio.getByRole('row', { name: /Si el vencimiento cae en día no hábil/ })).toContainText('Pasa al siguiente día hábil')
  await expect(page.getByRole('main').getByText('Calendario del modelo comercial', { exact: false })).toBeVisible()
})

const SERIES = '/parametros/series-indices'
const serie = { codigo: 'TASA_ACTIVA', nombre: 'Tasa activa referencial QA', unidad: 'PORCENTAJE', periodicidad: 'MENSUAL', fuente: 'Banco Central QA' }
const registrado = (fecha: string, valor: number, extra = {}) => ({ fecha, valor, revision: 1, vigente: true, responsable: 'Ana QA(7)', fechaCreacion: '2026-12-01T15:00:00Z', ...extra })
const pagina = (items: unknown[]) => ({ items, total: items.length, page: 1, pageSize: 25 })

test('crea una serie, carga tres valores y los muestra con su fecha', async ({ page }) => {
  let creada: unknown = null, carga: { valores: { fecha: string; valor: string }[]; corregir: boolean } | null = null
  const valores = () => (carga?.valores ?? []).map((v) => registrado(v.fecha, Number(v.valor))).sort((a, b) => b.fecha.localeCompare(a.fecha))
  const inesperadas = await preparar(page, {
    [SERIES]: () => ({ json: creada ? [{ ...serie, ultimaFecha: valores()[0]?.fecha ?? null, ultimoValor: valores()[0]?.valor ?? null }] : [] }),
    [`POST ${SERIES}`]: (peticion) => {
      creada = peticion.postDataJSON()
      return { status: 201, json: { ...serie, ultimaFecha: null, ultimoValor: null } }
    },
    [`${SERIES}/TASA_ACTIVA/valores`]: () => ({ json: pagina(valores()) }),
    [`POST ${SERIES}/TASA_ACTIVA/valores`]: (peticion) => {
      carga = peticion.postDataJSON() as typeof carga
      return { json: { registrados: 3, corregidos: 0, sinCambios: 0 } }
    },
  })
  await page.goto(SERIES)
  const main = page.getByRole('main')
  await expect(main.getByText('No hay series registradas')).toBeVisible()
  await main.getByRole('button', { name: 'Nueva serie' }).click()
  const alta = page.getByRole('dialog', { name: 'Nueva serie' })
  await alta.getByRole('button', { name: 'Crear serie' }).click()
  await expect(alta.getByText('Elige una opción.')).toHaveCount(2)
  await alta.getByLabel('Código').fill('tasa_activa')
  await alta.getByLabel('Nombre').fill(serie.nombre)
  await alta.getByLabel('Unidad').selectOption('PORCENTAJE')
  await alta.getByLabel('Periodicidad').selectOption('MENSUAL')
  await alta.getByLabel('Fuente').fill(serie.fuente)
  await alta.getByRole('button', { name: 'Crear serie' }).click()

  await expect(main.getByRole('heading', { level: 1, name: serie.nombre })).toBeVisible()
  expect(creada).toEqual(serie)
  await main.getByRole('button', { name: 'Cargar valores' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Cargar valores' })
  const area = dialogo.getByLabel('Una fecha y un valor por línea')
  await area.fill('Fecha\tValor\n30/09/2026\t10,25\n31/02/2026\t10,5\n30/11/2026\t11')
  await dialogo.getByRole('button', { name: 'Cargar valores' }).click()
  await expect(dialogo.getByRole('alert')).toContainText('Línea 3: Fecha inválida.')
  await expect(area).toBeFocused()
  expect(carga).toBeNull()
  await area.fill('Fecha\tValor\n30/09/2026\t10,25\n31/10/2026\t10,5\n30/11/2026\t11')
  await expect(dialogo.getByRole('row')).toHaveCount(4)
  await dialogo.getByRole('button', { name: 'Cargar valores' }).click()

  await expect(dialogo).toBeHidden()
  expect(carga).toEqual({ valores: [{ fecha: '2026-09-30', valor: '10.25' }, { fecha: '2026-10-31', valor: '10.5' }, { fecha: '2026-11-30', valor: '11' }], corregir: false })
  await expect(main.getByText('Valores nuevos: 3. Reemplazados: 0. Sin cambios: 0.')).toBeVisible()
  const tabla = main.getByRole('table', { name: 'Valores de la serie' })
  await expect(tabla.getByRole('row')).toHaveCount(4)
  for (const [fecha, valor] of [['30 sept 2026', '10,25'], ['31 oct 2026', '10,5'], ['30 nov 2026', '11']]) await expect(tabla.getByRole('row', { name: new RegExp(fecha) })).toContainText(valor)

  await main.getByRole('link', { name: 'Volver a tasas e índices' }).click()
  await expect(main.getByRole('row', { name: /Tasa activa referencial QA/ })).toContainText('30 nov 2026')
  expect(inesperadas).toEqual([])
})

test('enseña qué valor cambia y sólo lo reemplaza al confirmarlo', async ({ page }) => {
  const cargas: { corregir: boolean }[] = []
  await preparar(page, {
    [SERIES]: [{ ...serie, ultimaFecha: '2026-11-30', ultimoValor: 11 }],
    [`${SERIES}/TASA_ACTIVA/valores`]: (_: Request, url: URL) => ({ json: pagina(url.searchParams.get('historial') === 'true'
      ? [registrado('2026-11-30', 11.5, { revision: 2 }), registrado('2026-11-30', 11, { vigente: false })]
      : [registrado('2026-11-30', cargas.some((c) => c.corregir) ? 11.5 : 11)]) }),
    [`POST ${SERIES}/TASA_ACTIVA/valores`]: (peticion: Request) => {
      const carga = peticion.postDataJSON() as { corregir: boolean }
      cargas.push(carga)
      return carga.corregir ? { json: { registrados: 0, corregidos: 1, sinCambios: 0 } } : { status: 409, json: { code: 'VALOR_YA_REGISTRADO', detail: 'x' } }
    },
  })
  await page.goto(`${SERIES}/TASA_ACTIVA`)
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Cargar valores' }).click()
  const dialogo = page.getByRole('dialog')
  const area = dialogo.getByLabel('Una fecha y un valor por línea')
  await area.fill('30/11/2026 12')
  await dialogo.getByRole('button', { name: 'Cargar valores' }).click()
  await expect(dialogo.getByRole('button', { name: 'Reemplazar valores' })).toBeVisible()
  // Cambiar el texto anula la confirmación anterior
  await area.fill('30/11/2026 11,5')
  await dialogo.getByRole('button', { name: 'Cargar valores' }).click()
  await expect(dialogo.getByRole('alert')).toContainText(/30 nov 2026: 11.*cambia a.*11,5/)
  await dialogo.getByRole('button', { name: 'Reemplazar valores' }).click()
  await expect(dialogo).toBeHidden()
  expect(cargas.map((c) => c.corregir)).toEqual([false, false, true])
  await expect(main.getByText('Reemplazados: 1.', { exact: false })).toBeVisible()

  await main.getByLabel('Incluir valores reemplazados').click()
  await main.getByRole('button', { name: 'Buscar' }).click()
  await expect(main.getByRole('cell', { name: 'Reemplazado', exact: true })).toBeVisible()
  await expect(main.getByRole('cell', { name: 'Vigente', exact: true })).toBeVisible()
})

test('si la carga de valores falla deja el código de soporte y lo escrito', async ({ page }) => {
  await preparar(page, {
    [SERIES]: [serie],
    [`${SERIES}/TASA_ACTIVA/valores`]: pagina([]),
    [`POST ${SERIES}/TASA_ACTIVA/valores`]: () => ({ status: 500, json: { code: 'ERROR_INTERNO', detail: 'x', traceId: 'qa-valores-0001' } }),
  })
  await page.goto(`${SERIES}/TASA_ACTIVA`)
  await page.getByRole('main').getByRole('button', { name: 'Cargar valores' }).click()
  const dialogo = page.getByRole('dialog')
  const area = dialogo.getByLabel('Una fecha y un valor por línea')
  await area.fill('30/11/2026 11,5')
  await dialogo.getByRole('button', { name: 'Cargar valores' }).click()
  await expect(dialogo.getByText('qa-valores-0001', { exact: true })).toBeVisible()
  await expect(area).toHaveValue('30/11/2026 11,5')
})

test('quien sólo consulta ve los valores sin poder cargar, también en inglés', async ({ page }) => {
  await preparar(page, { [SERIES]: [serie], [`${SERIES}/TASA_ACTIVA/valores`]: pagina([registrado('2026-11-30', 11.25)]) }, 'SUPERVISOR')
  await page.goto(SERIES)
  const main = page.getByRole('main')
  await expect(main.getByRole('button', { name: 'Nueva serie' })).toHaveCount(0)
  await main.getByRole('link', { name: serie.nombre }).click()
  await expect(main.getByRole('cell', { name: /11,25/ })).toBeVisible()
  await expect(main.getByRole('button', { name: 'Cargar valores' })).toHaveCount(0)
  await switchLanguage(page, 'en')
  await expect(main.getByRole('cell', { name: '11.25%' })).toBeVisible()
  await expect(main.getByRole('cell', { name: 'Nov 30, 2026' })).toBeVisible()
})

test('el administrador de plataforma crea una serie oficial; el resto de ADMIN la ve sin cargarla', async ({ page }) => {
  const oficial = { ...serie, codigo: 'IPC', nombre: 'Índice de precios QA', oficial: true }
  const enviadas: unknown[] = []
  let ajena = true
  const rutas: Record<string, Ruta> = {
    [SERIES]: () => ({ json: enviadas.length ? [serie, oficial] : [serie] }),
    [`${SERIES}/IPC/valores`]: pagina([registrado('2026-11-30', 11)]),
    [`POST ${SERIES}`]: (peticion: Request) => {
      if (ajena) {
        ajena = false
        return { status: 409, json: { code: 'OTRA_COOPERATIVA_LO_IMPIDE', detail: 'Cooperativa Norte QA: Ya hay una serie con ese código.', traceId: 'qa-serie-0001' } }
      }
      enviadas.push(peticion.postDataJSON())
      return { status: 201, json: oficial }
    },
  }
  const persona = { idUsuario: 'qa', nombre: 'Personal QA', email: 'qa@example.invalid', idOrganizacion: null, idAgencia: '001', roles: ['ADMIN'], permisos: [] }
  await preparar(page, { ...rutas, '/auth/me': { ...persona, administradorPlataforma: true } })
  await page.goto(SERIES)
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Nueva serie' }).click()
  const alta = page.getByRole('dialog', { name: 'Nueva serie' })
  await alta.getByLabel('Código').fill('IPC')
  await alta.getByLabel('Nombre').fill(oficial.nombre)
  await alta.getByLabel('Unidad').selectOption('PORCENTAJE')
  await alta.getByLabel('Periodicidad').selectOption('MENSUAL')
  await alta.getByLabel('Fuente').fill(serie.fuente)
  await alta.getByLabel('Serie oficial, común a todas las cooperativas').click()
  await alta.getByRole('button', { name: 'Crear serie' }).click()
  await expect(alta.getByText('Cooperativa Norte QA: Ya hay una serie con ese código.')).toBeVisible()
  await expect(alta.getByText('qa-serie-0001', { exact: true })).toBeVisible()
  await alta.getByRole('button', { name: 'Crear serie' }).click()
  await expect(main.getByRole('heading', { level: 1, name: oficial.nombre })).toBeVisible()
  await expect(main.getByText('Oficial', { exact: true })).toBeVisible()
  await expect(main.getByRole('button', { name: 'Cargar valores' })).toBeVisible()
  expect(enviadas).toEqual([oficial])

  await page.unrouteAll()
  await preparar(page, rutas)
  await page.goto(SERIES)
  await expect(main.getByRole('row', { name: /IPC/ }).getByText('Oficial', { exact: true })).toBeVisible()
  await expect(main.getByText('Oficial', { exact: true })).toHaveCount(1)
  await main.getByRole('button', { name: 'Nueva serie' }).click()
  await expect(alta.getByLabel('Código')).toBeVisible()
  await expect(alta.getByRole('checkbox')).toHaveCount(0)
  await alta.getByRole('button', { name: 'Cancelar' }).click()
  await main.getByRole('link', { name: oficial.nombre }).click()
  await expect(main.getByText('solo el administrador de plataforma carga sus valores', { exact: false })).toBeVisible()
  await expect(main.getByRole('button', { name: 'Cargar valores' })).toHaveCount(0)
})

test('fuera de la Matriz y con el back anterior a PAR-I03 lo explica', async ({ page }) => {
  await preparar(page, {
    [SERIES]: [serie],
    '/auth/agencias': { idAgencia: '002', idAgenciaPrincipal: '002', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: true, agenciaEsMatriz: false },
  })
  await page.goto(SERIES)
  await expect(page.getByRole('main').getByText('Las tasas e índices solo se cambian desde la agencia Matriz.')).toBeVisible()
  await expect(page.getByRole('main').getByRole('button', { name: 'Nueva serie' })).toHaveCount(0)
  await page.unrouteAll()
  await preparar(page, {})
  await page.goto(SERIES)
  await expect(page.getByRole('main').getByText('Las series de índices todavía no están habilitadas.')).toBeVisible()
})

test('la simulación muestra la cuota movida por el feriado junto a la fecha que tocaba', async ({ page }) => {
  await preparar(page, {
    '/catalogos/productos': [{ ...producto, idTipoCredito: 1, montoAperturaMinimo: null, idRed: null, subproductos: [{ idSubProducto: 41, codigoSubProducto: 'CRE-QA-01', nombreSubProducto: 'Consumo QA', tipoTarjeta: null }] }],
    'POST /creditos/simulaciones': () => ({ json: {
      cuotaReferencial: 85, totalIntereses: 3.34, totalSeguros: 0, totalImpuestos: 0, costoTotal: 170, tasaNominalAnual: 0.1,
      reglaCalendario: { desplazamiento: 'SIGUIENTE', baseDias: 360, conteoMeses: 'COMPLETOS', inicio: '2026-12-30' },
      plan: [
        { numero: 1, vencimiento: '2027-02-01', vencimientoOriginal: '2027-01-30', capital: 83.33, interes: 1.67, valor: 85 },
        { numero: 2, vencimiento: '2027-03-02', capital: 83.33, interes: 1.67, valor: 85 },
      ],
    } }),
  })
  await page.goto('/creditos/simulador')
  await page.getByLabel('Subproducto').selectOption('41')
  await page.getByLabel('Monto (USD)').fill('166.66')
  await page.getByLabel('Plazo en meses').fill('2')
  await page.getByRole('button', { name: 'Simular', exact: true }).click()
  const plan = page.getByRole('table', { name: 'Tabla de amortización' })
  await expect(plan.getByRole('row', { name: /2027-02-01/ })).toContainText('Movido desde el 2027-01-30')
  await expect(plan.getByText('Movido desde el')).toHaveCount(1)
  await switchLanguage(page, 'en')
  await expect(page.getByRole('table')).toContainText('Moved from 2027-01-30')
})
