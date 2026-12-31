import { expect, test, type Page, type Request } from '@playwright/test'

/** NOT-I02 · Recorrido con servicios simulados: E104_SIMULADO=1 npx playwright test plantillas-avisos */
test.use({ locale: 'es-EC', actionTimeout: 10_000, serviceWorkers: 'block' })

const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', estado: 'A', principal: true }
const variable = (nombre: string, descripcion: string, ejemplo: string) => ({ nombre, descripcion, ejemplo })
const catalogo = {
  eventos: [
    { codigo: 'MOVIMIENTO_DEBITO', nombre: 'Débito o retiro', categoria: 'OPERACION', obligatorio: true, variables: [variable('monto', 'Valor en dólares', '20,00 dólares')] },
    { codigo: 'CUOTA_POR_VENCER', nombre: 'Recordatorio de cuota', categoria: 'INFORMATIVO', obligatorio: false, variables: [variable('nombre', 'Nombre del cliente', 'María Pérez'), variable('monto', 'Valor en dólares', '20,00 dólares')] },
  ],
  canales: ['APP', 'SMS', 'CORREO', 'WHATSAPP'], tiposCliente: ['TODOS', 'NATURAL', 'JURIDICO'], maxSms: 450, maxAdjuntos: 3,
}
const suscripcion = (tipo: string, activa: boolean, ultimaAccion: string | null, acciones: string[]) => ({ tipo, activa, ultimaAccion, acciones })

async function instalar(page: Page, baseURL: string | undefined, rol: string) {
  const escrituras: { ruta: string; cuerpo: unknown }[] = []
  const versiones: Record<string, unknown>[] = []
  const resumen = () => ({ idPlantilla: 5, evento: 'CUOTA_POR_VENCER', canal: 'SMS', tipoCliente: 'TODOS', versionVigente: null, versionAbierta: 1, estadoAbierta: versiones[0]?.estado ?? null })
  const preferencias = {
    idCliente: 11, cliente: 'Ana Prueba', canales: ['APP', 'SMS', 'CORREO', 'WHATSAPP'], horaDesde: null as string | null, horaHasta: null as string | null, montoMinimo: null as number | null,
    suscripciones: [suscripcion('INFORMATIVO', true, null, ['BAJA', 'OPOSICION']), suscripcion('COMERCIAL', false, null, ['ALTA', 'OPOSICION'])],
    historial: [] as unknown[],
    obligatorios: [{ evento: 'MOVIMIENTO_DEBITO', nombre: 'Débito o retiro' }, { evento: 'PIN_CAMBIADO', nombre: 'Cambio de clave de la tarjeta' }],
  }
  const escribir = (r: Request, path: string) => {
    const cuerpo = r.postDataJSON() as Record<string, unknown> | null
    escrituras.push({ ruta: `${r.method()} ${path}`, cuerpo })
    switch (`${r.method()} ${path}`) {
      case 'POST /notificaciones/plantillas/vista-previa':
        return { asunto: cuerpo!.asunto, cuerpo: String(cuerpo!.cuerpo).replace('{{nombre}}', 'María Pérez').replace('{{monto}}', '20,00 dólares'), observaciones: [] }
      case 'POST /notificaciones/plantillas/versiones':
        versiones.unshift({ idVersion: 1, idPlantilla: 5, numero: 1, estado: 'Borrador', vigente: false, ...cuerpo, inicioUtc: null, finUtc: null, motivoRechazo: null, creadoPor: 'Operador QA', creadoUtc: '2026-12-29T15:00:00Z', aprobadoPor: null, aprobadoUtc: null, esPropia: true, adjuntos: [] })
        return { ...resumen(), versiones }
      case 'POST /notificaciones/plantillas/versiones/1/solicitud':
        versiones[0].estado = 'EnAprobacion'
        return { idSolicitud: 77, estado: 'Pendiente', requiereAprobacion: true }
      case 'PUT /notificaciones/clientes/11/preferencias':
        return Object.assign(preferencias, cuerpo)
      case 'POST /notificaciones/clientes/11/preferencias/simulacion': {
        const sale = cuerpo!.evento === 'MOVIMIENTO_DEBITO' || Number(cuerpo!.monto) >= (preferencias.montoMinimo ?? 0)
        return { seEnvia: sale, obligatorio: cuerpo!.evento === 'MOVIMIENTO_DEBITO', motivo: sale ? null : 'MONTO_MENOR_AL_MINIMO', canales: sale ? ['SMS'] : [], proximoUtc: null }
      }
      case 'POST /notificaciones/clientes/11/suscripciones':
        preferencias.historial.unshift({ ...cuerpo, registradoUtc: '2026-12-29T15:00:00Z' })
        preferencias.suscripciones[1] = suscripcion('COMERCIAL', false, 'ALTA', ['CONFIRMACION', 'BAJA', 'OPOSICION'])
        return preferencias
    }
  }
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  await page.route('**/*', async (route) => {
    const r = route.request(), u = new URL(r.url()), path = u.pathname.replace('/api/v1', '')
    if (u.origin !== baseURL) return route.abort()
    if (path === '/auth/refresh' && r.method() === 'POST') return route.fulfill({ status: 204 })
    if (path === '/clientes/busqueda' && r.method() === 'POST')
      return route.fulfill({ json: { items: [{ idCliente: 11, identificacion: '******4065', tipoCliente: 'Natural', nombres: 'Ana', apellidos: 'Prueba', estado: 'Activo' }], total: 1, page: 1, pageSize: 10 } })
    if (r.method() !== 'GET') {
      const json = escribir(r, path)
      return json ? route.fulfill({ json }) : route.abort()
    }
    if (!u.pathname.startsWith('/api/')) return route.continue()
    const fixtures: Record<string, unknown> = {
      '/institucion': { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' },
      '/auth/me': { idUsuario: 'qa', nombre: 'Operador QA', email: 'qa@example.invalid', roles: [rol], permisos: [], idOrganizacion: null, idAgencia: '001' },
      '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false, agenciaEsMatriz: true },
      '/notificaciones/plantillas/catalogo': catalogo,
      '/notificaciones/plantillas': versiones.length ? [resumen()] : [],
      '/notificaciones/plantillas/5': { ...resumen(), versiones },
      '/notificaciones/clientes/11/preferencias': preferencias,
    }
    return Object.hasOwn(fixtures, path) ? route.fulfill({ json: fixtures[path] }) : route.fulfill({ status: 404, json: {} })
  })
  return escrituras
}

const foto = async (page: Page, nombre: string) => {
  if (process.env.CAPTURAS) await page.screenshot({ path: `${process.env.CAPTURAS}/${nombre}.png`, fullPage: true })
}

test('Plantillas · escribir con variables, ver la vista previa y enviar a aprobar', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
  const escrituras = await instalar(page, baseURL, 'ADMIN')
  await page.goto('/notificaciones/plantillas', { timeout: 100_000 })
  await page.getByLabel('Evento', { exact: true }).selectOption('CUOTA_POR_VENCER')
  await page.getByLabel('Canal', { exact: true }).selectOption('SMS')
  await expect(page.getByText('El cliente decide si lo recibe.')).toBeVisible()
  await page.getByRole('button', { name: 'Escribir la plantilla' }).click()

  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await expect(page.getByText('Escribe el texto del aviso.')).toBeVisible()
  await page.getByLabel(/Asunto del aviso/).fill('Su cuota')
  const cuerpo = page.getByLabel(/Texto del aviso/)
  await page.getByRole('button', { name: 'Nombre del cliente' }).click()
  await cuerpo.press('End')
  await cuerpo.pressSequentially(', su cuota es de ')
  await page.getByRole('button', { name: 'Valor en dólares' }).click()
  await expect(cuerpo).toHaveValue('{{nombre}}, su cuota es de {{monto}}')
  await page.getByRole('button', { name: 'Vista previa' }).click()
  await expect(page.getByRole('region', { name: 'Vista previa' })).toContainText('María Pérez, su cuota es de 20,00 dólares')
  await foto(page, 'plantilla-editor')
  await page.getByRole('button', { name: 'Guardar borrador' }).click()
  await expect(page.getByText('Todavía no se usa')).toBeVisible()
  expect(escrituras.at(-1)?.cuerpo).toMatchObject({ evento: 'CUOTA_POR_VENCER', canal: 'SMS', tipoCliente: 'TODOS', cuerpo: '{{nombre}}, su cuota es de {{monto}}' })

  await page.getByRole('button', { name: 'Enviar a aprobar' }).click()
  await expect(page.getByRole('link', { name: 'Consultar solicitud' })).toHaveAttribute('href', '/aprobaciones/77')
  // Quien la escribió ya no puede editarla ni tiene cómo aprobarla aquí
  await expect(page.getByText('Esperando aprobación').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Aprobar/ })).toHaveCount(0)
  await foto(page, 'plantilla-enviada')
})

test('Plantillas · la ventana no pierde lo escrito sin preguntar', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
  const escrituras = await instalar(page, baseURL, 'ADMIN')
  await page.goto('/notificaciones/plantillas', { timeout: 100_000 })
  const escribir = page.getByRole('button', { name: 'Escribir la plantilla' })
  const editor = page.getByRole('dialog', { name: 'Escribir la plantilla' })
  const pregunta = page.getByRole('dialog', { name: '¿Descartar cambios?' })
  const asunto = editor.getByLabel(/Asunto del aviso/)

  // Sin cambios se cierra directo y el foco vuelve al botón
  await escribir.click()
  await expect(editor).toContainText('Débito o retiro')
  await foto(page, 'plantilla-ventana')
  await editor.getByRole('button', { name: 'Cancelar' }).click()
  await expect(editor).toHaveCount(0)
  await expect(pregunta).toHaveCount(0)
  await expect(escribir).toBeFocused()

  // Con cambios pregunta por cualquier vía, y al volver el texto sigue ahí
  await escribir.click()
  await asunto.fill('Prueba')
  for (const cerrar of [
    () => editor.getByRole('button', { name: 'Cancelar' }).click(),
    () => editor.getByRole('button', { name: 'Cerrar' }).click(),
    () => page.keyboard.press('Escape'),
  ]) {
    await cerrar()
    await expect(pregunta).toBeVisible()
    await foto(page, 'plantilla-descartar')
    await pregunta.getByRole('button', { name: 'Cancelar' }).click()
    await expect(pregunta).toHaveCount(0)
    await expect(asunto).toHaveValue('Prueba')
  }
  // Un clic fuera no la cierra
  await page.mouse.click(5, 5)
  await expect(asunto).toHaveValue('Prueba')

  await editor.getByRole('button', { name: 'Cancelar' }).click()
  await pregunta.getByRole('button', { name: 'Descartar cambios' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(escribir).toBeFocused()
  await escribir.click()
  await expect(asunto).toHaveValue('')
  expect(escrituras).toEqual([])
})

test('Preferencias · mínimo de 100, comprobación y autorización comercial', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
  const escrituras = await instalar(page, baseURL, 'ASESOR')
  const abrir = async () => {
    await page.goto('/notificaciones/preferencias', { timeout: 100_000 })
    await page.getByRole('combobox', { name: 'Cliente', exact: true }).fill('ana')
    await page.getByRole('button', { name: /Ana Prueba/ }).click()
  }
  await abrir()
  await page.getByLabel(/Avisar solo desde/).fill('100')
  await page.getByRole('checkbox', { name: 'WhatsApp' }).click()
  await page.getByRole('button', { name: 'Guardar preferencias' }).click()
  await expect(page.getByText('Preferencias guardadas.')).toBeVisible()
  expect(escrituras.at(-1)?.cuerpo).toEqual({ canales: ['SMS', 'CORREO', 'APP'], horaDesde: null, horaHasta: null, montoMinimo: 100 })

  // Al reabrir se ve lo guardado
  await abrir()
  await expect(page.getByLabel(/Avisar solo desde/)).toHaveValue('100,00')
  await expect(page.getByRole('checkbox', { name: 'WhatsApp' })).not.toBeChecked()

  const comprobar = async (evento: string, monto: string) => {
    await page.getByLabel('Evento', { exact: true }).selectOption(evento)
    await page.getByLabel(/Monto del aviso/).fill(monto)
    await page.getByRole('button', { name: 'Comprobar', exact: true }).click()
  }
  await comprobar('CUOTA_POR_VENCER', '20')
  await expect(page.getByText('El monto es menor que el mínimo que eligió el cliente.')).toBeVisible()
  await comprobar('CUOTA_POR_VENCER', '150')
  await expect(page.getByText('Se envía.', { exact: true })).toBeVisible()
  await comprobar('MOVIMIENTO_DEBITO', '20')
  await expect(page.getByText('Se envía.', { exact: true })).toBeVisible()
  await expect(page.getByText('Aviso obligatorio: el cliente no puede desactivarlo.')).toBeVisible()

  await page.getByRole('button', { name: 'Registrar autorización: Promociones y campañas' }).click()
  const dialogo = page.getByRole('dialog')
  await dialogo.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(dialogo.getByText('Indica el respaldo de la autorización.')).toBeVisible()
  await expect(dialogo.getByText('Indica quién autoriza.')).toBeVisible()
  await expect(dialogo.getByText('Indica la versión del texto que aceptó el cliente.')).toBeVisible()
  await dialogo.getByLabel(/Quién autoriza/).selectOption('TITULAR')
  await dialogo.getByLabel(/Versión del texto/).fill('Promociones v1')
  await dialogo.getByLabel(/Respaldo/).fill('Formulario 12')
  await foto(page, 'autorizacion')
  await dialogo.getByRole('button', { name: 'Registrar', exact: true }).click()
  await expect(page.getByText('falta que lo confirme')).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Formulario 12' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Promociones v1' })).toBeVisible()
  expect(escrituras.at(-1)?.cuerpo).toMatchObject({ accion: 'ALTA', versionTexto: 'Promociones v1', otorgante: 'TITULAR' })
  await foto(page, 'preferencias')
})

test('Plantillas · un asesor no entra', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
  await instalar(page, baseURL, 'ASESOR')
  await page.goto('/notificaciones/plantillas', { timeout: 100_000 })
  await expect(page.getByRole('heading').first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Plantillas de avisos' })).toHaveCount(0)
})
