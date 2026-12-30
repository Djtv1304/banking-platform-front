import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { AxiosError, type AxiosResponse } from 'axios'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
const sesion = vi.hoisted(() => ({ roles: ['ADMIN'], idUsuario: 'qa', idOrganizacion: null }))
vi.mock('@/features/auth', () => ({
  hasAnyRole: (roles: string[], permitidos: string[]) => roles.some((rol) => permitidos.includes(rol)),
  useAuthStore: (selector: (s: { user: typeof sesion }) => unknown) => selector({ user: sesion }),
  useAccessProfile: () => (sesion.roles.includes('ADMIN') ? 'admin' : sesion.roles.includes('CLIENTE') ? 'cliente' : 'staff'),
  useActividadReciente: () => true,
}))

import { apiClient } from '@/shared/api'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { translate, type Message, type MessageValues } from '@/shared/i18n/catalog'
import { ErrorApi } from '@/shared/ui'
import { buscarResponsables, cambiarAlerta, contarPendientes, listarAlertasGestion, solicitarCambioRegla } from '@/features/alertas-gestion/api/alertas-gestion.api'
import { detalleAlertaGestionSchema, type AlertaGestion, type DetalleAlertaGestion, type ReglaGestion } from '@/features/alertas-gestion/api/alertas-gestion.contract'
import { DetalleAlerta } from '@/features/alertas-gestion/components/DetalleAlerta'
import { SelectorResponsable } from '@/features/alertas-gestion/components/SelectorResponsable'
import { actualizarAlertas, claveAlertas, intervaloPendientes, useAlertasPendientes } from '@/features/alertas-gestion/hooks/useAlertasGestion'
import { armarParametros, cambiarFiltros, escribirFiltros, leerFiltros } from '@/features/alertas-gestion/lib/filtros'
import { atenderSchema, entradaRegla, escribirUmbral, esquemaRegla, leerUmbral, reasignarSchema, type BorradorRegla } from '@/features/alertas-gestion/lib/formularios'
import { errorTraducido, mensajeError, mensajeErrorCambio, valorConUnidad } from '@/features/alertas-gestion/lib/presentacion'
import { AlertasGestionPage } from '@/features/alertas-gestion/pages/AlertasGestionPage'

const ALERTA: AlertaGestion = {
  idAlerta: 12, version: 3, codigoRegla: 'SALDO_BOVEDA_BAJO', nombreRegla: 'Bóveda bajo su límite mínimo', referencia: 'BOVEDA:4',
  descripcion: 'Bóveda BV-01, agencia 001', valorObservado: 850.5, umbralAplicado: 1000, unidad: 'USD', idUsuarioResponsable: null,
  idCargoResponsable: 7, nombreResponsable: 'Jefatura QA', estado: 'Pendiente', vigente: true, creadaUtc: '2026-12-29T03:00:00Z',
}
const DETALLE: DetalleAlertaGestion = {
  ...ALERTA,
  acciones: ['tomar', 'atender'],
  historial: [{ accion: 'Reasignada', nombreUsuario: null, fechaUtc: '2026-12-29T04:00:00Z', comentario: '<b>revisar</b>', responsableAnterior: null, responsableNuevo: 'Jefatura QA' }],
}
const REGLA: ReglaGestion = {
  codigo: 'SALDO_NEGATIVO', nombre: 'Cuenta con saldo negativo', unidad: 'USD', umbral: 0, umbralMinimo: -1_000_000, umbralMaximo: 0,
  frecuenciaMinutos: 60, idUsuarioResponsable: 5, idCargoResponsable: null, nombreResponsable: 'Ana Prueba', activa: true, conFuente: true, ultimaEvaluacionUtc: null,
}
const SIN_FUENTE: ReglaGestion = {
  ...REGLA, codigo: 'POLIZA_POR_CADUCAR', nombre: 'Póliza por caducar', unidad: 'DIAS', umbral: 30, umbralMinimo: 0, umbralMaximo: 365,
  idUsuarioResponsable: null, nombreResponsable: null, activa: false, conFuente: false,
}
const es = (mensaje: Message, valores?: MessageValues) => translate('es', mensaje, valores)
const url = (texto = '') => new URLSearchParams(texto)
const fallo = (status: number, codigo: string, detail = 'Texto del servidor') =>
  new AxiosError('fallo', undefined, undefined, undefined, { status, headers: {}, data: { codigo, detail, traceId: 'traza-850-abcdef' } } as unknown as AxiosResponse)

function pintar(nodo: React.ReactNode, { idioma = 'es' as 'es' | 'en', ruta = '/alertas-gestion', datos = [] as [readonly unknown[], unknown][] } = {}) {
  const client = new QueryClient()
  for (const [clave, valor] of datos) client.setQueryData([...claveAlertas('qa'), ...clave], valor)
  const html = renderToStaticMarkup(
    <TranslationScope.Provider value={idioma}>
      <QueryClientProvider client={client}><MemoryRouter initialEntries={[ruta]}>{nodo}</MemoryRouter></QueryClientProvider>
    </TranslationScope.Provider>,
  )
  client.clear()
  return html
}
const lista = (parametros: object, items = [ALERTA]) => [['lista', parametros], { items, page: 1, pageSize: 25, total: items.length }] as [readonly unknown[], unknown]
const ABIERTAS = lista({ abiertas: true, page: 1, pageSize: 25 })

beforeEach(() => {
  vi.restoreAllMocks()
  sesion.roles = ['ADMIN']
})

describe('filtros y dirección', () => {
  it('por defecto pide las abiertas y no ensucia la dirección', () => {
    const filtros = leerFiltros(url(), true)
    expect(armarParametros(filtros)).toEqual({ abiertas: true, page: 1, pageSize: 25 })
    expect(escribirFiltros(filtros)).toEqual({})
  })

  it('la dirección se lee y se escribe igual; el responsable va por id, sin nombre', () => {
    const texto = 'regla=LIMITE_SUPERADO&estado=EnAtencion&antiguedad=7&responsable=cargo-7&page=3'
    const filtros = leerFiltros(url(texto), true)
    expect(new URLSearchParams(escribirFiltros(filtros)).toString()).toBe(texto)
    expect(armarParametros(filtros)).toEqual({ regla: 'LIMITE_SUPERADO', estado: 'EnAtencion', antiguedadDias: 7, idCargoResponsable: 7, page: 3, pageSize: 25 })
  })

  it('cambiar un filtro vuelve a la página 1; «Mías» y un responsable se excluyen', () => {
    const filtros = leerFiltros(url('page=4&responsable=usuario-5'), true)
    expect(cambiarFiltros(filtros, { estado: 'todas' })).toMatchObject({ page: 1, responsable: { tipo: 'usuario', id: 5 } })
    expect(cambiarFiltros(filtros, { mias: true })).toMatchObject({ page: 1, mias: true, responsable: null })
    expect(cambiarFiltros(leerFiltros(url('mias=1'), true), { responsable: { tipo: 'cargo', id: 7 } }).mias).toBe(false)
  })

  it('quien solo ve lo suyo no envía «mías» ni responsable aunque los escriba en la dirección', () => {
    expect(armarParametros(leerFiltros(url('mias=1&responsable=usuario-5'), false))).toEqual({ abiertas: true, page: 1, pageSize: 25 })
    expect(armarParametros(leerFiltros(url('mias=1'), true))).toMatchObject({ mias: true })
  })

  it.each(['regla=__proto__', 'estado=toString', 'antiguedad=-1', 'responsable=usuario-0', 'responsable=cargo-99999999999', 'page=0', 'page=1e3'])('ignora %s', (texto) => {
    expect(armarParametros(leerFiltros(url(texto), true))).toEqual({ abiertas: true, page: 1, pageSize: 25 })
  })
})

describe('contrato', () => {
  it('admite los nulos del servidor y rechaza una acción o un estado que no existen', () => {
    expect(detalleAlertaGestionSchema.parse({ ...DETALLE, nombreResponsable: null }).nombreResponsable).toBeNull()
    expect(detalleAlertaGestionSchema.safeParse({ ...DETALLE, acciones: ['borrar'] }).success).toBe(false)
    expect(detalleAlertaGestionSchema.safeParse({ ...DETALLE, estado: 'Cerrada' }).success).toBe(false)
  })

  it('consulta la lista, el contador y los responsables en sus rutas', async () => {
    const get = vi.spyOn(apiClient, 'get')
    get.mockResolvedValueOnce({ data: { items: [ALERTA], page: 1, pageSize: 25, total: 1 } }).mockResolvedValueOnce({ data: { total: 4 } })
      .mockResolvedValueOnce({ data: [{ tipo: 'cargo', id: 7, nombre: 'Jefatura QA' }] })
    await listarAlertasGestion({ abiertas: true, page: 1, pageSize: 25 })
    expect(await contarPendientes()).toBe(4)
    await buscarResponsables('jef')
    expect(get.mock.calls.map(([ruta]) => ruta)).toEqual(['', '/pendientes', '/responsables'].map((fin) => `/api/v1/notificaciones/alertas-negocio${fin}`))
  })

  it('el comentario va solo en el cuerpo; el opcional vacío se omite y el responsable es uno', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: DETALLE })
    await cambiarAlerta(12, { accion: 'tomar', version: 3 })
    await cambiarAlerta(12, { accion: 'atender', version: 3, comentario: 'Repuesto' })
    await cambiarAlerta(12, { accion: 'reasignar', version: 3, comentario: '', responsable: { tipo: 'cargo', id: 7 } })
    await cambiarAlerta(12, { accion: 'reasignar', version: 3, comentario: 'Va de turno', responsable: { tipo: 'usuario', id: 5 } })
    const base = '/api/v1/notificaciones/alertas-negocio/12'
    expect(post.mock.calls).toEqual([
      [`${base}/tomar`, { version: 3 }],
      [`${base}/atender`, { version: 3, comentario: 'Repuesto' }],
      [`${base}/reasignar`, { version: 3, idCargoResponsable: 7 }],
      [`${base}/reasignar`, { version: 3, idUsuarioResponsable: 5, comentario: 'Va de turno' }],
    ])
  })

  it('cambiar una regla devuelve una solicitud pendiente, no la regla', async () => {
    const put = vi.spyOn(apiClient, 'put').mockResolvedValue({ data: { idSolicitud: 77, estado: 'Pendiente', requiereAprobacion: true } })
    const entrada = { umbral: -50.5, frecuenciaMinutos: 30, activa: true, responsable: { tipo: 'usuario' as const, id: 5 } }
    expect(await solicitarCambioRegla('SALDO_NEGATIVO', entrada)).toMatchObject({ idSolicitud: 77 })
    expect(put).toHaveBeenCalledWith('/api/v1/notificaciones/reglas-negocio/SALDO_NEGATIVO', { umbral: -50.5, frecuenciaMinutos: 30, activa: true, idUsuarioResponsable: 5 })
    put.mockResolvedValue({ data: REGLA })
    await expect(solicitarCambioRegla('SALDO_NEGATIVO', entrada)).rejects.toThrow()
  })
})

describe('contador de pendientes', () => {
  const Contador = () => <p>{String(useAlertasPendientes())}</p>

  it('mientras no se sabe el total no hay número; con respuesta, el del servidor', () => {
    expect(pintar(<Contador />)).toBe('<p>undefined</p>')
    expect(pintar(<Contador />, { datos: [[['pendientes'], 3]] })).toBe('<p>3</p>')
  })

  it('si la última consulta falla no muestra un número, ni siquiera el anterior', async () => {
    const client = new QueryClient()
    const clave = [...claveAlertas('qa'), 'pendientes']
    client.setQueryData(clave, 3)
    await client.fetchQuery({ queryKey: clave, queryFn: () => Promise.reject(new Error('sin red')), retry: false }).catch(() => undefined)
    expect(renderToStaticMarkup(<QueryClientProvider client={client}><Contador /></QueryClientProvider>)).toBe('<p>undefined</p>')
    client.clear()
  })

  it('sin actividad reciente no consulta, para no mantener viva la sesión; tras un 403 tampoco insiste', () => {
    expect(intervaloPendientes(true, null)).toBe(60_000)
    expect(intervaloPendientes(false, null)).toBe(false)
    expect(intervaloPendientes(true, fallo(403, 'USUARIO_INTERNO_NO_VINCULADO'))).toBe(false)
    expect(intervaloPendientes(true, fallo(503, 'SIN_SERVICIO'))).toBe(60_000)
  })

  it('atender lo baja en 1 y deja el resultado en el detalle sin volver a pedirlo', async () => {
    const client = new QueryClient()
    const clave = claveAlertas('qa')
    let pendientes = 3
    const pedirDetalle = vi.fn(() => Promise.resolve(DETALLE))
    const contador = new QueryObserver(client, { queryKey: [...clave, 'pendientes'], queryFn: () => Promise.resolve(pendientes) })
    const detalle = new QueryObserver(client, { queryKey: [...clave, 'detalle', 12], queryFn: pedirDetalle })
    const bajas = [contador.subscribe(() => undefined), detalle.subscribe(() => undefined)]
    await vi.waitFor(() => expect(contador.getCurrentResult().data).toBe(3))
    pendientes = 2
    await actualizarAlertas(client, clave, 12, { ...DETALLE, estado: 'Atendida', acciones: [] })
    expect(contador.getCurrentResult().data).toBe(2)
    expect(detalle.getCurrentResult().data?.estado).toBe('Atendida')
    expect(pedirDetalle).toHaveBeenCalledTimes(1)
    // Sin resultado (un 409 o un corte) sí se vuelve a pedir: el siguiente intento necesita la versión actual
    await actualizarAlertas(client, clave, 12)
    expect(pedirDetalle).toHaveBeenCalledTimes(2)
    bajas.forEach((baja) => baja())
    client.clear()
  })
})

describe('lo que ve cada rol', () => {
  it('un cajero ve su bandeja, sin «Mías», responsable ni reglas', () => {
    sesion.roles = ['CAJERO']
    const html = pintar(<AlertasGestionPage />, { ruta: '/alertas-gestion?vista=reglas', datos: [ABIERTAS, [['reglas'], [REGLA]]] })
    expect(html).toContain('Bóveda BV-01, agencia 001')
    for (const ausente of ['Mías', 'role="combobox"', 'role="tablist"', 'Se revisa']) expect(html).not.toContain(ausente)
  })

  it('un supervisor filtra por responsable y ve las reglas sin poder editarlas', () => {
    sesion.roles = ['SUPERVISOR']
    const bandeja = pintar(<AlertasGestionPage />, { datos: [ABIERTAS] })
    for (const texto of ['Mías', 'role="combobox"', 'role="tablist"']) expect(bandeja).toContain(texto)
    const reglas = pintar(<AlertasGestionPage />, { ruta: '/alertas-gestion?vista=reglas', datos: [[['reglas'], [REGLA]]] })
    expect(reglas).toContain('Ana Prueba · Persona')
    expect(reglas).toContain('Solo administración puede pedir cambios')
    expect(reglas).not.toContain('Editar')
  })

  it('un administrador edita las reglas y ve por qué una todavía no se puede activar', () => {
    const html = pintar(<AlertasGestionPage />, { ruta: '/alertas-gestion?vista=reglas', datos: [[['reglas'], [REGLA, SIN_FUENTE]]] })
    expect(html).toContain('aria-label="Editar la regla Cuenta con saldo negativo"')
    expect(html).toContain('Todavía no hay pólizas registradas en el sistema')
    expect(html).toContain('Sin responsable')
  })
})

describe('bandeja y detalle', () => {
  it.each([
    ['es', 'Alertas de gestión', 'Bóveda bajo su límite mínimo', 'Pendiente', 'Sin nombre disponible', 'Ya se corrigió'],
    ['en', 'Management alerts', 'Vault below its minimum limit', 'Pending', 'Name not available', 'Already corrected'],
  ] as const)('en %s, con responsable sin nombre y condición corregida', (idioma, ...textos) => {
    const html = pintar(<AlertasGestionPage />, { idioma, datos: [lista({ abiertas: true, page: 1, pageSize: 25 }, [{ ...ALERTA, nombreResponsable: null, vigente: false }])] })
    for (const texto of textos) expect(html).toContain(texto)
  })

  it('sin alertas lo dice, y distingue si es por los filtros', () => {
    expect(pintar(<AlertasGestionPage />, { datos: [lista({ abiertas: true, page: 1, pageSize: 25 }, [])] })).toContain('No hay alertas sin atender')
    const filtrada = pintar(<AlertasGestionPage />, { ruta: '/alertas-gestion?estado=Atendida', datos: [lista({ estado: 'Atendida', page: 1, pageSize: 25 }, [])] })
    expect(filtrada).toContain('No hay alertas con esos filtros')
  })

  const detalle = (cambios: Partial<DetalleAlertaGestion> = {}) => pintar(<DetalleAlerta idAlerta={12} />, { datos: [[['detalle', 12], { ...DETALLE, ...cambios }]] })

  it('los botones salen solo de las acciones del servidor, no del rol', () => {
    const botones = (html: string) => [...html.matchAll(/<button[^>]*>(Tomar|Atender|Reasignar)</g)].map((b) => b[1])
    expect(botones(detalle())).toEqual(['Tomar', 'Atender'])
    expect(botones(detalle({ acciones: ['reasignar'] }))).toEqual(['Reasignar'])
    expect(botones(detalle({ acciones: [] }))).toEqual([])
  })

  // REQ asvs 3.2.2 — lo recibido sale como texto en bandeja, detalle, reglas, responsable elegido y errores; ningún componente inserta HTML
  it('ningún texto recibido se interpreta como HTML', () => {
    const malo = (campo: string) => `<img src=x onerror="${campo}">`
    const cambios = {
      nombreRegla: malo('regla'), codigoRegla: 'NUEVA', descripcion: malo('objeto'), nombreResponsable: malo('responsable'),
      historial: [{ ...DETALLE.historial[0], comentario: malo('comentario'), nombreUsuario: malo('usuario'), responsableAnterior: malo('anterior'), responsableNuevo: malo('nuevo') }],
    }
    const html = detalle(cambios)
      + pintar(<AlertasGestionPage />, { datos: [lista({ abiertas: true, page: 1, pageSize: 25 }, [{ ...ALERTA, ...cambios }])] })
      + pintar(<AlertasGestionPage />, { ruta: '/alertas-gestion?vista=reglas', datos: [[['reglas'], [{ ...REGLA, nombreResponsable: malo('encargado') }]]] })
      + pintar(<SelectorResponsable id="r" valor={{ tipo: 'cargo', id: 7, nombre: malo('elegido') }} onCambiar={() => undefined} />)
      + pintar(<ErrorApi error={fallo(400, 'OTRO', malo('error'))} />)
    for (const campo of ['regla', 'objeto', 'responsable', 'comentario', 'usuario', 'anterior', 'nuevo', 'encargado', 'elegido', 'error']) {
      expect(html).toContain(`&lt;img src=x onerror=&quot;${campo}&quot;&gt;`)
    }
    expect(html).not.toContain('<img')
    const fuentes = import.meta.glob<string>(['./**/*.tsx', '!./**/*.test.tsx'], { query: '?raw', import: 'default', eager: true })
    expect(Object.keys(fuentes).length).toBeGreaterThan(5)
    for (const fuente of Object.values(fuentes)) expect(fuente).not.toMatch(/dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML/)
  })

  it('en el historial, los nombres que faltan se dicen', () => {
    expect(detalle()).toContain('Reasignada de Sin nombre disponible a Jefatura QA')
  })

  it('cada valor lleva su unidad', () => {
    expect(valorConUnidad(-1234.5, 'USD', 'en', es)).toBe('-$1,234.50')
    expect(valorConUnidad(80, 'PORCENTAJE', 'en', es)).toBe('80%')
    expect(valorConUnidad(120.5, 'PORCENTAJE', 'es', es)).toBe('120,5\u00a0%')
    expect([1, 0, 12].map((dias) => valorConUnidad(dias, 'DIAS', 'es', es))).toEqual(['1 día', '0 días', '12 días'])
  })

  it('tras un conflicto invita a repetir solo si la acción sigue disponible', () => {
    const conflicto = fallo(409, 'ALERTA_DESACTUALIZADA')
    expect(mensajeErrorCambio(conflicto, 'atender', ['atender'], es)).toContain('vuelve a intentarlo')
    expect(mensajeErrorCambio(conflicto, 'atender', [], es)).toContain('Ya no puedes hacer este cambio')
    expect(mensajeErrorCambio(conflicto, 'tomar', ['atender'], es)).toContain('Ya no puedes hacer este cambio')
    expect(mensajeErrorCambio(fallo(409, 'ALERTA_YA_ATENDIDA'), 'atender', [], es)).toBe('La alerta ya fue atendida.')
  })

  it('un error conocido se explica en el idioma elegido y conserva su código de soporte', () => {
    const error = fallo(409, 'ALERTA_DESACTUALIZADA')
    const html = pintar(<ErrorApi error={error} mensaje={mensajeError(error, (m, v) => translate('en', m, v))} />, { idioma: 'en' })
    expect(html).toContain('what you wrote is still here')
    expect(html).toContain('traza-850-abcdef')
    expect(errorTraducido(fallo(403, 'USUARIO_INTERNO_NO_VINCULADO'), es)).toMatchObject({ message: expect.stringContaining('no está habilitado'), traceId: 'traza-850-abcdef' })
    expect(mensajeError(fallo(500, 'toString'), es)).toBeUndefined()
    expect(errorTraducido(null, es)).toBeNull()
  })
})

describe('formularios', () => {
  const ana = { tipo: 'usuario' as const, id: 5, nombre: 'Ana Prueba' }

  it('atender exige un comentario visible de hasta 500 caracteres', () => {
    const valido = (comentario: string) => atenderSchema.safeParse({ comentario, responsable: null }).success
    expect(atenderSchema.parse({ comentario: '  Repuesto\nhoy  ', responsable: null }).comentario).toBe('Repuesto\nhoy')
    expect(['x'.repeat(500), '¿Ñandú?'].every(valido)).toBe(true)
    expect(['', '   ', '\u200b', 'x'.repeat(501), 'a\u0007b'].some(valido)).toBe(false)
  })

  it('reasignar exige persona o cargo; el comentario es opcional', () => {
    expect(reasignarSchema.safeParse({ comentario: '', responsable: ana }).success).toBe(true)
    expect(reasignarSchema.safeParse({ comentario: 'Va de turno', responsable: null }).success).toBe(false)
  })

  it('el umbral se escribe como en Ecuador, con signo', () => {
    expect(['-1.000,50', '-1000,5', '12.5', '0', '-0', '1.234'].map(leerUmbral)).toEqual([-1000.5, -1000.5, 12.5, 0, 0, 1234])
    expect(['', '-', 'abc', '1,234', '--5', '1e3'].map(leerUmbral)).toEqual([null, null, null, null, null, null])
    expect(leerUmbral(escribirUmbral(-1000.5))).toBe(-1000.5)
  })

  const borrador: BorradorRegla = { umbral: '-10', frecuencia: '60', responsable: ana, activa: true }
  const campos = (regla: ReglaGestion, cambio: Partial<BorradorRegla>) =>
    esquemaRegla(regla).safeParse({ ...borrador, ...cambio }).error?.issues.map((i) => i.path[0]) ?? []

  it('una regla valida rango, frecuencia y responsable antes de pedir el cambio', () => {
    expect(campos(REGLA, {})).toEqual([])
    expect(entradaRegla(borrador)).toMatchObject({ umbral: -10, frecuenciaMinutos: 60, activa: true })
    expect(campos(REGLA, { umbral: '5' })).toEqual(['umbral'])
    expect(campos(REGLA, { frecuencia: '4' })).toEqual(['frecuencia'])
    expect(campos(REGLA, { frecuencia: '10081' })).toEqual(['frecuencia'])
    expect(campos(REGLA, { responsable: null })).toEqual(['responsable'])
    expect(campos(REGLA, { responsable: null, activa: false })).toEqual([])
  })

  it('sin fuente de datos no se activa; los días van sin decimales', () => {
    expect(campos(SIN_FUENTE, { umbral: '30' })).toEqual(['activa'])
    expect(campos(SIN_FUENTE, { umbral: '30', activa: false })).toEqual([])
    expect(campos(SIN_FUENTE, { umbral: '30,5', activa: false })).toEqual(['umbral'])
  })
})
