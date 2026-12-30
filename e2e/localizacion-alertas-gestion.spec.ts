import { expect, test, type Locator, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC', actionTimeout: 10_000, serviceWorkers: 'block' })

const RUTA = '/notificaciones/alertas-negocio'
const base = { version: 1, idUsuarioResponsable: 3, idCargoResponsable: null, nombreResponsable: 'Operador QA', estado: 'Pendiente', vigente: true }
const persona = { tipo: 'usuario', id: 5, nombre: 'Ana Prueba' }
const cargo = { tipo: 'cargo', id: 7, nombre: 'Jefatura Prueba' }
const reglaBase = { idUsuarioResponsable: 3, idCargoResponsable: null, nombreResponsable: 'Operador QA', activa: true, conFuente: true, frecuenciaMinutos: 60, ultimaEvaluacionUtc: '2026-12-29T14:00:00Z' }

/** Servidor simulado con estado: cada alerta cambia de versión como en el contrato de NOT-I04. */
async function instalar(page: Page, baseURL: string | undefined, rol: string) {
  const alertas = [
    { ...base, idAlerta: 12, codigoRegla: 'SALDO_BOVEDA_BAJO', nombreRegla: 'Bóveda bajo su límite mínimo', referencia: 'BOVEDA:4', descripcion: 'Bóveda BV-01, agencia 001', valorObservado: 850.5, umbralAplicado: 1000, unidad: 'USD', creadaUtc: '2026-12-29T15:00:00Z' },
    { ...base, idAlerta: 11, codigoRegla: 'EXCEPCION_VENCIDA', nombreRegla: 'Diferencia de cajero vencida sin resolver', referencia: 'NOVEDAD:9', descripcion: 'Diferencia de cajero n.º 9', valorObservado: 4, umbralAplicado: 2, unidad: 'DIAS', creadaUtc: '2026-12-27T15:00:00Z', vigente: false, nombreResponsable: null },
  ].map((alerta) => ({ ...alerta, historial: [] })) as (Record<string, unknown> & { idAlerta: number; version: number; estado: string; idUsuarioResponsable: number | null; historial: unknown[] })[]
  const reglas = [
    { ...reglaBase, codigo: 'SALDO_NEGATIVO', nombre: 'Cuenta con saldo negativo', unidad: 'USD', umbral: 0, umbralMinimo: -1000000, umbralMaximo: 0 },
    { ...reglaBase, codigo: 'SALDO_BOVEDA_BAJO', nombre: 'Bóveda bajo su límite mínimo', unidad: 'PORCENTAJE', umbral: 100, umbralMinimo: 1, umbralMaximo: 200 },
    { ...reglaBase, codigo: 'POLIZA_POR_CADUCAR', nombre: 'Póliza por caducar', unidad: 'DIAS', umbral: 30, umbralMinimo: 0, umbralMaximo: 365, conFuente: false, activa: false, idUsuarioResponsable: null, nombreResponsable: null, ultimaEvaluacionUtc: null },
  ]
  const registro = { alertas, consultas: [] as string[], escrituras: [] as { ruta: string; cuerpo: Record<string, unknown> }[], sinContador: false, retraso: 0 }
  const veTodas = rol !== 'CAJERO'
  const abierta = (a: { estado: string }) => a.estado !== 'Atendida'
  const mia = (a: { idUsuarioResponsable: number | null }) => a.idUsuarioResponsable === 3
  const detalle = (a: (typeof alertas)[number]) => ({
    ...a,
    acciones: !abierta(a) ? [] : [...(mia(a) ? (a.estado === 'Pendiente' ? ['tomar', 'atender'] : ['atender']) : []), ...(veTodas ? ['reasignar'] : [])],
  })
  const agencia = { idAgencia: '002', codigo: 'QA', nombre: 'Agencia QA', estado: 'A', principal: true }
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  await page.route('**/*', async (route) => {
    const r = route.request(), u = new URL(r.url()), path = u.pathname.replace('/api/v1', '')
    if (u.origin !== baseURL) return route.abort()
    if (path === '/auth/refresh' && r.method() === 'POST') return route.fulfill({ status: 204 })
    if (!u.pathname.startsWith('/api/')) return r.method() === 'GET' ? route.continue() : route.abort()
    const accion = /^\/notificaciones\/alertas-negocio\/(\d+)\/(tomar|atender|reasignar)$/.exec(path)
    if (accion && r.method() === 'POST') {
      const cuerpo = r.postDataJSON() as Record<string, unknown>
      registro.escrituras.push({ ruta: path, cuerpo })
      await new Promise((listo) => setTimeout(listo, registro.retraso))
      const alerta = alertas.find((a) => a.idAlerta === Number(accion[1]))!
      if (cuerpo.version !== alerta.version)
        return route.fulfill({ status: 409, json: { title: 'Conflicto', status: 409, codigo: 'ALERTA_DESACTUALIZADA', detail: 'La alerta cambió.', traceId: 'traza-850-conflicto' } })
      const anterior = alerta.nombreResponsable
      if (accion[2] === 'tomar') alerta.estado = 'EnAtencion'
      else if (accion[2] === 'atender') alerta.estado = 'Atendida'
      else {
        const nuevo = [persona, cargo].find((x) => x.id === (cuerpo.idUsuarioResponsable ?? cuerpo.idCargoResponsable))!
        Object.assign(alerta, { estado: 'Pendiente', idUsuarioResponsable: cuerpo.idUsuarioResponsable ?? null, idCargoResponsable: cuerpo.idCargoResponsable ?? null, nombreResponsable: nuevo.nombre })
      }
      alerta.version += 1
      alerta.historial.push({
        accion: { tomar: 'Tomada', atender: 'Atendida', reasignar: 'Reasignada' }[accion[2]], nombreUsuario: 'Operador QA', fechaUtc: '2026-12-29T16:00:00Z', comentario: cuerpo.comentario ?? null,
        responsableAnterior: accion[2] === 'reasignar' ? anterior : null, responsableNuevo: accion[2] === 'reasignar' ? alerta.nombreResponsable : null,
      })
      return route.fulfill({ json: detalle(alerta) })
    }
    if (path.startsWith('/notificaciones/reglas-negocio/') && r.method() === 'PUT') {
      registro.escrituras.push({ ruta: path, cuerpo: r.postDataJSON() as Record<string, unknown> })
      return route.fulfill({ status: 202, json: { idSolicitud: 77, estado: 'Pendiente', requiereAprobacion: true } })
    }
    if (r.method() !== 'GET') return route.abort()
    if (path === RUTA) {
      registro.consultas.push(u.search)
      const q = u.searchParams
      const items = alertas.filter((a) =>
        (!q.get('abiertas') || abierta(a)) && (!q.get('estado') || a.estado === q.get('estado')) && (!q.get('regla') || a.codigoRegla === q.get('regla')) &&
        (veTodas && !q.get('mias') ? true : mia(a)) && (!q.get('idCargoResponsable') || a.idCargoResponsable === Number(q.get('idCargoResponsable'))))
      return route.fulfill({ json: { items, page: 1, pageSize: 25, total: items.length } })
    }
    if (path === `${RUTA}/pendientes`)
      return registro.sinContador ? route.fulfill({ status: 503, json: { codigo: 'SIN_SERVICIO', detail: 'No disponible' } }) : route.fulfill({ json: { total: alertas.filter((a) => abierta(a) && mia(a)).length } })
    if (path === `${RUTA}/responsables`) return route.fulfill({ json: [persona, cargo].filter((x) => x.nombre.toLowerCase().includes(u.searchParams.get('q')!.toLowerCase())) })
    const pedida = /^\/notificaciones\/alertas-negocio\/(\d+)$/.exec(path)
    if (pedida) return route.fulfill({ json: detalle(alertas.find((a) => a.idAlerta === Number(pedida[1]))!) })
    const fixtures: Record<string, unknown> = {
      '/institucion': { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' },
      '/auth/me': { idUsuario: 'qa', nombre: 'Operador QA', email: 'qa@example.invalid', roles: [rol], permisos: [], idOrganizacion: null, idAgencia: '002' },
      '/auth/agencias': { idAgencia: '002', idAgenciaPrincipal: '002', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false, agenciaEsMatriz: false },
      '/notificaciones/reglas-negocio': reglas,
    }
    return Object.hasOwn(fixtures, path) ? route.fulfill({ json: fixtures[path] }) : route.fulfill({ status: 404, json: {} })
  })
  return registro
}

const capturar = async (page: Page, nombre: string) => {
  if (!process.env.CAPTURAS) return
  // Sin esperar, el diálogo sale a medio aparecer
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity))
  await page.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png` })
}
const menu = (page: Page, pendientes: number) => page.getByRole('link', { name: `Alertas de gestión ${pendientes} alertas pendientes`, exact: true })

/** Con teclas, como una persona: sustituye lo que hubiera en el campo. */
async function escribir(campo: Locator, texto: string) {
  await campo.press('ControlOrMeta+a')
  await campo.pressSequentially(texto)
}

test.beforeEach(() => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
})

test('Alertas de gestión · un cajero fuera de la matriz ve la suya, la toma, la atiende y el contador baja', async ({ page, baseURL }) => {
  const registro = await instalar(page, baseURL, 'CAJERO')
  await page.goto('/alertas-gestion', { timeout: 100_000 })
  await expect(page.getByRole('cell', { name: 'Bóveda BV-01, agencia 001' })).toBeVisible()
  await expect(menu(page, 2)).toBeVisible()
  await expect(page.getByRole('row', { name: /Diferencia de cajero n\.º 9/ })).toContainText('Ya se corrigió')
  await expect(page.getByRole('row', { name: /Diferencia de cajero n\.º 9/ })).toContainText('Sin nombre disponible')
  await expect(page.getByRole('tab')).toHaveCount(0)
  await expect(page.getByLabel('A cargo de')).toHaveCount(0)
  await capturar(page, 'bandeja-cajero')

  await page.getByRole('button', { name: 'Ver el detalle de la alerta #12' }).click()
  const dialogo = page.getByRole('dialog')
  await expect(dialogo.getByRole('button', { name: 'Reasignar' })).toHaveCount(0)
  await dialogo.getByRole('button', { name: 'Tomar' }).click()
  await expect(dialogo.getByText('La alerta quedó en atención a tu cargo.')).toBeVisible()
  await expect(dialogo.getByRole('button', { name: 'Tomar' })).toHaveCount(0)

  await dialogo.getByRole('button', { name: 'Atender' }).click()
  const comentario = dialogo.getByLabel('Comentario')
  await expect(comentario).toBeFocused()
  await dialogo.getByRole('button', { name: 'Marcar como atendida' }).click()
  await expect(dialogo.getByText('Escribe un comentario.')).toBeVisible()
  await escribir(comentario, '<b>Efectivo repuesto</b>')
  await expect(dialogo.getByText('24/500')).toBeVisible()
  registro.retraso = 400
  await dialogo.getByRole('button', { name: 'Marcar como atendida' }).dblclick()
  // Mientras se envía, Escape no cierra: se perdería el resultado
  await page.keyboard.press('Escape')
  await expect(dialogo.getByText('La alerta quedó atendida.')).toBeVisible()
  await expect(dialogo.getByText('<b>Efectivo repuesto</b>')).toBeVisible()
  expect(registro.escrituras).toEqual([
    { ruta: `${RUTA}/12/tomar`, cuerpo: { version: 1 } },
    { ruta: `${RUTA}/12/atender`, cuerpo: { version: 2, comentario: '<b>Efectivo repuesto</b>' } },
  ])
  await capturar(page, 'detalle-atendida')
  await page.keyboard.press('Escape')
  await expect(menu(page, 1)).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Bóveda BV-01, agencia 001' })).toHaveCount(0)
  // La fila ya no está: el foco queda en la bandeja, no al principio de la página
  await expect(page.getByRole('region', { name: 'Bandeja de alertas' })).toBeFocused()

  // Tras el recorrido, el navegador solo guarda las preferencias de la pantalla
  const guardado = await page.evaluate(async () => ({
    local: Object.keys(localStorage), sesion: Object.keys(sessionStorage), cookies: document.cookie,
    bases: (await indexedDB.databases()).length, caches: (await caches.keys()).length,
  }))
  expect(guardado).toEqual({ local: expect.any(Array), sesion: [], cookies: '', bases: 0, caches: 0 })
  expect(guardado.local.filter((clave) => !['enquocoop-language', 'enquocoop-sidebar-collapsed', 'enquocoop-theme'].includes(clave))).toEqual([])
})

test('Alertas de gestión · si la alerta cambió, se recarga y el comentario escrito sigue ahí', async ({ page, baseURL }) => {
  const registro = await instalar(page, baseURL, 'CAJERO')
  await page.goto('/alertas-gestion', { timeout: 100_000 })
  await page.getByRole('button', { name: 'Ver el detalle de la alerta #12' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('button', { name: 'Atender' }).click()
  await escribir(dialogo.getByLabel('Comentario'), 'Ya se pidió la reposición')
  Object.assign(registro.alertas[0], { version: 5, valorObservado: 700 })
  await dialogo.getByRole('button', { name: 'Marcar como atendida' }).click()
  await expect(dialogo.getByText(/La alerta cambió mientras la tenías abierta/)).toBeVisible()
  await expect(dialogo.getByText('traza-850-conflicto')).toBeVisible()
  await expect(dialogo.getByText(/700,00/)).toBeVisible()
  await expect(dialogo.getByLabel('Comentario')).toHaveValue('Ya se pidió la reposición')
  await capturar(page, 'detalle-conflicto')
  await dialogo.getByRole('button', { name: 'Marcar como atendida' }).click()
  await expect(dialogo.getByText('La alerta quedó atendida.')).toBeVisible()
  expect(registro.escrituras.map((e) => e.cuerpo.version)).toEqual([1, 5])
})

test('Alertas de gestión · si otro ya la atendió no invita a repetir; si dejó de ser suya lo dice una vez', async ({ page, baseURL }) => {
  const registro = await instalar(page, baseURL, 'CAJERO')
  await page.goto('/alertas-gestion', { timeout: 100_000 })
  await page.getByRole('button', { name: 'Ver el detalle de la alerta #12' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('button', { name: 'Atender' }).click()
  await escribir(dialogo.getByLabel('Comentario'), 'Repuesto')
  Object.assign(registro.alertas[0], { version: 5, estado: 'Atendida' })
  await dialogo.getByRole('button', { name: 'Marcar como atendida' }).click()
  await expect(dialogo.getByText(/Ya no puedes hacer este cambio/)).toBeVisible()
  await expect(dialogo.getByText(/vuelve a intentarlo/)).toHaveCount(0)
  await expect(dialogo.getByLabel('Comentario')).toHaveValue('Repuesto')
  await expect(dialogo.getByRole('button', { name: 'Marcar como atendida' })).toBeDisabled()
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Ver el detalle de la alerta #11' }).click()
  await dialogo.getByRole('button', { name: 'Atender' }).click()
  await escribir(dialogo.getByLabel('Comentario'), 'Revisado')
  await page.route('**/api/v1/notificaciones/alertas-negocio/11{,/**}', (route) =>
    route.fulfill({ status: 404, json: { title: 'No encontrada', status: 404, codigo: 'ALERTA_NO_ENCONTRADA', detail: 'No existe.', traceId: 'traza-850-ajena' } }))
  await dialogo.getByRole('button', { name: 'Marcar como atendida' }).click()
  await expect(dialogo.getByText('La alerta no existe o ya no está a tu cargo.')).toHaveCount(1)
})

test('Alertas de gestión · un supervisor filtra, reasigna a un cargo con el teclado y no edita reglas', async ({ page, baseURL }) => {
  const registro = await instalar(page, baseURL, 'SUPERVISOR')
  await page.goto('/alertas-gestion?page=1', { timeout: 100_000 })
  await expect(page.getByRole('cell', { name: 'Bóveda BV-01, agencia 001' })).toBeVisible()
  await capturar(page, 'bandeja-supervisor')
  await page.getByLabel('Tipo de alerta').selectOption('SALDO_BOVEDA_BAJO')
  await page.getByLabel('Antigüedad').selectOption('7')
  await page.getByLabel('A cargo de').selectOption('mias')
  await expect(page).toHaveURL('/alertas-gestion?regla=SALDO_BOVEDA_BAJO&antiguedad=7&mias=1')
  await expect.poll(() => Object.fromEntries(new URLSearchParams(registro.consultas.at(-1)))).toEqual({ regla: 'SALDO_BOVEDA_BAJO', abiertas: 'true', antiguedadDias: '7', mias: 'true', page: '1', pageSize: '25' })
  await page.getByRole('button', { name: 'Limpiar filtros' }).click()
  await expect(page).toHaveURL('/alertas-gestion')

  const abridor = page.getByRole('button', { name: 'Ver el detalle de la alerta #12' })
  await abridor.click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('button', { name: 'Reasignar' }).click()
  const buscador = dialogo.getByRole('combobox', { name: 'Nuevo responsable' })
  await expect(buscador).toBeFocused()
  await escribir(buscador, 'prueba')
  await expect(dialogo.getByRole('option')).toHaveText(['Ana Prueba · Persona', 'Jefatura Prueba · Cargo'])
  await capturar(page, 'detalle-reasignar')
  await page.keyboard.press('Escape')
  await expect(dialogo).toBeVisible()
  await expect(dialogo.getByRole('option')).toHaveCount(0)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(dialogo.getByText('Jefatura Prueba · Cargo')).toBeVisible()
  // El foco sigue al elemento que reemplaza al que tenía
  const quitar = dialogo.getByRole('button', { name: 'Quitar a Jefatura Prueba' })
  await expect(quitar).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(buscador).toBeFocused()
  await escribir(buscador, 'jef')
  await expect(dialogo.getByRole('option')).toHaveText(['Jefatura Prueba · Cargo'])
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(quitar).toBeFocused()
  await dialogo.getByRole('button', { name: 'Confirmar reasignación' }).click()
  await expect(dialogo.getByText('Reasignada de Operador QA a Jefatura Prueba')).toBeVisible()
  expect(registro.escrituras).toEqual([{ ruta: `${RUTA}/12/reasignar`, cuerpo: { version: 1, idCargoResponsable: 7 } }])
  await expect(dialogo.getByRole('button', { name: 'Atender' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(abridor).toBeFocused()
  await expect(menu(page, 1)).toBeVisible()

  await page.getByRole('tab', { name: 'Reglas' }).click()
  await expect(page.getByText('Solo administración puede pedir cambios en las reglas.')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Editar la regla/ })).toHaveCount(0)
})

test('Alertas de gestión · un administrador pide un cambio de regla que sigue pendiente, en español e inglés', async ({ page, baseURL }) => {
  const registro = await instalar(page, baseURL, 'ADMIN')
  registro.sinContador = true
  await page.goto('/alertas-gestion?vista=reglas', { timeout: 100_000 })
  await expect(page.getByRole('row', { name: /Bóveda bajo su límite mínimo/ })).toContainText('100')
  // El contador no se pudo consultar: no hay un cero falso
  await expect(page.getByRole('link', { name: 'Alertas de gestión', exact: true })).toBeVisible()
  await capturar(page, 'reglas')

  await page.getByRole('button', { name: 'Editar la regla Póliza por caducar' }).click()
  const dialogo = page.getByRole('dialog')
  await expect(dialogo.getByRole('checkbox', { name: 'Regla activa' })).toBeDisabled()
  await expect(dialogo.getByText(/Todavía no hay pólizas registradas/)).toBeVisible()
  await capturar(page, 'regla-sin-fuente')
  await dialogo.getByRole('button', { name: 'Cancelar' }).click()

  await page.getByRole('button', { name: 'Editar la regla Bóveda bajo su límite mínimo' }).click()
  await expect(dialogo.getByText(/100 % = el límite mínimo de la bóveda/)).toBeVisible()
  await escribir(dialogo.getByLabel('Umbral en porcentaje'), '250')
  await dialogo.getByRole('button', { name: 'Quitar a Operador QA' }).click()
  await dialogo.getByRole('button', { name: 'Solicitar cambio' }).click()
  await expect(dialogo.getByText('El umbral está fuera del rango permitido.')).toBeVisible()
  await expect(dialogo.getByText('Una regla activa necesita un responsable.')).toBeVisible()
  await capturar(page, 'regla-errores')
  await escribir(dialogo.getByLabel('Umbral en porcentaje'), '120,5')
  await escribir(dialogo.getByLabel('Responsable de atenderla'), 'ana')
  await dialogo.getByRole('option', { name: 'Ana Prueba · Persona' }).click()
  await dialogo.getByRole('button', { name: 'Solicitar cambio' }).click()
  await expect(page.getByText('Solicitud #77 pendiente de aprobación. El cambio aún no se aplica.')).toBeVisible()
  expect(registro.escrituras).toEqual([{ ruta: '/notificaciones/reglas-negocio/SALDO_BOVEDA_BAJO', cuerpo: { umbral: 120.5, frecuenciaMinutos: 60, activa: true, idUsuarioResponsable: 5 } }])
  await expect(page.getByRole('row', { name: /Bóveda bajo su límite mínimo/ })).toContainText('Operador QA')
  await expect(page.getByRole('table')).not.toContainText('120')
  await capturar(page, 'regla-solicitada')

  await switchLanguage(page, 'en')
  await expect(page.getByRole('heading', { name: 'Management alerts', exact: true })).toBeVisible()
  await expect(page.getByRole('row', { name: /Vault below its minimum limit/ })).toContainText('100%')
  await page.getByRole('tab', { name: 'Alerts' }).click()
  await expect(page.getByRole('row', { name: /Overdue unresolved teller difference/ })).toContainText('4 days')
  await capturar(page, 'bandeja-ingles')
  await switchLanguage(page, 'es')
})

test('Alertas de gestión · en pantalla estrecha la página no se desborda', async ({ page, baseURL }) => {
  await instalar(page, baseURL, 'ADMIN')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/alertas-gestion', { timeout: 100_000 })
  await expect(page.getByRole('button', { name: 'Ver el detalle de la alerta #12' })).toBeVisible()
  const desborde = () => page.evaluate(() => {
    const main = document.querySelector('main')!
    return Math.max(main.scrollWidth - main.clientWidth, document.documentElement.scrollWidth - window.innerWidth)
  })
  expect(await desborde()).toBeLessThanOrEqual(0)
  await capturar(page, 'estrecho-bandeja')
  await page.getByRole('button', { name: 'Ver el detalle de la alerta #12' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Atender' }).click()
  await expect(page.getByRole('dialog').getByLabel('Comentario')).toBeFocused()
  await capturar(page, 'estrecho-detalle')
  await page.keyboard.press('Escape')
  await page.getByRole('tab', { name: 'Reglas' }).click()
  await expect(page.getByRole('row', { name: /Póliza por caducar/ })).toBeVisible()
  expect(await desborde()).toBeLessThanOrEqual(0)
  await capturar(page, 'estrecho-reglas')
  await page.getByRole('button', { name: 'Editar la regla Bóveda bajo su límite mínimo' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await capturar(page, 'estrecho-regla')
})
