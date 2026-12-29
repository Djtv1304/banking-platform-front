import { expect, test, type Page, type Request } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

/** #869 (PAR-I03): regla de calendario del subproducto, con la API simulada. Toda ruta no prevista responde 404 */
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
