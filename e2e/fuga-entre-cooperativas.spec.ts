import { expect, test, type BrowserContext, type Page } from '@playwright/test'

/*
 * AIS-I09.3 · Fuga entre cooperativas desde las pantallas: búsquedas, enlaces directos y cambio de sesión.
 *
 * La API es simulada: responde según la sesión vigente, como el backend, así que estas pruebas demuestran
 * que la SPA no conserva ni vuelve a pintar datos de la cooperativa anterior (memoria, caché, formularios,
 * historial, otras pestañas). NO demuestran que el backend filtre por entidad ni que WorkOS cambie la
 * cookie: eso lo cubre la batería de fuga del backend (#1014, #1015, #1017) y la prueba en navegador.
 */

test.use({ locale: 'es-EC' })

type Cooperativa = 'A' | 'B'

const cooperativas = {
  A: { org: 'org_a', nombre: 'Cooperativa Alfa', idCliente: 42, cliente: 'Ana Alfa', identificacion: '******1111', correo: 'a***@alfa.invalid' },
  B: { org: 'org_b', nombre: 'Cooperativa Beta', idCliente: 7, cliente: 'Berta Beta', identificacion: '******2222', correo: 'b***@beta.invalid' },
} as const

/** Lo que nunca puede verse con la sesión de B */
const DATOS_DE_A = /Ana Alfa|Cooperativa Alfa|\*{6}1111|alfa\.invalid/

const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', tipoAgencia: 'Matriz', provincia: 'Pichincha', ciudad: 'Quito', estado: 'A', principal: true }

/** Una sola cookie para todas las pestañas del contexto, como `__Host-session` */
async function simularServidor(context: BrowserContext) {
  const servidor = { sesion: 'A' as Cooperativa | null }
  await context.route('**/api/v1/**', (route) => {
    const peticion = route.request()
    const recurso = new URL(peticion.url()).pathname.replace('/api/v1', '')
    if (recurso === '/auth/logout') {
      servidor.sesion = null
      return route.fulfill({ json: { logoutUrl: '/login' } })
    }
    if (!servidor.sesion) {
      return recurso === '/institucion'
        ? route.fulfill({ json: { nombre: null, sitioWeb: null, logoUrl: null, origen: 'SIN_CONFIGURAR' } })
        : route.fulfill({ status: 401, json: { code: 'NO_AUTENTICADO' } })
    }
    const coop = cooperativas[servidor.sesion]
    const ficha = {
      idCliente: coop.idCliente, identificacion: coop.identificacion, tipoDocumento: 'C', tipoCliente: 'Natural',
      nombres: coop.cliente, apellidos: null, razonSocial: null, nombreComercial: null, estadoCivil: 'Soltero',
      idActividadEconomica: null, estado: 'Activo', email: coop.correo, telefonoCelular: '******4567',
      telefonoConvencional: null, fechaNacimiento: null, fechaRegistro: '2026-11-06T10:00:00Z',
      direcciones: [], emailVerificado: false, idAgenciaRegistro: '001',
    }
    switch (recurso) {
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: `user_${coop.org}`, nombre: `Asesor ${servidor.sesion}`, email: 'asesor@example.invalid', roles: ['ASESOR'], permisos: [], idOrganizacion: coop.org, idAgencia: '001' } })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false } })
      case '/institucion':
      case '/institucion/sesion':
        return route.fulfill({ json: { nombre: coop.nombre, sitioWeb: null, logoUrl: null, origen: 'ENTIDAD' } })
      case '/catalogos/agencias':
        return route.fulfill({ json: [agencia] })
      case '/clientes/busqueda':
        return route.fulfill({ json: { items: [ficha], page: 1, pageSize: 20, total: 1 } })
      case `/clientes/${coop.idCliente}`:
        return route.fulfill({ json: ficha })
      default:
        return recurso.startsWith('/clientes/')
          ? route.fulfill({ status: 404, json: { code: 'CLIENTE_NO_ENCONTRADO' } })
          : route.fulfill({ status: 404, json: { code: 'RUTA_AJENA_AL_ESCENARIO' } })
    }
  })
  return servidor
}

const nombreInput = (page: Page) => page.getByLabel('Nombre o razón social')

async function buscar(page: Page, texto: string) {
  await nombreInput(page).fill(texto)
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
}

/** Busca en la sesión de A y abre la ficha, para dejar sus datos en pantalla, caché e historial */
async function consultarEnA(page: Page) {
  await page.goto('/clientes-busqueda')
  await buscar(page, 'Ana')
  await page.getByRole('link', { name: 'Ana Alfa' }).click()
  await expect(page.getByText(cooperativas.A.identificacion).first()).toBeVisible()
}

async function cerrarSesion(page: Page) {
  await page.getByRole('button', { name: 'Menú de usuario' }).click()
  await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click()
  await expect(page).toHaveURL(/\/login/)
}

async function sinDatosDeA(page: Page) {
  await expect(page.locator('body')).not.toContainText(DATOS_DE_A)
  await expect(page).not.toHaveTitle(DATOS_DE_A)
}

test('búsqueda: al entrar con otra cooperativa no quedan filtros ni resultados de la anterior', async ({ context, page }) => {
  const servidor = await simularServidor(context)
  await consultarEnA(page)
  // «Volver a la búsqueda» restaura filtros y resultados dentro de la misma sesión
  await page.getByRole('link', { name: 'Volver a la búsqueda' }).click()
  await expect(nombreInput(page)).toHaveValue('Ana')
  await cerrarSesion(page)
  await sinDatosDeA(page)

  servidor.sesion = 'B'
  await page.goto('/clientes-busqueda')
  await expect(nombreInput(page)).toHaveValue('')
  await sinDatosDeA(page)
  await buscar(page, 'Ana')
  await expect(page.getByRole('link', { name: 'Berta Beta' })).toBeVisible()
  await sinDatosDeA(page)
})

test('enlace directo: la ficha de un cliente de otra cooperativa responde como inexistente', async ({ context, page }) => {
  const servidor = await simularServidor(context)
  await consultarEnA(page)
  await cerrarSesion(page)

  servidor.sesion = 'B'
  await page.goto('/clientes-busqueda/42')
  await expect(page.getByText('No existe un cliente con ese ID')).toBeVisible()
  await sinDatosDeA(page)
})

test('atrás del navegador: después de cerrar sesión no reaparece la ficha, ni con la sesión de otra cooperativa', async ({ context, page }) => {
  const servidor = await simularServidor(context)
  await consultarEnA(page)
  await cerrarSesion(page)

  await page.goBack()
  await expect(page).toHaveURL(/\/login/)
  await sinDatosDeA(page)

  servidor.sesion = 'B'
  await page.goto('/clientes-busqueda/42')
  await page.goBack()
  await page.goBack()
  await expect(page.getByRole('button', { name: 'Menú de usuario' }).or(page.getByRole('heading').first()).first()).toBeVisible()
  await sinDatosDeA(page)
})

test('dos pestañas: cerrar sesión en una y entrar con otra cooperativa limpia la que quedó abierta', async ({ context, page: primera }) => {
  const servidor = await simularServidor(context)
  await consultarEnA(primera)
  const segunda = await context.newPage()
  await segunda.goto('/clientes-busqueda')
  await cerrarSesion(segunda)
  await expect(primera).toHaveURL(/\/login/)
  await sinDatosDeA(primera)

  servidor.sesion = 'B'
  await segunda.goto('/clientes-busqueda')
  await expect(primera.getByText('No existe un cliente con ese ID')).toBeVisible()
  await sinDatosDeA(primera)
})

test('dos pestañas: si la sesión pasa a otra cooperativa sin cerrarse, la que quedó abierta se limpia', async ({ context, page: primera }) => {
  const servidor = await simularServidor(context)
  await consultarEnA(primera)

  // La cookie se reemplaza sin «Cerrar sesión»: sesión vencida o entrada directa por /auth/login
  servidor.sesion = 'B'
  const segunda = await context.newPage()
  await segunda.goto('/clientes-busqueda')
  await expect(segunda.getByText('Cooperativa Beta').first()).toBeAttached()

  // Sin recargar ni tocar la primera pestaña
  await expect(primera.getByText('No existe un cliente con ese ID')).toBeVisible()
  await sinDatosDeA(primera)
})
