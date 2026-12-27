import { expect, test, type Page } from '@playwright/test'
import { switchLanguage } from './helpers/idioma-simulado'

test.use({ locale: 'es-EC', actionTimeout: 10_000, serviceWorkers: 'block' })

const ejecucion = {
  idEjecucion: 42, codigo: 'AUD_EVALUAR_ALERTAS', inicioUtc: '2026-12-15T15:00:00Z',
  finUtc: '2026-12-15T15:00:30Z', duracionMs: 30000, resultado: 'Exitoso',
  procesados: 10, modificados: 2, codigoError: null, ejecutadaPor: 'qa-007', motivo: 'Motivo propio ñ',
}
const tarea = {
  codigo: ejecucion.codigo, descripcion: 'Descripción propia ñ', modulo: 'auditoria', programacion: 'Cada 10 minutos QA',
  estado: 'A', permiteManual: true, ventanaEsperadaMin: 15, enCurso: false, ultimaEjecucion: ejecucion,
  tipoHorario: 'intervalo', intervaloSegundos: 600,
}
async function instalar(page: Page, baseURL?: string) {
  const escrituras: string[] = [], documentos: string[] = []
  const agencia = { idAgencia: '001', codigo: 'QA', nombre: 'Matriz QA', estado: 'A', principal: true }
  await page.addInitScript(() => localStorage.setItem('enquocoop-language', 'es'))
  await page.route('**/*', async route => {
    const r = route.request(), u = new URL(r.url()), path = u.pathname.replace('/api/v1', '')
    if (u.origin !== baseURL) return route.abort()
    if (r.resourceType() === 'document') documentos.push(u.pathname)
    if (path === '/auth/refresh' && r.method() === 'POST') return route.fulfill({ status: 204 })
    if (r.method() !== 'GET') { escrituras.push(r.method() + ' ' + path); return route.abort() }
    if (!u.pathname.startsWith('/api/')) return route.continue()
    const fixtures: Record<string, unknown> = {
      '/institucion': { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' },
      '/auth/me': { idUsuario: 'qa', nombre: 'Operador QA', email: 'qa@example.invalid', roles: ['ADMIN'], permisos: ['organizacion-exportar'], idOrganizacion: null, idAgencia: '001' },
      '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia], requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false, agenciaEsMatriz: true },
      '/sistema/tareas': [tarea],
      '/sistema/tareas/AUD_EVALUAR_ALERTAS/ejecuciones': { items: [ejecucion], total: 1, page: 1, pageSize: 15 },
    }
    if (Object.hasOwn(fixtures, path)) return route.fulfill({ json: fixtures[path] })
    if (path.startsWith('/catalogos/')) return route.fulfill({ json: [] })
    return route.fulfill({ status: 404, json: {} })
  })
  return { escrituras, documentos }
}

test('Tareas · historial, horario y confirmaciones sin ejecutar acciones', async ({ page, baseURL }) => {
  test.setTimeout(150_000)
  test.skip(process.env.E104_SIMULADO !== '1', 'Solo servicios simulados')
  const control = await instalar(page, baseURL)
  await page.goto('/sistema/tareas', { timeout: 150_000 })
  await page.getByRole('button', { name: 'Historial', exact: true }).click()
  await expect(page.getByText(ejecucion.motivo, { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Editar horario', exact: true }).click()
  const borrador = '  Ajuste propio ñ 007  '
  await page.locator('#valor-horario').fill('17')
  await page.locator('#motivo-horario').fill(borrador)
  // El intervalo inválido impide que se envíe la mutación.
  await page.getByRole('button', { name: 'Guardar horario', exact: true }).click()
  for (const idioma of ['en', 'es'] as const) {
    await switchLanguage(page, idioma)
    const en = idioma === 'en'
    await expect(page.locator('h1')).toHaveText(en ? 'Task monitor' : 'Monitor de tareas')
    await expect(page.getByRole('alert')).toHaveText(en ? 'The interval cannot exceed the expected window (15 min).' : 'El intervalo no puede superar la ventana esperada (15 min).')
    await expect(page.locator('#valor-horario')).toHaveValue('17')
    await expect(page.locator('#motivo-horario')).toHaveValue(borrador)
    await expect(page.getByText(ejecucion.motivo, { exact: true })).toBeVisible()
    await expect(page.getByText(tarea.programacion, { exact: true })).toBeVisible()
    await expect(page.getByText(tarea.descripcion, { exact: false })).toBeVisible()
    await expect(page.getByRole('heading', { name: en ? /^Run history: / : /^Historial de ejecuciones: / })).toBeVisible()
  }
  for (const [accion, titulo] of [['Desactivar', 'Deactivate'], ['Reejecutar', 'Rerun']]) {
    await page.getByRole('button', { name: accion, exact: true }).click()
    const dialogo = page.getByRole('dialog')
    await dialogo.getByRole('textbox').fill(borrador)
    // El helper simula el idioma mediante el store mientras el portal bloquea el encabezado.
    for (const idioma of ['en', 'es'] as const) {
      await switchLanguage(page, idioma)
      await expect(dialogo).toHaveAccessibleName((idioma === 'en' ? titulo + ' task ' : accion + ' tarea ') + tarea.codigo)
      await expect(dialogo.getByRole('textbox')).toHaveAccessibleName(idioma === 'en' ? 'Reason' : 'Motivo')
      await expect(dialogo.getByRole('textbox')).toHaveValue(borrador)
      await expect(page.locator('#motivo-horario')).toHaveValue(borrador)
    }
    await dialogo.getByRole('button', { name: 'Cancelar', exact: true }).click()
    await expect(dialogo).toHaveCount(0)
  }
  expect(control.escrituras).toEqual([])
  expect(control.documentos).toEqual(['/sistema/tareas'])
})
