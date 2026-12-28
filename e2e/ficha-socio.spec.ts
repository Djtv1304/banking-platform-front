import { expect, test } from '@playwright/test'
import { prepararVista, VISTAS } from './vistas-capturas'

for (const [vista, tema, ancho, alto] of VISTAS) {
  // REQ asvs 14.3.1
  test('Atención en ventanilla ' + vista, async ({ page }, info) => {
    await prepararVista(page, tema, ancho, alto)
    const idAtencion = '3875843e-7bc1-4617-a75f-3c6f33d8550e'
    const agencia = { idAgencia: '001', codigo: 'Centro', nombre: 'Centro', estado: 'A', principal: true }
    const imagenes = await page.evaluate(() => [false, true].map(firma => {
      const canvas = document.createElement('canvas')
      canvas.width = 160
      canvas.height = 96
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = ctx.strokeStyle = '#61336a'
      if (firma) {
        ctx.lineWidth = 3
        ctx.stroke(new Path2D('M12 62 L49 13 30 67 74 29 63 55 97 34 89 47 146 39'))
      } else {
        ctx.arc(80, 26, 20, 0, Math.PI * 2)
        ctx.roundRect(42, 49, 76, 28, 13)
        ctx.fill()
      }
      ctx.fillText('MUESTRA', 55, 90)
      return canvas.toDataURL().split(',')[1]
    }))
    const rutas: Record<string, unknown> = {
      '/institucion': { nombre: 'EnquoCoop', logoUrl: null, sitioWeb: null, origen: 'ENTORNO' },
      '/auth/me': { idUsuario: 'usuario_qa', nombre: 'Operador de prueba', email: 'operador@example.invalid',
        roles: tema === 'light' ? ['CAJERO', 'SUPERVISOR'] : ['CAJERO'], permisos: [], idOrganizacion: null, idAgencia: '001' },
      '/auth/agencias': { idAgencia: '001', idAgenciaPrincipal: '001', agenciasAsignadas: [agencia], agenciasPermitidas: [agencia],
        requiereSeleccionAgencia: false, alcanceGlobal: false, accesoTodasAgencias: false, agenciaEsMatriz: true },
      '/caja/jornadas/actual': { idJornadaCaja: 55, idUsuario: 4, idCajaFisica: 18, idAgencia: '001', estado: 'ABIERTA',
        fechaHoraApertura: '2026-12-12T08:30:00-05:00', fechaHoraCierre: null, dineroInicial: 200 },
      '/caja/ficha-socio/consulta': { idAtencion, nombre: 'Sofía Ejemplo', identificacion: '******1234',
        fotoPng: imagenes[0], firmaPng: imagenes[1], alertas: [], cuentas: [{ numeroCuenta: '******4321', tipoCuenta: 'Ahorros',
          estado: 'Activa', saldo: '1200.00', saldoRetenido: '200.00', saldoDisponible: '1000.00', alertas: ['SALDO_RETENIDO'] }] },
      '/caja/ficha-socio/revelacion/desafio': { idDesafio: 'reto', comprobante: 'prueba', expiraEn: '2027-01-01' },
      '/caja/ficha-socio/revelacion': { valor: '0000001234' },
      '/caja/ficha-socio/finalizar': { idAtencion, duracionMs: 65000 },
    }
    await page.route('**/api/v1/**', route => {
      const url = new URL(route.request().url())
      if (url.pathname.endsWith('/ficha-socio/consulta')) {
        const clave = route.request().postDataJSON().cedula
        if (clave === '0000000000' || clave === '1111111111') {
          return route.fulfill({ status: clave === '0000000000' ? 404 : 403, json: {} })
        }
      }
      return route.fulfill({ json: rutas[url.pathname.slice(7)] ?? [] })
    })
    await page.goto('/caja')
    const ficha = page.getByRole('button', { name: /Ficha del cliente/ })
    await ficha.click()
    const panel = page.getByRole('dialog')
    for (const [clave, mensaje] of [['0000000000', 'No se encontró'], ['1111111111', 'Sin permiso']]) {
      await panel.getByRole('textbox').fill(clave)
      await page.keyboard.press('Enter')
      await expect(panel).toContainText(mensaje)
      await expect(panel.getByRole('img')).toHaveCount(0)
    }
    if (ancho < 500) await panel.getByRole('button', { name: 'Número de cuenta' }).click()
    await panel.getByRole('textbox').fill(ancho < 500 ? 'A-4321' : '0000001234')
    await page.keyboard.press('Enter')
    await expect(panel.getByText('Saldo retenido')).toBeVisible()
    await expect(panel.getByRole('img')).toHaveCount(2)
    await expect(panel).not.toContainText('0000001234')
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await panel.screenshot({ path: info.outputPath(vista + '.png') })
    if (tema === 'light') {
      await panel.getByLabel('Ver identificación').click()
      await panel.getByLabel(/Código de la app/).fill('123456')
      await panel.getByText('Verificar', { exact: true }).click()
      await expect(panel).toContainText('0000001234')
    } else {
      await expect(panel.getByRole('button', { name: /^Ver / })).toHaveCount(0)
    }
    await page.keyboard.press('Escape')
    if (vista === 'escritorio-claro') {
      await page.getByRole('link', { name: 'Registrar depósito' }).first().click()
      await expect(page).toHaveURL(/\/caja\/depositos$/)
      await expect(ficha.getByRole('timer')).toBeVisible()
    }
    await ficha.click()
    await expect(panel).not.toContainText('0000001234')
    // Dejamos un desafío pendiente mientras se destruye la ficha.
    let liberar!: () => void
    const espera = new Promise<void>(resolve => { liberar = resolve })
    if (tema === 'light') {
      await page.route('**/ficha-socio/revelacion/desafio', async route => {
        await espera
        await route.fulfill({ json: rutas['/caja/ficha-socio/revelacion/desafio'] })
      }, { times: 1 })
      const solicitud = page.waitForRequest('**/ficha-socio/revelacion/desafio')
      await panel.getByLabel('Ver identificación').click()
      await solicitud
    }
    await panel.getByText('Finalizar atención').click()
    await expect(page.getByText('Atención finalizada en 01:05')).toBeVisible()
    liberar()
    await ficha.click()
    const comprobarLimpieza = async () => {
      await expect(page.getByText('Sofía Ejemplo')).toHaveCount(0)
      await expect(page.locator('img[src^="data:image/png;base64,"]')).toHaveCount(0)
      await expect(page.getByRole('timer')).toHaveCount(0)
      await expect(page.getByLabel(/Código de la app/)).toHaveCount(0)
      const datos = await page.evaluate(() => JSON.stringify([
        document.body.innerText, [...document.querySelectorAll('input')].map(i => i.value),
        localStorage, sessionStorage,
      ]))
      expect(datos).not.toMatch(/0000001234|Sofía Ejemplo|iVBORw0KGgo|\*{6}4321|Saldo retenido|3875843e-7bc1/)
    }
    await comprobarLimpieza()
    await panel.getByRole('textbox').fill('0000001234')
    await page.keyboard.press('Enter')
    await expect(panel.getByText('Sofía Ejemplo')).toBeVisible()
    if (tema === 'dark') {
      Object.assign(rutas['/auth/me'] as object, { idOrganizacion: 'org_otra' })
    } else {
      await panel.getByLabel('Ver identificación').click()
      await panel.getByLabel(/Código de la app/).fill('123456')
      await panel.getByText('Verificar', { exact: true }).click()
      await expect(panel).toContainText('0000001234')
    }
    await page.evaluate(oscuro => {
      const canal = new BroadcastChannel('enquocoop-sesion')
      canal.postMessage(oscuro ? { tipo: 'accesos-cambiados' } : { tipo: 'cerrada', motivo: null })
      canal.close()
    }, tema === 'dark')
    await comprobarLimpieza()
    if (tema === 'dark') {
      await ficha.click()
      await expect(panel.getByRole('textbox')).toHaveValue('')
      await comprobarLimpieza()
    }
  })
}
