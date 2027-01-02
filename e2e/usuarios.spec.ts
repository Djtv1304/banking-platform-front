import { createHash } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'
import { revisarAcceso } from './helpers/revision-acceso'

test('SEG-I05 abre una campaña, confirma dos accesos y retira el tercero', async ({ page }) => {
  const base = '/seguridad/certificaciones/campanas'
  const fin = new Date(Date.now() + 7 * 86400_000).toISOString()
  const agencia = { idAgencia: '002', codigo: 'SUR', nombre: 'Sucursal Sur', tipoAgencia: 'Sucursal', provincia: 'Guayas', ciudad: 'Guayaquil', estado: 'A', principal: true }
  const personas = ['Cajera QA', 'Asesora QA', 'Auditor QA'].map((nombre, i) => ({
    idUsuario: i + 30, nombres: nombre.split(' ')[0], apellidos: 'QA',
    username: `perfil-${i}`, email: `perfil-${i}@example.invalid`, rol: ['CAJERO', 'ASESOR', 'AUDITOR'][i],
    estado: 'Activo', idAgencia: '002', vinculado: true, fechaCreacion: fin,
  }))
  const decisiones = new Map<number, { decision: 'Confirmar' | 'Retirar'; comentario: string }>()
  let rol = 'ADMIN'
  let abierta = false
  const resumen = () => ({
    idCampana: 5, periodoDesde: '2026-10-01', periodoHasta: '2026-12-31',
    venceUtc: fin, cerradaUtc: decisiones.size === 3 ? fin : null, total: 3, decididos: decisiones.size,
  })
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    if (path === '/auth/me') return route.fulfill({
      json: { idUsuario: `user_${rol.toLowerCase()}`, nombre: 'Operador QA', email: 'operador@example.invalid', idOrganizacion: null, idAgencia: '002', roles: [rol], permisos: [] },
    })
    if (path === '/auth/agencias') return route.fulfill({
      json: { idAgencia: '002', idAgenciaPrincipal: '002', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false },
    })
    if (path === '/usuarios/busqueda' || path === '/usuarios') {
      const q = path.endsWith('busqueda') ? route.request().postDataJSON().q : new URL(route.request().url()).searchParams.get('q')
      return route.fulfill({ json: { items: personas.filter((persona) => persona.nombres.toLowerCase().includes(String(q).toLowerCase())), page: 1, pageSize: 15, total: 1 } })
    }
    if (path === base && route.request().method() === 'POST') {
      expect(route.request().postDataJSON()).toMatchObject({ personas: [{ usuarioId: 30 }, { usuarioId: 31 }, { usuarioId: 32 }] })
      abierta = true
      return route.fulfill({ status: 201, json: { idCampana: 5, totalAccesos: 3 } })
    }
    if (path === base) return route.fulfill({ json: abierta && rol === 'SUPERVISOR' ? [resumen()] : [] })
    if (path === `${base}/5/accesos`) return route.fulfill({
      json: {
        ...resumen(),
        accesos: personas.map((persona) => {
          const decision = decisiones.get(persona.idUsuario)
          return {
            idAcceso: persona.idUsuario, usuarioId: persona.idUsuario, nombre: `${persona.nombres} QA`,
            codigoAcceso: persona.rol, ultimoAcceso: null, agencias: ['002'],
            decision: decision?.decision ?? null, comentario: decision?.comentario ?? null,
            decididoPor: decision ? 10 : null, fechaDecisionUtc: decision ? fin : null,
          }
        }),
      },
    })
    const resolucion = path.match(/\/accesos\/(\d+)\/(confirmacion|retiro)$/)
    if (resolucion) {
      expect(rol).toBe('SUPERVISOR')
      const acceso = Number(resolucion[1])
      const decision = resolucion[2] === 'retiro' ? 'Retirar' : 'Confirmar'
      const { comentario } = route.request().postDataJSON() as { comentario: string }
      expect(comentario).toBe('Revisado en campaña QA')
      decisiones.set(acceso, { decision, comentario })
      return route.fulfill({ json: { idAcceso: acceso, decididoPor: 10, fechaDecisionUtc: fin } })
    }
    return route.fulfill({ status: 404, json: { detail: 'Ruta fuera del escenario' } })
  })

  await page.goto('/seguridad/certificaciones')
  await page.getByLabel('Desde', { exact: true }).fill('2026-10-01')
  await page.getByLabel('Hasta', { exact: true }).fill('2026-12-31')
  await page.getByLabel('Plazo de revisión').fill(fin.slice(0, 16))
  for (const persona of personas) {
    await page.getByLabel('Buscar personal').fill(persona.nombres)
    await page.getByRole('button', { name: new RegExp(`${persona.nombres} QA`) }).click()
  }
  await page.getByRole('button', { name: 'Abrir campaña' }).click()
  await expect(page.getByText('Campaña creada con 3 accesos.')).toBeVisible()

  rol = 'SUPERVISOR'
  await page.reload()
  await expect(page.getByText('0 de 3 revisados')).toBeVisible()
  for (const [index, persona] of personas.entries()) {
    const accion = index === 2 ? 'Retirar' : 'Confirmar'
    await page.getByRole('row', { name: new RegExp(`${persona.nombres} QA`) }).getByRole('button', { name: accion }).click()
    const dialogo = page.getByRole('dialog')
    await expect(dialogo.getByRole('button', { name: accion })).toBeDisabled()
    if (accion === 'Confirmar') await dialogo.getByRole('checkbox').check()
    await dialogo.getByLabel('Comentario de la decisión').fill('Revisado en campaña QA')
    await dialogo.getByRole('button', { name: accion }).click()
    await expect(dialogo).toBeHidden()
  }
  await expect(page.getByText('3 de 3 revisados')).toBeVisible()
  await expect(page.getByText('Cerrada', { exact: true })).toBeVisible()
  await expect(page.getByRole('row', { name: /Auditor QA/ })).toContainText('Acceso retirado')
  expect(decisiones.get(32)?.decision).toBe('Retirar')
})

test('E1-04 protege la edición propia y permite asignar varios roles a otro usuario', async ({ page }) => {
  test.setTimeout(90_000)
  const email = 'admin@e104.invalid'
  const agencia = { idAgencia: '001', codigo: 'MATRIZ', nombre: 'Matriz', tipoAgencia: 'Matriz', provincia: 'Guayas', ciudad: 'Guayaquil', estado: 'A', principal: true }
  const sucursal = { ...agencia, idAgencia: '002', codigo: 'SUR', nombre: 'Sucursal Sur', tipoAgencia: 'Sucursal', principal: false }
  const norte = { ...sucursal, idAgencia: '003', codigo: 'NORTE', nombre: 'Sucursal Norte' }
  const permitidas = [agencia, sucursal, norte]
  let operativa: string | null = null
  const contexto = () => ({ idAgencia: operativa, idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: permitidas, requiereSeleccionAgencia: false, alcanceGlobal: true, accesoTodasAgencias: true })
  const usuario = {
    idUsuario: 29, username: 'admin.qa', nombres: 'Admin', apellidos: 'QA', email,
    rol: 'ADMIN', estado: 'Activo', idAgencia: '001', vinculado: true,
    fechaCreacion: '2026-11-09T04:26:40.093000', cedula: '1724016660', ultimoAcceso: null,
    estadoInvitacion: null, bloqueo: null,
  }
  let rolesOtro = ['CONTADOR']
  let asignaciones = { idUsuario: 30, idAgenciaPrincipal: '001', agencias: [agencia], version: 1 }
  const otroUsuario = () => ({ ...usuario, idUsuario: 30, nombres: 'Andrea', email: 'andrea@e104.invalid', idAgencia: asignaciones.idAgenciaPrincipal, rol: rolesOtro[0], roles: rolesOtro })

  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    switch (path) {
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'user_e104', nombre: 'Admin QA', email, idOrganizacion: null, idAgencia: operativa, roles: ['ADMIN'], permisos: ['usuariosEditar'] } })
      case '/auth/refresh':
        return route.fulfill({ status: 204 })
      case '/auth/agencias':
        return route.fulfill({ json: contexto() })
      case '/auth/agencia-activa':
        expect(route.request().postDataJSON()).toEqual({ idAgencia: '002' })
        operativa = '002'
        return route.fulfill({ json: contexto() })
      case '/catalogos/agencias':
        return route.fulfill({ json: permitidas })
      case '/usuarios/29':
        return route.fulfill({ json: usuario })
      case '/usuarios/29/agencias':
        return route.fulfill({ json: { idUsuario: 29, idAgenciaPrincipal: '001', agencias: [agencia], version: 1 } })
      case '/usuarios/29/agencias/historial':
        return route.fulfill({ json: { items: [], page: 1, pageSize: 20, total: 0 } })
      case '/usuarios/30':
        return route.fulfill({ json: otroUsuario() })
      case '/usuarios/30/agencias':
        if (route.request().method() === 'PUT') {
          expect(route.request().postDataJSON()).toEqual({ idAgencias: ['001', '002', '003'], idAgenciaPrincipal: '003', version: 1 })
          asignaciones = { ...asignaciones, idAgenciaPrincipal: '003', agencias: permitidas.map((a) => ({ ...a, principal: a.idAgencia === '003' })), version: 2 }
        }
        return route.fulfill({ json: asignaciones })
      case '/usuarios/30/roles':
        expect(route.request().method()).toBe('PUT')
        expect(route.request().postDataJSON()).toEqual({ roles: ['CONTADOR', 'AUDITOR'] })
        return route.fulfill({ status: 202, json: { idSolicitud: 55, estado: 'Pendiente', requiereAprobacion: true } })
      default:
        return route.fulfill({ status: 404, json: { detail: 'Ruta ajena al escenario' } })
    }
  })

  await page.goto('/usuarios/29')
  await expect(page.getByText('Tu usuario')).toBeVisible()
  const agencias = page.getByRole('region', { name: 'Asignaciones de agencias' })
  await expect(agencias.getByLabel('Agencia principal')).toBeDisabled()
  await expect(agencias.getByRole('button', { name: 'Guardar asignaciones' })).toHaveCount(0)
  await agencias.getByRole('button', { name: 'Ver historial de agencias' }).click()
  await expect(agencias.getByText('No hay cambios registrados.')).toBeVisible()

  await page.goto('/usuarios/30')
  const rolesYAgencia = page.getByRole('region', { name: 'Rol y agencia' })
  await rolesYAgencia.getByRole('button', { name: 'Cambiar', exact: true }).first().click()
  const dialogo = page.getByRole('dialog', { name: 'Cambiar roles' })
  await expect(dialogo.getByRole('checkbox', { name: /Contador/i })).toBeChecked()
  await dialogo.getByRole('checkbox', { name: /Auditor/i }).check()
  await dialogo.getByRole('button', { name: 'Enviar a aprobación' }).click()
  await expect(page.getByText(/Solicitud #55 enviada a aprobación/)).toBeVisible()
  await expect(rolesYAgencia.getByText(/Contador, Auditor/i)).toHaveCount(0)
  // Aprobada y aplicada por el servidor
  rolesOtro = ['CONTADOR', 'AUDITOR']
  await page.reload()
  await expect(rolesYAgencia.getByText(/Contador, Auditor/i)).toBeVisible({ timeout: 15_000 })
  await agencias.getByRole('checkbox', { name: /Sucursal Sur/ }).check()
  await agencias.getByRole('checkbox', { name: /Sucursal Norte/ }).check()
  await expect(agencias.getByRole('checkbox', { checked: true })).toHaveCount(3)
  await agencias.getByLabel('Agencia principal').selectOption('003')
  await agencias.getByRole('button', { name: 'Guardar asignaciones' }).click()
  await expect(rolesYAgencia.getByRole('listitem').filter({ hasText: 'Agencia principal' })).toContainText('Sucursal Norte')

  const selector = page.getByLabel('Seleccionar agencia operativa')
  await expect(page.getByText('Acceso a todas las agencias').first()).toBeVisible()
  await selector.selectOption('002')
  await selector.locator('..').getByRole('button', { name: 'Cambiar', exact: true }).click()
  // Cambiar de agencia recarga la misma pantalla con la agencia nueva
  await expect(selector.locator('..').getByRole('button', { name: 'Cambiar', exact: true })).toBeDisabled()
  await expect(selector).toHaveValue('002')
  await expect(page).toHaveURL('/usuarios/30')
  await expect(page.getByText('Acceso a todas las agencias').first()).toBeVisible()
})

test('E1-04 muestra el traslado de agencia y actualiza el historial', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const matriz = { idAgencia: '001', codigo: 'MATRIZ', nombre: 'Matriz', tipoAgencia: 'Matriz', provincia: 'Guayas', ciudad: 'Guayaquil', estado: 'A', principal: true }
  const sucursal = { ...matriz, idAgencia: '002', codigo: 'SUR', nombre: 'Sucursal Sur', tipoAgencia: 'Sucursal' }
  let actual = matriz

  const usuario = () => ({
    idUsuario: 31, username: 'cajero.qa', nombres: 'Cajero', apellidos: 'QA', email: 'cajero@e104.invalid',
    rol: 'CAJERO', roles: ['CAJERO'], estado: 'Activo', idAgencia: actual.idAgencia, vinculado: true,
    fechaCreacion: '2026-11-09T04:26:40.093000', cedula: '1724016660', ultimoAcceso: null,
    estadoInvitacion: null, bloqueo: null,
  })

  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '')
    switch (path) {
      case '/auth/me':
        return route.fulfill({ json: { idUsuario: 'user_e104', nombre: 'Admin QA', email: 'admin@e104.invalid', idOrganizacion: null, idAgencia: '001', roles: ['ADMIN'], permisos: ['usuariosEditar'] } })
      case '/auth/refresh':
        return route.fulfill({ status: 204 })
      case '/auth/agencias':
        return route.fulfill({ json: { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [matriz], agenciasPermitidas: [matriz, sucursal], requiereSeleccionAgencia: false, alcanceGlobal: true } })
      case '/catalogos/agencias':
        return route.fulfill({ json: [matriz, sucursal] })
      case '/usuarios/31':
        return route.fulfill({ json: usuario() })
      case '/usuarios/31/agencias':
        return route.fulfill({ json: { idUsuario: 31, idAgenciaPrincipal: actual.idAgencia, agencias: [actual], version: actual === matriz ? 1 : 2 } })
      case '/usuarios/31/agencias/historial': {
        const items = actual === matriz ? [] : [{ idHistorial: 2, idAgencia: '002', accion: 'PRINCIPAL', principalAnterior: '001', principalNueva: '002', realizadoPor: 29, nombreActor: 'Admin QA', agenciaActor: '001', fechaUtc: '2026-11-23T14:00:00Z' }]
        return route.fulfill({ json: { items, page: 1, pageSize: 20, total: items.length } })
      }
      case '/usuarios/31/agencia':
        expect(route.request().method()).toBe('PUT')
        expect(route.request().postDataJSON()).toEqual({ idAgencia: '002' })
        actual = sucursal
        return route.fulfill({ json: usuario() })
      default:
        return route.fulfill({ status: 404, json: { detail: 'Ruta ajena al escenario' } })
    }
  })

  await page.goto('/usuarios/31')
  const rolesYAgencia = page.getByRole('region', { name: 'Rol y agencia' })
  await rolesYAgencia.getByRole('button', { name: 'Ver historial de agencias' }).click()
  await expect(rolesYAgencia.getByText('No hay cambios registrados.')).toBeVisible()
  await rolesYAgencia.getByRole('listitem').filter({ hasText: 'Agencia principal' }).getByRole('button', { name: 'Cambiar' }).click()
  const dialogo = page.getByRole('dialog', { name: 'Cambiar agencia' })
  await dialogo.getByLabel('Agencia', { exact: true }).selectOption('002')
  await dialogo.getByRole('button', { name: 'Guardar agencia' }).click()
  await expect(dialogo).toBeHidden()
  await expect(rolesYAgencia.getByRole('listitem').filter({ hasText: 'Agencia principal' })).toContainText('Sucursal Sur')
  const cambio = rolesYAgencia.getByRole('row').filter({ has: page.getByRole('cell', { name: 'PRINCIPAL', exact: true }) })
  await expect(cambio).toContainText('Admin QA')
  await page.screenshot({ path: testInfo.outputPath('e104-traslado.png'), fullPage: true })
})

const agenciaSeguridad = { tipoAgencia: 'Matriz', provincia: 'Guayas', ciudad: 'Guayaquil', idAgencia: '001', codigo: 'MATRIZ', nombre: 'Matriz', estado: 'A', principal: true }
const usuarioSeguridad = {
  idUsuario: 32, username: 'cajero.e104', nombres: 'Ana', apellidos: 'QA', email: 'ana@e104.invalid',
  rol: 'CAJERO', roles: ['CAJERO'], estado: 'Activo', idAgencia: '001', vinculado: true,
  fechaCreacion: '2026-11-09T04:26:40.093000', cedula: '1724016660', ultimoAcceso: null,
  estadoInvitacion: null, bloqueo: null,
}

for (const resultado of ['Rechazada', 'Ejecutada'] as const) {
  test('E1-04 confirmado por E0-08: ' + resultado, async ({ page }) => {
    let estado: string = 'Pendiente'
    let escrituras = 0
    await page.route('**/api/v1/**', (route) => {
      const path = new URL(route.request().url()).pathname
      if (path === '/api/v1/usuarios/32/roles') {
        if (escrituras++) return route.fulfill({ status: 409, json: { code: 'SOLICITUD_YA_PENDIENTE' } })
        return route.fulfill({ status: 202, json: { idSolicitud: 123, estado: 'Pendiente', requiereAprobacion: true } })
      }
      if (path === '/api/v1/aprobaciones') return route.fulfill({ json: bandejaPropia(escrituras ? [{
        ...solicitudPropia(123, 'Directorio', '32', estado), codigoTransaccion: 'SEG-USUARIO-ROLES', tipoObjetivo: 'UsuarioRoles',
      }] : []) })
      if (path === '/api/v1/aprobaciones/123') {
        return route.fulfill({ json: {
          idSolicitud: 123, codigoTransaccion: 'SEG-USUARIO-ROLES', tipoObjetivo: 'UsuarioRoles', idObjetivo: '32',
          estado, idAgencia: null, fechaSolicitud: '2026-11-24T12:00:00Z',
          solicitante: { sujeto: 'admin', nombre: 'Admin QA', idInterno: 29 },
          resolutor: null, fechaResolucion: null, comentario: null, codigoError: null,
          puedeAprobar: false, puedeRechazar: false, puedeCancelar: estado === 'Pendiente',
          antes: { roles: ['CAJERO'] }, despues: { roles: ['CAJERO', 'AUDITOR'] }, eventos: [],
        } })
      }
      if (path === '/api/v1/usuarios/32') return route.fulfill({ json: {
        ...usuarioSeguridad, roles: estado === 'Ejecutada' ? ['CAJERO', 'AUDITOR'] : ['CAJERO'],
      } })
      return responderBase(route)
    })

    await page.goto('/usuarios/32')
    const fichaRoles = page.getByRole('listitem').filter({ has: page.getByText('Roles', { exact: true }) })
    await fichaRoles.getByRole('button', { name: 'Cambiar' }).click()
    const dialogo = page.getByRole('dialog')
    const guardar = async () => {
      await dialogo.getByRole('checkbox', { name: /Auditor/i }).check()
      await dialogo.getByRole('button', { name: 'Enviar a aprobación' }).click()
    }
    await guardar()
    const aviso = page.getByRole('status').filter({ hasText: 'Solicitud #123 enviada a aprobación.' })
    await expect(aviso).toBeVisible()
    await expect(fichaRoles.getByRole('button')).toBeDisabled()
    await expect(fichaRoles).not.toContainText('Auditor')
    await expect(page.getByRole('button', { name: /Actualizar estado/ })).toHaveCount(0)
    const fila = await verEnAprobaciones(page, 123)
    await expect(fila).toContainText('Roles de usuario: 32')
    await expect(fila).toContainText('Pendiente')
    await fila.getByRole('link').click()
    await expect(page.getByRole('heading', { name: 'Solicitud #123' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Aprobar', exact: true })).toHaveCount(0)
    estado = resultado
    await page.getByRole('button', { name: 'Actualizar estado', exact: true }).click()
    await expect(page.getByText(resultado, { exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Consultar ficha del usuario' }).click()
    // La ficha se libera sola al resolverse la solicitud
    await expect(fichaRoles.getByRole('button')).toBeEnabled()
    await expect(aviso).toHaveCount(0)
    if (resultado === 'Ejecutada') await expect(fichaRoles).toContainText('Auditor')
    else await expect(fichaRoles).not.toContainText('Auditor')
    expect(escrituras).toBe(1)
    if (resultado === 'Ejecutada') return
    // Otra solicitud en curso que esta sesión no conoce: la rechaza el servidor y se explica
    await fichaRoles.getByRole('button', { name: 'Cambiar' }).click()
    await guardar()
    await expect(dialogo.getByText(/Ya hay una solicitud en curso para este usuario/)).toBeVisible()
    expect(escrituras).toBe(2)
  })
}

test('E1-04 conserva el borrador ante jerarqu\u00eda e incompatibilidad', async ({ page }) => {
  let intentos = 0
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/v1/usuarios/32') return route.fulfill({ json: usuarioSeguridad })
    if (path === '/api/v1/usuarios/32/roles') {
      const code = ++intentos === 1 ? 'NIVEL_INSUFICIENTE' : 'ROLES_INCOMPATIBLES'
      return route.fulfill({ status: 422, json: { detail: { code, message: code } } })
    }
    return responderBase(route)
  })
  await page.goto('/usuarios/32')
  await page.getByRole('listitem').filter({ has: page.getByText('Roles', { exact: true }) }).getByRole('button', { name: 'Cambiar' }).click()
  const dialogo = page.getByRole('dialog')
  const auditor = dialogo.getByRole('checkbox', { name: /Auditor/i })
  await auditor.check()
  await dialogo.getByRole('button', { name: 'Enviar a aprobación' }).click()
  await expect(dialogo.getByText(/nivel de autorizaci\u00f3n es insuficiente/)).toBeVisible()
  await expect(auditor).toBeChecked()
  await dialogo.getByRole('checkbox', { name: /Contador/i }).check()
  await dialogo.getByRole('button', { name: 'Enviar a aprobación' }).click()
  await expect(dialogo.getByText(/impide combinar los roles/)).toBeVisible()
  await expect(auditor).toBeChecked()
})

test('E1-04 separa el correo vinculado y exige consultar su conciliaci\u00f3n', async ({ page }) => {
  const confirmado = { ...usuarioSeguridad }
  const patches: unknown[] = []
  await page.route('**/api/v1/**', async (route) => {
    if (new URL(route.request().url()).pathname !== '/api/v1/usuarios/32') return responderBase(route)
    if (route.request().method() === 'GET') return route.fulfill({ json: confirmado })
    const patch = route.request().postDataJSON()
    patches.push(patch)
    if (patch.email) return route.fulfill({ status: 503, json: { detail: { code: 'CORREO_EN_CONCILIACION' } } })
    Object.assign(confirmado, patch)
    return route.fulfill({ json: confirmado })
  })

  await page.goto('/usuarios/32')
  await page.getByRole('button', { name: 'Editar', exact: true }).click()
  const datos = page.getByRole('form', { name: 'Editar datos personales' })
  await datos.getByLabel('Nombres').fill('Anita')
  await datos.getByLabel('Correo electr\u00f3nico').fill('anita@e104.invalid')
  const guardar = datos.getByRole('button', { name: 'Guardar cambios' })
  await guardar.click()
  await expect(guardar).toBeDisabled()
  expect(patches).toEqual([{ nombres: 'Anita' }, { email: 'anita@e104.invalid' }])
  const consultar = page.getByRole('button', { name: 'Consultar estado del cambio' })
  await consultar.click()
  await expect(page.getByText(/no confirma el cambio/)).toBeVisible()
  await expect(guardar).toBeDisabled()
  confirmado.email = 'anita@e104.invalid'
  await consultar.click()
  await expect(consultar).toHaveCount(0)
  expect(patches).toHaveLength(2)
})

test('E0-08 consulta la misma aprobacion al recuperar un cambio de roles', async ({ page }) => {
  let estado = 'Pendiente'
  let aprobaciones = 0
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/v1/aprobaciones/124/aprobar') {
      aprobaciones++
      estado = 'Aprobada'
      return route.fulfill({ status: 503, json: { detail: { code: 'APROBACION_PENDIENTE_RECUPERACION' } } })
    }
    if (path === '/api/v1/aprobaciones/124') return route.fulfill({ json: {
      idSolicitud: 124, codigoTransaccion: 'SEG-USUARIO-ROLES', tipoObjetivo: 'UsuarioRoles', idObjetivo: '32',
      estado, idAgencia: null, fechaSolicitud: '2026-11-24T12:00:00Z',
      solicitante: { sujeto: 'otro_admin', nombre: 'Otra persona', idInterno: 40 },
      resolutor: null, fechaResolucion: null, comentario: null, codigoError: null,
      puedeAprobar: estado === 'Pendiente', puedeRechazar: estado === 'Pendiente', puedeCancelar: false,
      antes: { roles: ['CAJERO'] }, despues: { roles: ['AUDITOR'] }, eventos: [],
    } })
    return responderBase(route)
  })
  await page.goto('/aprobaciones/124')
  await page.getByRole('button', { name: 'Aprobar', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Aprobar', exact: true }).click()
  await expect(page.getByText(/est\u00e1 en recuperaci\u00f3n/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Aprobar', exact: true })).toHaveCount(0)
  estado = 'Ejecutada'
  await page.getByRole('button', { name: 'Actualizar estado', exact: true }).click()
  await expect(page.getByText('Ejecutada', { exact: true })).toBeVisible()
  expect(aprobaciones).toBe(1)
})

test('SEG009 · excepción para usar contraseña y segundo factor y revisión independiente con datos simulados', async ({ page }) => {
  const propuesta = { horas: 2, motivo: 'Reposición de equipo', controles: 'Supervisión presencial de operaciones' }
  let actor = 'qa1'
  let escrituras = 0
  let error = true
  await page.route('**/api/v1/**', route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/v1/auth/me') return route.fulfill({ json: {
      idUsuario: actor, nombre: 'Admin QA', email: 'admin@e104.invalid', roles: ['ADMIN'],
      permisos: ['seg:directorio:solicitar', 'seg:mfa:solicitar', 'seg:mfa:aprobar'], idOrganizacion: null, idAgencia: '001',
    } })
    if (path === '/api/v1/usuarios/32/acceso') return route.fulfill({ json: accesoDirectorio })
    if (path === '/api/v1/usuarios/32') return route.fulfill({ json: usuarioSeguridad })
    if (path === '/api/v1/usuarios/32/excepcion-mfa') {
      if (route.request().method() === 'GET') return route.fulfill({ json: {
        idSolicitud: 74, desdeUtc: '2026-11-24T10:00:00Z', hastaUtc: '2026-11-24T12:00:00Z',
        controles: 'Revisión diaria de movimientos', dentroDePlazo: error, revocadaPorCorte: error,
      } })
      escrituras++
      expect(route.request().method()).toBe('POST')
      expect(route.request().postDataJSON()).toEqual(propuesta)
      return error ? route.fulfill({ status: 409, json: { traceId: 'qa-traza-mfa', code: 'SOLICITUD_YA_PENDIENTE' } })
        : route.fulfill({ status: 202, json: { idSolicitud: 75 } })
    }
    if (path === '/api/v1/aprobaciones') return route.fulfill({ json: bandejaPropia(escrituras > 1 ? [solicitudPropia(75, 'Personal', '32')] : []) })
    if (path === '/api/v1/aprobaciones/75') return route.fulfill({ json: {
      idSolicitud: 75, codigoTransaccion: 'SEG-MFA-EXCEPCION', tipoObjetivo: 'Personal', idObjetivo: '32',
      estado: 'Pendiente', idAgencia: null, fechaSolicitud: '2026-11-24T12:00:00Z',
      solicitante: { sujeto: 'qa1', nombre: null, idInterno: 29 }, resolutor: null, fechaResolucion: null,
      comentario: null, codigoError: null, puedeAprobar: true, puedeRechazar: true, puedeCancelar: false,
      antes: {}, despues: propuesta, eventos: [],
    } })
    return responderBase(route)
  })
  await abrirFicha(page)
  if (process.env.VITE_SEG009_QA !== '1') {
    await expect(page.getByText(/excepciones temporales para usar contraseña y segundo factor/)).toHaveCount(0)
    expect(escrituras).toBe(0)
    return
  }
  async function solicitar() {
    await page.getByRole('button', { name: 'Gestionar excepción temporal de MFA' }).click()
    await expect(page.getByText(error ? 'Revocada por corte de acceso' : 'Fuera del plazo')).toBeVisible()
    await expect(page.getByText('Dentro del plazo', { exact: true })).toHaveCount(0)
    await page.getByLabel('Motivo (10').fill(propuesta.motivo)
    await page.getByLabel('Medidas de seguridad adicionales (20').fill(propuesta.controles)
    const enviar = page.getByRole('button', { name: 'Solicitar aprobación' })
    await page.getByLabel('Duración (1 a 24 horas)').fill('25')
    await expect(enviar).toBeDisabled()
    await page.getByLabel('Duración (1 a 24 horas)').fill('2')
    await enviar.click()
  }
  await solicitar()
  await expect(page.getByText('qa-traza-mfa').first()).toBeVisible()
  await expect(page.getByText(/Ya hay una solicitud en curso para este usuario/)).toBeVisible()
  error = false
  await abrirFicha(page)
  await solicitar()
  const fila = await verEnAprobaciones(page, 75)
  await expect(fila).toContainText('Excepción temporal de MFA: Usuario #32')
  await expect(fila).toContainText('Pendiente')
  await fila.getByRole('link').click()
  await expect(page.getByRole('heading', { name: 'Excepción temporal para usar contraseña y segundo factor' })).toBeVisible()
  await expect(page.getByText('Medidas de seguridad adicionales', { exact: true })).toBeVisible()
  await expect(page.getByText(propuesta.controles)).toBeVisible()
  const aprobar = page.getByRole('button', { name: 'Aprobar', exact: true })
  await expect(aprobar).toHaveCount(0)
  actor = 'qa2'
  await page.reload()
  await expect(aprobar).toBeVisible()
  expect(escrituras).toBe(2)
})

/** Solicitud propia tal como la entrega la bandeja «mias» */
function solicitudPropia(idSolicitud: number, tipoObjetivo: 'Directorio' | 'Personal', idObjetivo: string, estado = 'Pendiente') {
  return {
    idSolicitud, codigoTransaccion: tipoObjetivo === 'Personal' ? 'SEG-MFA-EXCEPCION' : 'SEG-DIRECTORIO', tipoObjetivo, idObjetivo,
    estado, idAgencia: null, fechaSolicitud: '2026-11-24T12:00:00Z', solicitante: { sujeto: 'qa1', nombre: 'Admin QA', idInterno: 29 },
    resolutor: null, fechaResolucion: null, comentario: null, codigoError: null,
    puedeAprobar: false, puedeRechazar: false, puedeCancelar: false,
  }
}

const bandejaPropia = (items: unknown[]) => ({ items, total: items.length, page: 1, pageSize: 100, pendientesParaMi: 0, diasResaltar: 12 })

/** Usuarios ya no sigue solicitudes: el estado se consulta solo en Aprobaciones */
async function sinSeguimiento(page: Page) {
  await expect(page.getByText(/Mis solicitudes de directorio|Historial de solicitudes/)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Actualizar estado' })).toHaveCount(0)
}

/** Desde la confirmación abre «Mis solicitudes» y devuelve la fila de la solicitud */
async function verEnAprobaciones(page: Page, id: number) {
  const aviso = page.getByRole('status').filter({ hasText: 'Puedes consultarla en Aprobaciones, en «Mis solicitudes».' })
  await expect(aviso).toContainText(String(id))
  await sinSeguimiento(page)
  await aviso.getByRole('link', { name: 'Ir a Mis solicitudes' }).click()
  await expect(page).toHaveURL(/\/aprobaciones\?bandeja=mias$/)
  await expect(page.getByRole('button', { name: 'Mis solicitudes', exact: true })).toHaveAttribute('aria-pressed', 'true')
  return page.getByRole('table', { name: 'Mis solicitudes' }).getByRole('row').filter({ has: page.getByRole('link', { name: '#' + id, exact: true }) })
}

async function abrirFicha(page: import('@playwright/test').Page) {
  await page.goto('/usuarios')
  await expect(page.getByRole('tab', { name: 'Directorio corporativo' })).toHaveCount(0)
  const busqueda = page.waitForRequest(req => req.url().endsWith('/usuarios/busqueda') && req.postDataJSON().q === 'Ana')
  await page.getByLabel('Buscar', { exact: true }).fill('Ana')
  await busqueda
  await page.locator('a[href="/usuarios/32"]:visible').first().click()
  await expect(page.getByRole('region', { name: 'Acceso', exact: true })).toBeVisible()
}

function responderBase(route: import('@playwright/test').Route) {
  const path = new URL(route.request().url()).pathname
  if (path === '/api/v1/auth/me') return route.fulfill({ json: {
    idUsuario: 'user_e104', nombre: 'Admin QA', email: 'admin@e104.invalid', roles: ['ADMIN'],
    permisos: ['usuariosEditar'], idOrganizacion: null, idAgencia: '001',
  } })
  if (path === '/api/v1/auth/refresh') return route.fulfill({ status: 204 })
  if (path === '/api/v1/auth/agencias') return route.fulfill({ json: {
    idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agenciaSeguridad],
    agenciasPermitidas: [agenciaSeguridad], requiereSeleccionAgencia: false, alcanceGlobal: true,
  } })
  if (path === '/api/v1/catalogos/agencias') return route.fulfill({ json: [agenciaSeguridad] })
  if (path === '/api/v1/usuarios/32/agencias') return route.fulfill({ json: { idUsuario: 32, idAgenciaPrincipal: '001', agencias: [agenciaSeguridad], version: 1 } })
  if (path === '/api/v1/usuarios/busqueda') return route.fulfill({ json: { items: [usuarioSeguridad], total: 1, page: 1, pageSize: 20 } })
  if (path === '/api/v1/aprobaciones') return route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 100, pendientesParaMi: 0, diasResaltar: 12 } })
  if (path === '/api/v1/aprobaciones/accesos') return route.fulfill({ json: { puedeVer: true, puedeSolicitar: true, pendientesParaMi: 0, diasResaltar: 3 } })
  if (path === '/api/v1/aprobaciones/notificaciones') return route.fulfill({ json: { items: [], total: 0 } })
  return route.fulfill({ status: 404 })
}

test('directorios envia filtros personales en el cuerpo para buscar y exportar', async ({ page }) => {
  const consultas: { url: string; datos: unknown }[] = []
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/v1/auth/me') {
      return route.fulfill({ json: {
        idUsuario: 'user_qa_directorios', nombre: 'Admin QA', email: 'admin@example.invalid',
        roles: ['ADMIN'], permisos: ['org-exportar'], idOrganizacion: null, idAgencia: '001',
      } })
    }
    if (path === '/api/v1/aprobaciones') return route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 100, pendientesParaMi: 0, diasResaltar: 12 } })
    if (path === '/api/v1/seguridad/directorio-agencias') {
      return route.fulfill({ json: [{
        idAgencia: '001', codigo: 'MTZ-UIO', tipoAgencia: 'Matriz',
        estado: 'A', idCiudad: 1, telefono: null, direccion: null, fechaCreacion: '2026-11-29',
      }] })
    }
    if (path === '/api/v1/seguridad/directorio-usuarios/busqueda') {
      expect(route.request().method()).toBe('POST')
      const datos = route.request().postDataJSON()
      consultas.push({ url: route.request().url(), datos })
      if (datos.formato === 'csv') {
        return route.fulfill({ contentType: 'text/csv; charset=utf-8', body: 'idUsuario,estado\n32,Activo\n' })
      }
      return route.fulfill({ json: {
        items: [{ ...usuarioSeguridad, idAgencia: '001', email: '' }],
        page: 1, pageSize: 20, total: 1,
      } })
    }
    return responderBase(route)
  })

  await page.goto('/organizacion/directorios')
  await expect(page.getByRole('heading', { name: 'Directorios' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Activo' })).toBeVisible()
  await page.getByRole('button', { name: 'Usuarios', exact: true }).click()
  await page.getByLabel('Nombre', { exact: true }).fill('Persona de prueba')
  await page.getByRole('button', { name: 'Aplicar filtros' }).click()
  await expect(page.getByRole('cell', { name: '001 – MTZ-UIO' })).toBeVisible()
  const descarga = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar página CSV' }).click()
  expect((await descarga).suggestedFilename()).toBe('usuarios.csv')
  const filtradas = consultas.filter(({ datos }) => (datos as { nombre?: string }).nombre === 'Persona de prueba')
  expect(filtradas).toHaveLength(2)
  for (const { url, datos } of filtradas) {
    expect(new URL(url).search).toBe('')
    expect(datos).toMatchObject({ nombre: 'Persona de prueba', page: 1, pageSize: 20 })
  }
})

const fotoDirectorio = {
  estado: 'Activo', roles: ['ASESOR', 'CAJERO'], agencia: '001',
  desde: '2026-01-10T13:00:17.123456Z', hasta: null, soporte: false,
}

const accesoDirectorio = {
  idUsuario: 32, estado: 'Activo', vigenteDesde: '2026-01-10T13:00:17.123456Z', vigenteHasta: '2026-01-12T13:00:00Z',
  baja: null, soporteTemporal: true, intentosFallidos: 0, bloqueoHasta: null,
  bloqueoTemporal: false, identidadVerificada: false, fueraDeVigencia: false, inactivoPorDesuso: false,
  politica: { intentos: 3, minutosBloqueo: 30, diasSinUso: 90, minutosInactividad: 15 },
}

test('SEG-I04.4 · cambio en móvil, aprobación independiente y sincronización parcial', async ({ page }, testInfo) => {
  test.setTimeout(90000)
  await page.setViewportSize({ width: 390, height: 844 })
  const movimientos: unknown[] = []
  let sincronizaciones = 0
  let sujeto = 'qa1'
  let aprobada = false
  await page.route('**/api/v1/**', async route => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path === '/api/v1/auth/me') return route.fulfill({ json: {
      idUsuario: sujeto, nombre: 'Admin QA', email: 'admin@e104.invalid', roles: ['ADMIN'],
      permisos: ['seg:directorio:solicitar', 'seg:directorio:aprobar', 'seg:directorio:sincronizar'],
      idOrganizacion: null, idAgencia: '001',
    } })
    if (path === '/api/v1/usuarios/32/acceso') return route.fulfill({ json: accesoDirectorio })
    if (path === '/api/v1/usuarios/32') return route.fulfill({ json: { ...usuarioSeguridad, roles: ['CAJERO', 'ASESOR'] } })
    if (path === '/api/v1/usuarios/directorio/movimientos') {
      movimientos.push(req.postDataJSON())
      return route.fulfill({ status: 202, json: { idSolicitud: 71, estado: 'Pendiente', requiereAprobacion: true } })
    }
    if (path === '/api/v1/aprobaciones/71/aprobar') {
      expect(sujeto).toBe('qa2')
      expect(req.method()).toBe('POST')
      aprobada = true
      return route.fulfill({ json: { idSolicitud: 71, estado: 'Ejecutada' } })
    }
    if (path === '/api/v1/aprobaciones') return route.fulfill({ json: bandejaPropia(
      movimientos.length && sujeto === 'qa1' ? [solicitudPropia(71, 'Directorio', '32')] : []) })
    if (path === '/api/v1/aprobaciones/71') return route.fulfill({ json: {
      idSolicitud: 71, codigoTransaccion: 'SEG-DIRECTORIO', tipoObjetivo: 'Directorio', idObjetivo: '32',
      estado: aprobada ? 'Ejecutada' : 'Pendiente', idAgencia: null, fechaSolicitud: '2026-11-24T12:00:00Z',
      solicitante: { sujeto: 'qa1', nombre: 'Admin QA', idInterno: 29 },
      resolutor: null, fechaResolucion: null, comentario: null, codigoError: null,
      puedeAprobar: !aprobada, puedeRechazar: !aprobada, puedeCancelar: false,
      antes: fotoDirectorio, despues: { ...fotoDirectorio, ...movimientos[0] as object }, eventos: [],
    } })
    if (path === '/api/v1/usuarios/directorio/sincronizar') {
      expect(req.postData()).toBeNull()
      sincronizaciones++
      return route.fulfill({ headers: { 'X-Request-Id': 'qa-sync-1070' }, json: {
        procesados: 4, modificados: 1, yaAplicados: 2, pendientesReintento: 1, errores: sincronizaciones === 1 ? 1 : 0,
      } })
    }
    return responderBase(route)
  })
  await abrirFicha(page)
  const tarjeta = page.getByRole('region', { name: 'Acceso', exact: true })
  await expect(tarjeta.getByRole('heading', { name: 'Seguridad y acceso' })).toHaveCount(0)
  await expect(tarjeta.getByText('Estado administrativo')).toHaveCount(1)
  await expect(tarjeta.getByText('Baja laboral')).toBeVisible()
  for (const [width, colorScheme] of [[1366, 'light'], [390, 'dark']] as const) {
    await page.setViewportSize({ width, height: 844 })
    await page.emulateMedia({ colorScheme })
    await page.reload()
    await expect(tarjeta.getByText('Baja laboral')).toBeVisible()
    await expect(page.locator('html')).toHaveCSS('color-scheme', colorScheme)
    expect(await tarjeta.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await page.setViewportSize({ width, height: 1400 })
    await tarjeta.screenshot({ path: testInfo.outputPath('acceso-' + colorScheme + '.png') })
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Cambiar vigencia' }).click()
  const dialogo = page.getByRole('dialog')
  // Los roles se gestionan solo en «Rol y agencia»
  await expect(dialogo.getByRole('checkbox')).toHaveCount(1)
  await expect(dialogo.getByLabel('Soporte temporal', { exact: false })).toBeChecked()
  await expect(dialogo.getByText(/termina exactamente/)).toBeVisible()
  await expect(dialogo.getByLabel('Inicio de vigencia')).toHaveValue('2026-01-10T08:00')
  await expect(dialogo.getByLabel('Fin de vigencia')).toHaveValue('2026-01-12T08:00')
  await expect(dialogo.getByRole('button', { name: 'Enviar a aprobación' })).toBeDisabled()
  await dialogo.getByLabel('Fin de vigencia').fill('')
  const enviar = page.getByRole('button', { name: 'Enviar a aprobación' })
  await expect(enviar).toBeDisabled()
  await page.getByLabel('Fin de vigencia').fill('2026-01-11T08:00')
  await enviar.click()
  for (const nombre of ['Cambiar vigencia', 'Solicitar baja']) await expect(page.getByRole('button', { name: nombre })).toBeDisabled()
  await expect(page.getByRole('listitem').filter({ has: page.getByText('Roles', { exact: true }) }).getByRole('button', { name: 'Cambiar' })).toBeDisabled()
  const fila = await verEnAprobaciones(page, 71)
  await expect(fila).toContainText('Directorio de usuarios: Roles, vigencia o baja del usuario #32')
  await fila.getByRole('link').click()
  expect(movimientos).toEqual([{ accion: 'Cambio', usuario: 32, roles: ['CAJERO', 'ASESOR'], soporte: true,
    desde: accesoDirectorio.vigenteDesde, hasta: '2026-01-11T08:00:00-05:00' }])
  await expect(page.getByRole('heading', { name: 'Solicitud #71' })).toBeVisible({ timeout: 25000 })
  await expect(page.getByRole('button', { name: /^(Aprobar|Rechazar)$/ })).toHaveCount(0)
  sujeto = 'qa2'
  await page.reload()
  await expect(page.getByRole('button', { name: 'Aprobar', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Rechazar', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Aprobar', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Aprobar', exact: true }).click()
  await expect(page.getByRole('main').locator('header').getByText('Ejecutada')).toBeVisible()
  await expect(page.getByText('Se aplicó el cambio.')).toHaveCount(0)
  await page.goto('/usuarios')
  await sinSeguimiento(page)
  const encabezado = page.getByRole('main').locator('header').filter({ has: page.getByRole('heading', { name: 'Usuarios del sistema' }) })
  const sincronizar = encabezado.getByRole('button', { name: 'Sincronizar directorio' })
  const nuevoUsuario = encabezado.getByRole('button', { name: 'Nuevo usuario' })
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    const [a, b] = [(await sincronizar.boundingBox())!, (await nuevoUsuario.boundingBox())!]
    expect(a.height).toBe(b.height)
    if (width === 1280) expect(a.y).toBe(b.y)
    await page.screenshot({ path: testInfo.outputPath(`usuarios-${width}.png`) })
  }
  await sincronizar.click()
  const confirmacion = page.getByRole('dialog', { name: 'Sincronizar directorio' })
  await confirmacion.getByRole('button', { name: 'Cancelar' }).click()
  await expect(confirmacion).toHaveCount(0)
  expect(sincronizaciones).toBe(0)
  await sincronizar.click()
  await confirmacion.getByRole('button', { name: 'Confirmar sincronización' }).click()
  await expect(confirmacion.getByText('Ya aplicados con éxito: 2')).toBeVisible()
  await expect(confirmacion.getByText(/Pendientes por concurrencia: 1/)).toBeVisible()
  await expect(confirmacion.getByRole('alert')).toContainText('Procesamiento parcial')
  await expect(confirmacion.getByText('qa-sync-1070')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('sincronizacion.png') })
  await confirmacion.getByRole('button', { name: 'Cerrar', exact: true }).first().click()
  await expect(confirmacion).toHaveCount(0)
  expect(sincronizaciones).toBe(1)
  await sincronizar.click()
  await confirmacion.getByRole('button', { name: 'Confirmar sincronización' }).click()
  await expect(confirmacion.getByText(/Se reintentará en la próxima sincronización/)).toBeVisible()
  await expect(confirmacion.getByRole('alert')).toHaveCount(0)
  await expect(confirmacion.getByText('qa-sync-1070')).toBeVisible()
  await confirmacion.getByRole('button', { name: 'Copiar' }).click()
  await expect(confirmacion.getByRole('button', { name: 'Copiado' })).toBeVisible()
  expect(sincronizaciones).toBe(2)
  expect(movimientos).toHaveLength(1)
})

test('SEG-I04 · «Cambiar» roles solicita la aprobación en el servidor y conserva la vigencia', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const movimientos: unknown[] = []
  const cambios: unknown[] = []
  let bandeja: unknown[] = []
  let usuario = { ...usuarioSeguridad, roles: ['CAJERO', 'ASESOR'] }
  const aceptada = (idSolicitud: number) => ({ status: 202, json: { idSolicitud, estado: 'Pendiente', requiereAprobacion: true } })
  let respuesta: { status: number; json: unknown } = aceptada(60)
  await page.route('**/api/v1/**', route => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path === '/api/v1/auth/me') return route.fulfill({ json: {
      idUsuario: 'qa1', nombre: 'Admin QA', email: 'admin@e104.invalid', roles: ['ADMIN'],
      permisos: ['seg:directorio:solicitar', 'usuariosEditar'], idOrganizacion: null, idAgencia: '001',
    } })
    if (path === '/api/v1/usuarios/32/acceso') return route.fulfill({ json: accesoDirectorio })
    if (path === '/api/v1/usuarios/32') return route.fulfill({ json: usuario })
    if (path === '/api/v1/usuarios/32/roles') {
      expect(req.method()).toBe('PUT')
      cambios.push(req.postDataJSON())
      if (respuesta.status === 202 && cambios.length === 1) bandeja = [solicitudPropia(60, 'Directorio', '32')]
      return route.fulfill(respuesta)
    }
    if (path === '/api/v1/usuarios/directorio/movimientos') movimientos.push(req.postDataJSON())
    if (path === '/api/v1/aprobaciones') return route.fulfill({ json: bandejaPropia(bandeja) })
    const detalle = path.match(/^\/api\/v1\/aprobaciones\/(6\d)$/)
    if (detalle) return route.fulfill({ json: {
      ...solicitudPropia(Number(detalle[1]), 'Directorio', '32'), antes: {}, despues: {}, eventos: [],
    } })
    return responderBase(route)
  })
  const region = page.getByRole('region', { name: 'Rol y agencia' })
  const cambiar = region.getByRole('listitem').first().getByRole('button', { name: 'Cambiar' })
  const vigencia = page.getByRole('button', { name: 'Cambiar vigencia' })
  const baja = page.getByRole('button', { name: 'Solicitar baja' })
  const dialogo = page.getByRole('dialog', { name: 'Cambiar roles' })
  const enviar = dialogo.getByRole('button', { name: 'Enviar a aprobación' })
  const enviadas = page.getByText(/Solicitud #\d+ enviada a aprobación/)

  // Retirar un rol: solo viajan los roles, y el 202 y la bandeja producen un único aviso
  await page.goto('/usuarios/32')
  await cambiar.click()
  await expect(dialogo.getByText(/La vigencia actual se conserva/)).toBeVisible()
  await expect(enviar).toBeDisabled()
  await dialogo.getByRole('checkbox', { name: /Asesor/ }).uncheck()
  await page.screenshot({ path: testInfo.outputPath('roles.png') })
  await enviar.click()
  await expect(dialogo).toHaveCount(0)
  await expect(region.getByText(/Ya hay una solicitud en curso para este usuario/)).toBeVisible()
  for (const boton of [cambiar, vigencia, baja]) await expect(boton).toBeDisabled()
  await expect(enviadas).toHaveCount(1)
  expect(cambios).toEqual([{ roles: ['CAJERO'] }])
  await expect(await verEnAprobaciones(page, 60)).toContainText('Roles, vigencia o baja del usuario #32')

  // Otorgar Administrador usa la misma ruta; su solicitud no impide la baja
  bandeja = []
  respuesta = aceptada(61)
  await page.goto('/usuarios/32')
  await cambiar.click()
  await dialogo.getByRole('checkbox', { name: /Administrador/ }).check()
  await enviar.click()
  await expect(page.getByText(/Solicitud #61 enviada a aprobación/)).toBeVisible()
  expect(cambios[1]).toEqual({ roles: ['CAJERO', 'ASESOR', 'ADMIN'] })
  for (const boton of [cambiar, vigencia]) await expect(boton).toBeDisabled()
  await expect(baja).toBeEnabled()

  // Un rechazo o una respuesta incierta conservan el borrador y no bloquean la ficha
  await page.goto('/usuarios/32')
  await cambiar.click()
  const auditor = dialogo.getByRole('checkbox', { name: /Auditor/ })
  await auditor.check()
  for (const [status, code, texto] of [
    [409, 'SOLICITUD_YA_PENDIENTE', /Ya hay una solicitud en curso para este usuario/],
    [409, 'USUARIO_NO_HABILITADO', /haber iniciado sesión al menos una vez/],
    [403, 'SIN_PERMISO', /No tienes permiso para ejecutar este cambio/],
    [502, 'ERROR', /Consulta Aprobaciones antes de repetir la solicitud/],
  ] as const) {
    respuesta = { status, json: { code, traceId: 'qa-roles' } }
    await enviar.click()
    await expect(dialogo.getByRole('alert')).toContainText(texto)
    await expect(auditor).toBeChecked()
    await expect(enviar).toBeEnabled()
  }
  // 200: ya tenía los roles pedidos; no se anuncia ninguna solicitud
  usuario = { ...usuario, roles: ['CAJERO', 'ASESOR', 'AUDITOR'] }
  respuesta = { status: 200, json: usuario }
  await enviar.click()
  await expect(page.getByText(/Ana QA ya tiene estos roles: .*Auditor/)).toBeVisible()
  await expect(enviadas).toHaveCount(0)
  await expect(cambiar).toBeEnabled()

  // Inactivo: se admite. Invitado: un solo rol y nunca Administrador
  usuario = { ...usuario, roles: ['CAJERO'], estado: 'Inactivo' }
  await page.goto('/usuarios/32')
  await expect(cambiar).toBeEnabled()
  await expect(vigencia).toBeEnabled()
  usuario = { ...usuario, estado: 'Activo', vinculado: false }
  respuesta = aceptada(62)
  await page.goto('/usuarios/32')
  await cambiar.click()
  await expect(dialogo.getByText(/Elige un solo rol/)).toBeVisible()
  await expect(dialogo.getByRole('checkbox')).toHaveCount(0)
  await expect(dialogo.getByRole('radio', { name: /Administrador/ })).toBeDisabled()
  await dialogo.getByRole('radio', { name: /Contador/ }).check()
  await expect(dialogo.getByRole('radio', { checked: true })).toHaveCount(1)
  await page.screenshot({ path: testInfo.outputPath('roles-invitado.png') })
  await enviar.click()
  await expect(page.getByText(/Solicitud #62 enviada a aprobación/)).toBeVisible()
  expect(cambios.at(-1)).toEqual({ roles: ['CONTADOR'] })
  expect(movimientos).toEqual([])
})

test('SEG-I04.4 · alta por invitación con aprobación, baja mínima y restricciones de la ficha', async ({ page }) => {
  test.setTimeout(90000)
  const movimientos: unknown[] = []
  const huellaAlta = createHash('sha256').update('alta@example.org').digest('base64url')
  let permiso = true
  let propia = false
  await page.route('**/api/v1/**', async route => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path === '/api/v1/auth/me') return route.fulfill({ json: {
      idUsuario: 'qa1', nombre: 'Admin QA', email: propia ? usuarioSeguridad.email : 'admin@e104.invalid',
      roles: ['ADMIN'], permisos: permiso ? ['seg:directorio:solicitar'] : [],
      idOrganizacion: null, idAgencia: '001',
    } })
    if (path === '/api/v1/usuarios/32/acceso') return route.fulfill({ json: accesoDirectorio })
    if (path === '/api/v1/usuarios/32') return route.fulfill({ json: { ...usuarioSeguridad, roles: ['CAJERO', 'ASESOR'] } })
    if (path === '/api/v1/usuarios/directorio/movimientos') {
      movimientos.push(req.postDataJSON())
      return route.fulfill({ status: 202, json: {
        idSolicitud: 80 + movimientos.length, estado: 'Pendiente', requiereAprobacion: true,
      } })
    }
    if (path === '/api/v1/aprobaciones') return route.fulfill({ json: bandejaPropia([
      solicitudPropia(82, 'Directorio', '32'), solicitudPropia(81, 'Directorio', huellaAlta)].slice(2 - movimientos.length)) })
    return responderBase(route)
  })
  // Ninguna alta de quien puede solicitarla al directorio debe saltarse la aprobación
  let altasDirectas = 0
  page.on('request', req => { if (req.method() === 'POST' && req.url().endsWith('/api/v1/usuarios')) altasDirectas++ })
  await page.goto('/usuarios')
  await expect(page.getByRole('button', { name: 'Sincronizar directorio' })).toHaveCount(0)
  const nuevo = page.getByRole('button', { name: 'Nuevo usuario' })
  await nuevo.click()
  await expect(page.getByText('La invitación requiere aprobación independiente y sincronización.')).toBeVisible()
  const persona = { nombres: 'Ana', apellidos: 'QA', email: 'alta@example.org', username: 'alta.qa', cedula: '1724016660' }
  async function proponer() {
    for (const [campo, valor] of Object.entries(persona)) await page.locator('#usuario-' + campo).fill(valor)
    await page.locator('#usuario-rol').selectOption('CAJERO')
    await page.locator('#usuario-agencia').selectOption('001')
    await page.getByRole('dialog').getByRole('button', { name: 'Solicitar alta' }).click()
  }
  await proponer()
  const alta = await verEnAprobaciones(page, 81)
  await expect(alta).toContainText('Directorio de usuarios: Alta de usuario')
  await expect(page.getByText(huellaAlta)).toHaveCount(0)
  // Con la sesión recargada, la bandeja sigue impidiendo repetir el alta
  await page.goto('/usuarios')
  await nuevo.click()
  await proponer()
  await expect(page.getByText(/Ya hay una solicitud de alta en curso para este correo/)).toBeVisible()
  await page.keyboard.press('Escape')
  expect(movimientos).toEqual([{ accion: 'Alta', alta: { ...persona, rol: 'CAJERO', idAgencia: '001', idAgencias: ['001'] } }])
  expect(altasDirectas).toBe(0)
  await abrirFicha(page)
  await page.getByRole('button', { name: 'Solicitar baja' }).click()
  const confirmarBaja = page.getByRole('button', { name: 'Enviar baja a aprobación' })
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('todas sus agencias')
  await expect(confirmarBaja).toBeDisabled()
  await page.getByLabel('Confirmo la solicitud de baja', { exact: false }).check()
  await confirmarBaja.click()
  await expect(page.getByRole('button', { name: 'Solicitar baja' })).toBeDisabled()
  const baja = await verEnAprobaciones(page, 82)
  await expect(baja).toContainText('Directorio de usuarios: Roles, vigencia o baja del usuario #32')
  await expect(page.getByRole('link', { name: '#81', exact: true })).toBeVisible()
  expect(movimientos[1]).toEqual({ accion: 'Baja', usuario: 32 })
  expect(movimientos).toHaveLength(2)
  for (const esPropia of [true, false]) {
    propia = esPropia
    permiso = esPropia
    await page.goto('/usuarios/32')
    await expect(page.getByRole('heading', { name: 'Ana QA' })).toBeVisible()
    await expect(page.getByText('Sin bloqueo', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: /Cambiar vigencia|Solicitar baja/ })).toHaveCount(0)
  }
})

test('Seguridad y acceso · verifica la identidad en el servidor antes del desbloqueo', async ({ page }, info) => {
  let verificada = false
  let bloqueado = true
  let global = true
  const enviados: unknown[] = []
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/v1/auth/me') return route.fulfill({ json: {
      idUsuario: 'admin.qa', nombre: 'Admin QA', email: 'admin@e104.invalid', roles: ['ADMIN'],
      permisos: ['seg:personal:desbloquear'], idOrganizacion: null, idAgencia: '001',
    } })
    if (path === '/api/v1/auth/agencias') return route.fulfill({ json: {
      idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agenciaSeguridad],
      agenciasPermitidas: [agenciaSeguridad], requiereSeleccionAgencia: false, alcanceGlobal: global,
    } })
    if (path === '/api/v1/usuarios/32') return route.fulfill({ json: usuarioSeguridad })
    if (path === '/api/v1/usuarios/32/acceso') return route.fulfill({ json: {
      idUsuario: 32, estado: 'Activo', vigenteDesde: '2026-10-10T13:00:00Z', vigenteHasta: null,
      baja: null, soporteTemporal: false, intentosFallidos: 5, bloqueoHasta: '2026-12-29T17:30:00Z',
      bloqueoTemporal: bloqueado, identidadVerificada: verificada, fueraDeVigencia: false, inactivoPorDesuso: false,
      politica: { intentos: 3, minutosBloqueo: 30, diasSinUso: 90, minutosInactividad: 15 },
    } })
    if (path === '/api/v1/usuarios/32/acceso/desbloquear') {
      enviados.push(route.request().postDataJSON())
      verificada = false
      if (enviados.length === 1) return route.fulfill({ status: 409, json: { detail: 'Conflicto' } })
      bloqueado = false
      return route.fulfill({ status: 204 })
    }
    return responderBase(route)
  })
  await page.goto('/usuarios/32')
  const panel = page.getByRole('region', { name: 'Acceso', exact: true })
  const boton = panel.getByRole('button', { name: 'Desbloquear acceso' })
  const actualizar = panel.getByRole('button', { name: 'Actualizar' })
  await expect(panel.getByText('Bloqueo temporal')).toBeVisible()
  await expect(boton).toHaveCount(0)
  verificada = true
  global = false
  await actualizar.click()
  await expect(panel.getByText('Identidad verificada')).toBeVisible()
  await expect(actualizar).toBeEnabled()
  await expect(boton).toHaveCount(0)
  global = true
  await actualizar.click()
  const referencia = panel.getByLabel('Referencia del caso')
  await referencia.fill('!abc')
  await expect(boton).toBeDisabled()
  await referencia.fill('CASO-123')
  await revisarAcceso(page, info, 'seguridad', panel)
  await boton.click()
  await expect(panel.getByText(/El estado cambió/)).toBeVisible()
  await expect(boton).toHaveCount(0)
  verificada = true
  await actualizar.click()
  await referencia.fill('CASO-456')
  await boton.click()
  await expect(panel.getByText('Sin bloqueo', { exact: true })).toBeVisible()
  await expect(boton).toHaveCount(0)
  expect(enviados).toEqual([{ referencia: 'CASO-123' }, { referencia: 'CASO-456' }])
})

test('SEG-I04 · autorización efectiva, cancelación y código de soporte de baja', async ({ page }) => {
  let administrar = false
  let envios = 0
  await page.route('**/api/v1/**', async route => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path === '/api/v1/auth/me') return route.fulfill({ json: {
      idUsuario: 'qa-admin', nombre: 'Admin QA', email: 'admin@e104.invalid', roles: ['ADMIN'],
      permisos: ['seg:directorio:solicitar'], idOrganizacion: null, idAgencia: '001',
      autorizacion: { activa: true, version: 'a'.repeat(64), rutas: ['/usuarios'],
        funciones: administrar ? ['usuarios.consultar', 'usuarios.administrar'] : ['usuarios.consultar'] },
    } })
    if (path === '/api/v1/usuarios/32') return route.fulfill({ json: usuarioSeguridad })
    if (path === '/api/v1/usuarios/32/acceso') return route.fulfill({ json: accesoDirectorio })
    if (path === '/api/v1/usuarios/directorio/movimientos') {
      envios++
      expect(req.headers()['x-request-id']).toBeTruthy()
      expect(req.postDataJSON()).toEqual({ accion: 'Baja', usuario: 32 })
      return route.fulfill({ status: 409, contentType: 'application/problem+json', json: { code: 'BAJA_INVALIDA', traceId: 'qa-directorio-1070' } })
    }
    return responderBase(route)
  })
  await page.goto('/usuarios/32')
  const gestionar = page.getByRole('button', { name: 'Solicitar baja' })
  await expect(page.getByRole('heading', { name: 'Ana QA' })).toBeVisible()
  await expect(gestionar).toHaveCount(0)
  administrar = true
  await abrirFicha(page)
  const dialogo = page.getByRole('dialog')
  for (const cancelar of [true, false]) {
    await gestionar.click()
    expect(await dialogo.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    const confirmar = dialogo.getByLabel('Confirmo la solicitud de baja', { exact: false })
    await expect(confirmar).not.toBeChecked()
    await confirmar.check()
    if (cancelar) {
      await dialogo.getByRole('button', { name: 'Cancelar', exact: true }).click()
      await expect(dialogo).toHaveCount(0)
      expect(envios).toBe(0)
    } else {
      await dialogo.getByRole('button', { name: 'Enviar baja a aprobación' }).click()
      await expect(dialogo.getByText('qa-directorio-1070')).toBeVisible()
      await expect(dialogo.getByRole('button', { name: /Copiar/ })).toBeVisible()
      await expect(confirmar).not.toBeChecked()
    }
  }
  expect(envios).toBe(1)
})

test('SEG-I04 · bloquea la reactivación ante baja registrada o ficha inaccesible y conserva la traza del 409', async ({ page }) => {
  let caso = 'baja'
  let cambios = 0
  await page.route('**/api/v1/**', async route => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path === '/api/v1/auth/me') return route.fulfill({ json: {
      idUsuario: 'qa-admin', nombre: 'Admin QA', email: 'admin@e104.invalid', roles: ['ADMIN', 'SUPERVISOR'],
      permisos: ['seg:personal:desbloquear', 'seg:directorio:solicitar'], idOrganizacion: null, idAgencia: '001',
    } })
    if (path === '/api/v1/usuarios/32/acceso') {
      if (caso === 'error') return route.fulfill({ status: 503, json: { code: 'FALLO_CONSULTA' } })
      return route.fulfill({ json: { ...accesoDirectorio, estado: 'Inactivo', bloqueoTemporal: true, identidadVerificada: true,
        baja: caso === 'baja' ? '2026-01-01T12:00:00Z' : null } })
    }
    if (path === '/api/v1/usuarios/32' && req.method() === 'PATCH') {
      cambios++
      expect(req.postDataJSON()).toEqual({ estado: 'Activo' })
      return route.fulfill({ status: 409, contentType: 'application/problem+json',
        json: { code: 'BAJA_PERSONAL_REGISTRADA', traceId: 'qa-baja-1070' } })
    }
    if (path === '/api/v1/usuarios/32') return route.fulfill({ json: { ...usuarioSeguridad, estado: 'Inactivo' } })
    return responderBase(route)
  })
  await page.goto('/usuarios/32')
  const activar = page.getByRole('button', { name: 'Activar', exact: true })
  const aviso = page.getByText(/La baja laboral está registrada/)
  await expect(aviso).toBeVisible()
  await expect(activar).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Desbloquear acceso' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Cambiar vigencia|Solicitar baja/ })).toHaveCount(0)
  caso = 'error'
  await page.reload()
  await expect(page.getByText(/No pudimos consultar el acceso/)).toBeVisible()
  await expect(activar).toBeDisabled()
  caso = 'administrativa'
  await page.reload()
  await activar.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Activar usuario' }).click()
  await expect(aviso).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: 'La baja laboral está registrada' }).getByRole('code')).toHaveText('qa-baja-1070')
  await expect(activar).toBeDisabled()
  expect(cambios).toBe(1)
})

test('SEG-I04 · roles combinados, permisos directos y decisiones independientes del detalle', async ({ page }) => {
  test.setTimeout(120000)
  let roles = ['ADMIN', 'CAJERO']
  let permisos = ['seg:directorio:aprobar', 'seg:directorio:solicitar', 'seg:directorio:sincronizar', 'seg:personal:desbloquear']
  let intentos = 0
  let lecturas = 0
  let acciones = { puedeAprobar: true, puedeRechazar: true, puedeCancelar: false }
  await page.route('**/api/v1/**', async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/v1/auth/me') return route.fulfill({ json: {
      idUsuario: 'user_admin', nombre: 'Admin QA', email: 'admin@e104.invalid', roles, permisos, idOrganizacion: null, idAgencia: '001',
    } })
    if (path === '/api/v1/usuarios/32') return route.fulfill({ json: usuarioSeguridad })
    if (path === '/api/v1/usuarios/32/acceso') return route.fulfill({ json: { ...accesoDirectorio, bloqueoTemporal: true, identidadVerificada: true } })
    if (path === '/api/v1/aprobaciones/71/aprobar') {
      intentos++
      return route.fulfill({ status: 409, contentType: 'application/problem+json',
        json: { code: 'COMPARACION_INCOMPLETA', traceId: 'qa-foto-1070' } })
    }
    if (path === '/api/v1/aprobaciones/71') lecturas++
    if (path === '/api/v1/aprobaciones/71') return route.fulfill({ json: {
      idSolicitud: 71, codigoTransaccion: 'SEG-DIRECTORIO', tipoObjetivo: 'Directorio', idObjetivo: '32',
      estado: 'Pendiente', idAgencia: null, fechaSolicitud: '2026-11-24T12:00:00Z',
      solicitante: { sujeto: 'user_otra', nombre: 'Otra persona', idInterno: 29 },
      resolutor: null, fechaResolucion: null, comentario: null, codigoError: null,
      ...acciones, antes: fotoDirectorio, despues: { ...fotoDirectorio, accion: 'Baja', estado: 'Inactivo',
        roles: [], finInmediato: true, revocarAgencias: true }, eventos: [],
    } })
    return responderBase(route)
  })
  const gestionar = page.getByRole('button', { name: 'Cambiar vigencia' })
  const desbloquear = page.getByRole('button', { name: 'Desbloquear acceso' })
  await page.goto('/usuarios/32')
  await expect(page.getByText('Identidad verificada', { exact: true })).toBeVisible()
  await expect(gestionar).toHaveCount(0)
  await expect(desbloquear).toHaveCount(0)
  await page.goto('/usuarios')
  await expect(page.getByRole('heading', { name: 'Usuarios del sistema', exact: true })).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Directorio corporativo' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Solicitar alta|Sincronizar directorio/ })).toHaveCount(0)
  roles = ['ADMIN', 'SUPERVISOR']
  await page.goto('/usuarios/32')
  await expect(gestionar).toBeVisible()
  await expect(desbloquear).toBeVisible()
  async function decisiones(aprobar: number, rechazar: number, cancelar: number) {
    await page.goto('/aprobaciones/71')
    await expect(page.getByRole('heading', { name: 'Solicitud #71' })).toBeVisible()
    for (const [nombre, cantidad] of [['Aprobar', aprobar], ['Rechazar', rechazar], ['Cancelar solicitud', cancelar]] as const) {
      await expect(page.getByRole('button', { name: nombre, exact: true })).toHaveCount(cantidad)
    }
  }
  roles = ['ADMIN', 'ASESOR']
  await decisiones(0, 0, 0)
  roles = ['ADMIN', 'SUPERVISOR']
  await decisiones(1, 1, 0)
  await expect(page.getByText('Al ejecutar la baja')).toBeVisible()
  await expect(page.getByText('Se revocan todas las agencias')).toBeVisible()
  const comparador = page.getByRole('region', { name: 'Cambio propuesto' })
  await expect(comparador.getByRole('columnheader')).toHaveText(['Campo', 'Antes', 'Después'])
  await expect(comparador.locator('mark').filter({ hasText: 'Inactivo' })).toBeVisible()
  await expect(comparador.getByText('Agencia principal')).toBeHidden()
  await comparador.getByText(/Campos sin cambios/).click()
  await expect(comparador.getByText('Agencia principal')).toBeVisible()
  await expect(comparador.locator('details mark')).toHaveCount(0)
  const previas = lecturas
  const aprobar = page.getByRole('button', { name: 'Aprobar', exact: true })
  await aprobar.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Aprobar', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const conflicto = page.getByRole('alert').filter({ hasText: 'La comparación está incompleta' })
  await expect(conflicto.getByRole('code')).toHaveText('qa-foto-1070')
  await conflicto.getByRole('button', { name: 'Copiar', exact: true }).click()
  await expect(conflicto.getByRole('button', { name: 'Copiado' })).toBeVisible()
  await expect(aprobar).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Rechazar' })).toBeVisible()
  expect(lecturas).toBeGreaterThan(previas)
  expect(intentos).toBe(1)
  acciones = { puedeAprobar: false, puedeRechazar: true, puedeCancelar: false }
  await decisiones(0, 1, 0)
  permisos = ['seg:directorio:sincronizar']
  await decisiones(0, 0, 0)
  acciones = { puedeAprobar: false, puedeRechazar: false, puedeCancelar: true }
  await decisiones(0, 0, 1)
  await page.goto('/usuarios')
  await expect(page.getByRole('button', { name: 'Sincronizar directorio' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Solicitar alta' })).toHaveCount(0)
})

test('SEG-I04 · las solicitudes en curso bloquean duplicados y su estado se consulta en Aprobaciones', async ({ page }) => {
  test.setTimeout(90_000)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.setViewportSize({ width: 375, height: 812 })
  let estado = 'Pendiente'
  let error = false
  let escrituras = 0
  await page.route('**/api/v1/**', async route => {
    const url = new URL(route.request().url())
    const path = url.pathname
    if (path === '/api/v1/auth/me') return route.fulfill({ json: {
      idUsuario: 'qa1', nombre: 'Admin QA', email: 'admin@e104.invalid', roles: ['ADMIN'],
      permisos: ['seg:directorio:solicitar'], idOrganizacion: 'org_qa', idAgencia: '001',
    } })
    if (path === '/api/v1/usuarios/32/acceso') return route.fulfill({ json: accesoDirectorio })
    if (path === '/api/v1/usuarios/32') return route.fulfill({ json: usuarioSeguridad })
    if (path === '/api/v1/aprobaciones') {
      expect(url.searchParams.get('bandeja')).toBe('mias')
      if (error) return route.fulfill({ status: 503, json: { code: 'ERROR', traceId: 'qa-traza-directorio' } })
      return route.fulfill({ json: bandejaPropia([solicitudPropia(91, 'Directorio', '32', estado), solicitudPropia(92, 'Directorio', '33')]) })
    }
    if (path === '/api/v1/aprobaciones/91') return route.fulfill({ json: {
      ...solicitudPropia(91, 'Directorio', '32', estado), antes: {}, despues: { accion: 'Cambio', roles: ['CAJERO'] }, eventos: [],
    } })
    if (path === '/api/v1/usuarios/directorio/movimientos') escrituras++
    return responderBase(route)
  })
  const gestionar = page.getByRole('button', { name: 'Cambiar vigencia' })
  const enCurso = page.getByText(/Solicitud #91 enviada a aprobación/)
  await page.goto('/usuarios')
  await expect(page.getByRole('button', { name: 'Nuevo usuario' })).toBeEnabled()
  await sinSeguimiento(page)
  for (const actual of ['Pendiente', 'Aprobada']) {
    estado = actual
    await abrirFicha(page)
    await expect(enCurso).toBeVisible()
    await expect(gestionar).toBeDisabled()
    await sinSeguimiento(page)
  }

  estado = 'Ejecutada'
  await abrirFicha(page)
  // La solicitud 92, en curso, es de otra persona y no bloquea esta ficha
  await expect(gestionar).toBeEnabled()
  await expect(enCurso).toHaveCount(0)
  await sinSeguimiento(page)
  await page.goto('/aprobaciones?bandeja=mias')
  const tabla = page.getByRole('table', { name: 'Mis solicitudes' })
  await expect(tabla.getByRole('row')).toHaveCount(3)
  await expect(tabla.getByText('Ejecutada', { exact: true })).toHaveCount(1)
  await tabla.getByRole('link', { name: '#91', exact: true }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'La comparación está incompleta' })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Aprobar', exact: true })).toHaveCount(0)
  const cambios = page.getByRole('table', { name: 'Comparación del estado anterior y el cambio propuesto' })
  await expect(cambios.getByRole('rowheader')).toHaveCount(6)
  await expect(cambios.getByText('CAJERO')).toBeVisible()
  await expect(cambios.locator('mark')).toHaveCount(0)
  await expect(cambios).not.toContainText('Información histórica no disponible')
  expect(await cambios.evaluate(el => el.scrollWidth <= el.parentElement!.clientWidth + 1)).toBe(true)

  error = true
  await abrirFicha(page)
  await expect(page.getByText('qa-traza-directorio')).toBeVisible()
  await expect(gestionar).toBeDisabled()
  error = false
  await page.getByRole('alert').filter({ hasText: 'No se pudo comprobar si hay solicitudes en curso.' }).getByRole('button', { name: 'Reintentar' }).click()
  await expect(gestionar).toBeEnabled()
  expect(escrituras).toBe(0)
})

test('SEG-I04 · un 401 SESION_REVOCADA cierra la sesión con actividad y al recuperar el foco', async ({ page }) => {
  test.setTimeout(90000)
  const aviso = page.getByText(/Un administrador cerró tu sesión/)
  let bloqueada = false
  await page.route('**/api/v1/**', route => bloqueada
    ? route.fulfill({ status: 401, json: { code: 'SESION_REVOCADA' } }) : responderBase(route))
  await page.goto('/usuarios')
  await expect(page.getByRole('heading', { name: 'Usuarios del sistema', exact: true })).toBeVisible()
  bloqueada = true
  await expect(page).toHaveURL(/\/login/, { timeout: 35000 })
  await expect(aviso).toBeVisible()
  bloqueada = false
  await page.goto('/usuarios')
  await expect(page.getByRole('heading', { name: 'Usuarios del sistema', exact: true })).toBeVisible()
  await page.waitForTimeout(1100)
  bloqueada = true
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page).toHaveURL(/\/login/, { timeout: 3000 })
  await expect(aviso).toBeVisible()
})

test('SEG-I04 · sin la bandeja de solicitudes no hay alta, y perder el permiso cierra el diálogo', async ({ page }) => {
  let falla = true
  let permisos = ['seg:directorio:solicitar']
  let altas = 0
  await page.route('**/api/v1/**', route => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path === '/api/v1/auth/me') return route.fulfill({ json: {
      idUsuario: 'qa1', nombre: 'Admin QA', email: 'admin@e104.invalid', roles: ['ADMIN'], permisos, idOrganizacion: null, idAgencia: '001',
    } })
    if (path === '/api/v1/aprobaciones' && falla) return route.fulfill({ status: 503, json: { code: 'ERROR', traceId: 'qa-bandeja-alta' } })
    if (req.method() === 'POST' && /\/usuarios(\/directorio\/movimientos)?$/.test(path)) altas++
    return responderBase(route)
  })
  await page.goto('/usuarios')
  const nuevo = page.getByRole('button', { name: 'Nuevo usuario' })
  await expect(page.getByText('qa-bandeja-alta')).toBeVisible()
  await expect(nuevo).toBeDisabled()
  falla = false
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await nuevo.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.waitForTimeout(1100)
  permisos = []
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(altas).toBe(0)
})

test('E1-04 · un bloqueo sin respuesta clara no se repite y el formulario se cierra al confirmarse', async ({ page }) => {
  let usuario: Record<string, unknown> = { ...usuarioSeguridad }
  const envios: unknown[] = []
  await page.route('**/api/v1/**', route => {
    const req = route.request()
    if (new URL(req.url()).pathname !== '/api/v1/usuarios/32') return responderBase(route)
    if (req.method() === 'GET') return route.fulfill({ json: usuario })
    envios.push(req.postDataJSON())
    return route.fulfill({ status: 504, json: { code: 'ERROR' } })
  })
  await page.goto('/usuarios/32')
  await page.getByRole('button', { name: 'Bloquear', exact: true }).click()
  const dialogo = page.getByRole('dialog', { name: 'Bloquear usuario' })
  const bloquear = dialogo.getByRole('button', { name: 'Bloquear usuario' })
  await bloquear.click()
  await expect(dialogo.getByText('Escribe el motivo del bloqueo.')).toBeVisible()
  await dialogo.getByLabel('Motivo').fill('Accesos fuera de horario')
  await bloquear.click()
  const consultar = dialogo.getByRole('button', { name: 'Consultar estado del cambio' })
  await consultar.click()
  // Aún sin confirmar: se conserva lo escrito y no se puede repetir
  await expect(dialogo.getByText(/no confirma el cambio/)).toBeVisible()
  await expect(bloquear).toBeDisabled()
  await expect(dialogo.getByLabel('Motivo')).toHaveValue('Accesos fuera de horario')
  usuario = { ...usuario, estado: 'Bloqueado', bloqueo: { motivo: 'Accesos fuera de horario', fechaBloqueo: '2026-11-24T12:00:00', observaciones: null } }
  await consultar.click()
  await expect(dialogo).toHaveCount(0)
  await expect(page.getByText('Accesos fuera de horario')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Desbloquear', exact: true })).toBeVisible()
  expect(envios).toEqual([{ estado: 'Bloqueado', motivo: 'Accesos fuera de horario' }])
})
