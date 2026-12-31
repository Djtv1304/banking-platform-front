import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/* Sin DOM, como en ConsejosPage.test: `valores` simula lo escrito y `enviar` es el envío del último diálogo pintado. */
const prueba = vi.hoisted(() => ({ roles: ['ADMIN'], valores: {} as Record<string, unknown>, enviar: null as null | (() => Promise<void>), rechazo: null as unknown }))
vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/auth', async (original) => ({
  ...(await original<typeof import('@/features/auth')>()),
  useAuthStore: (selector: (s: { user: { roles: string[] } }) => unknown) => selector({ user: prueba }),
}))
vi.mock('@/shared/ui/dialog', async (original) => {
  const Caja = ({ children }: { children?: ReactNode }) => <div>{children}</div>
  return { ...(await original<typeof import('@/shared/ui/dialog')>()), Dialog: Caja, DialogContent: Caja, DialogHeader: Caja, DialogFooter: Caja, DialogTitle: Caja, DialogDescription: Caja }
})
vi.mock('react-hook-form', async (original) => {
  const real = await original<typeof import('react-hook-form')>()
  return {
    ...real,
    useForm: (opciones: { defaultValues: object }) => {
      const form = real.useForm({ ...opciones, defaultValues: { ...opciones.defaultValues, ...prueba.valores } })
      const handleSubmit: typeof form.handleSubmit = (...args) => {
        const envio = form.handleSubmit(...args)
        prueba.enviar = async () => { await envio() }
        return envio
      }
      return { ...form, handleSubmit }
    },
  }
})
vi.mock('@/features/organizacion/hooks/useGobierno', async (original) => ({
  ...(await original<typeof import('@/features/organizacion/hooks/useGobierno')>()),
  useEscrituraGobierno: (escribir: (v: unknown) => Promise<unknown>) => ({
    isPending: false,
    error: prueba.rechazo,
    mutate: (v: unknown, { onSuccess, onError }: { onSuccess: (r: unknown, v: unknown) => void; onError?: (e: unknown) => void }) =>
      escribir(v).then((r) => onSuccess(r, v), (e: unknown) => { prueba.rechazo = e; onError?.(e) }),
  }),
}))

import { buscarPersonal, obtenerComites } from '@/features/organizacion/api/comites.api'
import type { Comites, Integrante, TipoComite } from '@/features/organizacion/api/comites.contract'
import { AnularIntegranteDialog, ComiteDialog, IntegranteDialog, SalidaDialog } from '@/features/organizacion/components/DialogosComites'
import { AvisosComites, RechazoAnulacionIntegrante, SeccionComites } from '@/features/organizacion/components/SeccionComites'
import { calidadesDe, esquemaSalida, FUNCIONES_DE, mensajeComite } from '@/features/organizacion/lib/comites'
import { ConsejosPage } from '@/features/organizacion/pages/ConsejosPage'
import { ApiError, apiClient } from '@/shared/api'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { fechaEcuador } from '@/shared/lib'

const HOY = fechaEcuador()
const BASE = '/api/v1/organizacion/gobierno'
const ANA: Integrante = {
  idIntegrante: 21, idComite: 1, nombre: 'Ana Prueba', esPersonal: false, funcion: 'VocalAdministracion', calidad: 'Titular', idTitular: null,
  puesto: 'Presidente', conVoto: true, desde: '2026-01-05', hasta: '2027-01-05', fechaCese: null, estado: 'Vigente', version: 4,
}
const LUIS: Integrante = { ...ANA, idIntegrante: 22, nombre: null, esPersonal: true, funcion: 'AuditorInterno', puesto: null, conVoto: false, hasta: null, estado: 'SinCargo' }
const DATOS: Comites = {
  fecha: HOY,
  comites: [
    { idComite: 1, tipo: 'Cumplimiento', nombre: 'Cumplimiento QA', aniosPeriodo: null, incompatibles: [], version: 1 },
    { idComite: 2, tipo: 'Elecciones', nombre: 'Elecciones QA', aniosPeriodo: 2, incompatibles: ['Gerente'], version: 1 },
  ],
  integrantes: [ANA, LUIS],
  avisos: [
    { codigo: 'EMPLEO_NO_COMPROBADO', idComite: 2, idIntegrante: 21, parametros: {} },
    { codigo: 'CODIGO_NUEVO', idComite: 1, idIntegrante: null, parametros: { lista: ['x'] } },
  ],
}

function pintar(nodo: ReactNode, preparar: (c: QueryClient) => void = (c) => c.setQueryData(['organizacion', 'gobierno', 'comites', HOY], DATOS), idioma: 'es' | 'en' = 'es') {
  const client = new QueryClient()
  preparar(client)
  const html = renderToStaticMarkup(<TranslationScope.Provider value={idioma}><QueryClientProvider client={client}>{nodo}</QueryClientProvider></TranslationScope.Provider>)
  client.clear()
  return html
}
const seccion = <SeccionComites fecha={HOY} esAdmin onVerDesde={() => {}} />
const cierre = { onCerrar: () => {}, onGuardado: vi.fn() }
const integrante = <IntegranteDialog comites={DATOS} {...cierre} />
async function enviar(dialogo: ReactNode, valores: Record<string, unknown>) {
  prueba.valores = valores
  pintar(dialogo)
  await prueba.enviar!()
}

beforeEach(() => {
  vi.restoreAllMocks()
  cierre.onGuardado.mockReset()
  Object.assign(prueba, { roles: ['ADMIN'], valores: {}, enviar: null, rechazo: null })
})

describe('sección de comités', () => {
  it('consulta a una fecha y nunca manda la entidad', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: DATOS, status: 200 })
    expect((await obtenerComites('2025-06-30')).integrantes).toHaveLength(2)
    expect(get).toHaveBeenCalledWith(`${BASE}/comites`, { params: { fecha: '2025-06-30' }, signal: undefined })
    get.mockResolvedValue({ data: [{ idUsuario: 5, nombre: 'Eva Prueba' }], status: 200 })
    await buscarPersonal('ev')
    expect(get).toHaveBeenLastCalledWith(`${BASE}/personal`, { params: { q: 'ev' }, signal: undefined })
  })

  it('muestra integrantes, función, voto, estado y nombre no disponible', () => {
    const html = pintar(seccion)
    for (const texto of ['Comités y comisiones', 'Cumplimiento QA', 'Vocal de Administración · Miembro titular · Presidente', 'Auditor interno · Miembro titular · Solo voz', '5 ene 2027', 'Sin el cargo requerido', 'Sin nombre disponible', 'Nuevo comité', 'Añadir integrante']) expect(html).toContain(texto)
    expect(html.match(/aria-label="Registrar salida de [^"]+"/g)).toHaveLength(2)
    expect(html.toLowerCase()).not.toContain('socio')
    const ingles = pintar(seccion, undefined, 'en')
    for (const texto of ['Committees and commissions', 'No vote', 'Principal member', 'Record exit']) expect(ingles).toContain(texto)
  })

  it('un aviso desconocido se muestra con su código y el conocido con su texto', () => {
    const html = pintar(<AvisosComites avisos={DATOS.avisos} comites={DATOS.comites} integrantes={DATOS.integrantes} />)
    expect(html).toContain('Cumplimiento QA: CODIGO_NUEVO')
    expect(html).toContain('Elecciones QA: Ana Prueba: no se pudo comprobar')
  })

  it.each(['SUPERVISOR', 'AUDITOR'])('%s consulta sin botones', (rol) => {
    prueba.roles = [rol]
    const html = pintar(<ConsejosPage />)
    expect(html).toContain('Ana Prueba')
    expect(html).not.toMatch(/Nuevo comité|Añadir integrante|Registrar salida|Anular|Acciones/)
  })

  it('traduce los avisos con el nombre del tipo y de la función', () => {
    const avisos = [
      { codigo: 'COMITE_FALTANTE', idComite: null, idIntegrante: null, parametros: { tipo: 'Educacion' } },
      { codigo: 'COMPOSICION_INCOMPLETA', idComite: 1, idIntegrante: null, parametros: { funcion: 'Riesgos', actual: 0, minimo: 1 } },
      { codigo: 'SIN_CARGO', idComite: 1, idIntegrante: 21, parametros: { funcion: 'VocalAdministracion' } },
    ]
    const html = (idioma: 'es' | 'en') => pintar(<AvisosComites avisos={avisos} comites={DATOS.comites} integrantes={DATOS.integrantes} />, undefined, idioma)
    expect(html('es')).toContain('Falta registrar: Comité de Educación.')
    expect(html('es')).toContain('Cumplimiento QA: Área de riesgos: hay 0 de 1.')
    expect(html('es')).toContain('Ana Prueba ya no ocupa el cargo que exige su función (Vocal de Administración).')
    expect(html('en')).toContain('Not registered yet: Education Committee.')
  })

  it('la reelección en un comité no usa el texto de los consejos', () => {
    const mensaje = 'Ya cumplió dos períodos seguidos: debe pasar un período completo.'
    expect(mensajeComite(new ApiError(mensaje, 409, 'REELECCION_NO_PERMITIDA'))).toBe(mensaje)
  })

  it('una salida sin motivo suficiente no se envía', () => {
    const salida = (motivo: string) => esquemaSalida('2026-01-05').safeParse({ fechaCese: '2026-05-02', motivo }).success
    expect([salida('Renuncia'), salida('Renuncia voluntaria')]).toEqual([false, true])
  })

  it('el fallo de comités conserva su traceId y no tumba «Miembros»', async () => {
    const client = new QueryClient()
    client.setDefaultOptions({ queries: { retryOnMount: false } })
    client.setQueryData(['organizacion', 'gobierno', HOY], { fecha: HOY, organos: [], miembros: [], avisos: [] })
    await client.prefetchQuery({ queryKey: ['organizacion', 'gobierno', 'comites', HOY], queryFn: () => Promise.reject(new ApiError('Falla de comités', 500, 'ERROR', [], 'traza-qa-0101')), retry: false })
    const html = renderToStaticMarkup(<QueryClientProvider client={client}><ConsejosPage /></QueryClientProvider>)
    client.clear()
    expect(html).toContain('No hay miembros en esta fecha.')
    expect(html).toContain('Falla de comités')
    expect(html).toContain('traza-qa-0101')
  })
})

describe('formularios de comités', () => {
  it('crea un comité con sus incompatibles y sin años donde el período es fijo', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: DATOS.comites[0], status: 201 })
    await enviar(<ComiteDialog {...cierre} />, { tipo: 'Educacion', nombre: 'Educación QA', aniosPeriodo: '3', incompatibles: ['Gerente'] })
    await vi.waitFor(() => expect(cierre.onGuardado).toHaveBeenCalledOnce())
    expect(post).toHaveBeenCalledExactlyOnceWith(`${BASE}/comites`, { tipo: 'Educacion', nombre: 'Educación QA', incompatibles: ['Gerente'] })
  })

  it('Elecciones exige los años del período', async () => {
    const post = vi.spyOn(apiClient, 'post')
    await enviar(<ComiteDialog {...cierre} />, { tipo: 'Elecciones', nombre: 'Elecciones QA' })
    expect(post).not.toHaveBeenCalled()
  })

  const comun = { idComite: '1', desde: '2026-03-01', referenciaResolucion: 'RES-QA-1' }
  const fijo = { calidad: 'Titular', desde: '2026-03-01', referenciaResolucion: 'RES-QA-1' }

  it.each([
    ['cliente', { ...comun, funcion: 'VocalAdministracion', origen: 'cliente', idCliente: '15', puesto: 'Presidente' }, { idCliente: 15, funcion: 'VocalAdministracion', puesto: 'Presidente', ...fijo }],
    ['personal', { ...comun, funcion: 'AuditorInterno', origen: 'usuario', idUsuario: '8' }, { idUsuario: 8, funcion: 'AuditorInterno', ...fijo }],
    ['delegado', { ...comun, funcion: 'AuditorInterno', calidad: 'Delegado', idTitular: '22', origen: 'usuario', idUsuario: '9', hasta: '2026-06-30' },
      { idUsuario: 9, funcion: 'AuditorInterno', calidad: 'Delegado', idTitular: 22, desde: '2026-03-01', hasta: '2026-06-30', referenciaResolucion: 'RES-QA-1' }],
  ])('añade %s', async (_caso, valores, cuerpo) => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { integrante: ANA, avisos: [] }, status: 201 })
    await enviar(integrante, valores)
    await vi.waitFor(() => expect(cierre.onGuardado).toHaveBeenCalledExactlyOnceWith({ avisos: [], desde: '2026-03-01' }))
    expect(post).toHaveBeenCalledExactlyOnceWith(`${BASE}/comites/1/integrantes`, cuerpo)
  })

  it('un delegado sin fecha de fin no se envía', async () => {
    const post = vi.spyOn(apiClient, 'post')
    await enviar(integrante, { ...comun, funcion: 'AuditorInterno', calidad: 'Delegado', idTitular: '22', origen: 'usuario', idUsuario: '9' })
    expect(post).not.toHaveBeenCalled()
  })

  it('ofrece solo las funciones y calidades del tipo', () => {
    prueba.valores = { idComite: '2', funcion: 'Socio' }
    const html = pintar(integrante)
    expect([...html.split('id="integrante-funcion"')[1].split('</select>')[0].matchAll(/<option value="(\w+)"/g)].map((m) => m[1])).toEqual(['Socio'])
    expect(html).toContain('<option value="Suplente">')
    expect(html).not.toContain('<option value="Delegado">')
    // Cliente fijo: no se elige tipo de persona
    expect(html).not.toContain('integrante-origen')
    expect(FUNCIONES_DE.Educacion).toEqual(['Vocal'])
    const conDelegado = (Object.keys(FUNCIONES_DE) as TipoComite[]).filter((tipo) => calidadesDe(tipo, 'AuditorInterno').includes('Delegado'))
    expect(conDelegado).toEqual(['Cumplimiento'])
  })

  it('registra la salida con motivo y versión', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { integrante: ANA, avisos: [] }, status: 200 })
    await enviar(<SalidaDialog integrante={ANA} nombre="Ana Prueba" {...cierre} />, { fechaCese: '2026-05-02', motivo: ' Renuncia voluntaria ' })
    await vi.waitFor(() => expect(cierre.onGuardado).toHaveBeenCalledOnce())
    expect(post).toHaveBeenCalledExactlyOnceWith(`${BASE}/integrantes/21/cese`, { fechaCese: '2026-05-02', motivo: 'Renuncia voluntaria', version: 4 })
  })

  it('anula con su motivo; el rechazo vuelve a la sección con su código de soporte', async () => {
    const dialogo = <AnularIntegranteDialog integrante={ANA} nombre="Ana Prueba" {...cierre} />
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { idIntegrante: 21 }, status: 200 })
    await enviar(dialogo, { motivo: 'Se registró por error' })
    await vi.waitFor(() => expect(cierre.onGuardado).toHaveBeenCalledExactlyOnceWith({}))
    expect(post).toHaveBeenCalledExactlyOnceWith(`${BASE}/integrantes/21/anulacion`, { motivo: 'Se registró por error', version: 4 })

    const error = new ApiError('No se puede anular: tiene un suplente.', 409, 'ANULACION_NO_PERMITIDA', [], 'traza-qa-0102')
    post.mockRejectedValue(error)
    cierre.onGuardado.mockReset()
    await enviar(dialogo, { motivo: 'Se registró por error' })
    await vi.waitFor(() => expect(cierre.onGuardado).toHaveBeenCalledExactlyOnceWith({ rechazo: error }))
    const html = pintar(<RechazoAnulacionIntegrante error={error} />)
    expect(html).toContain('No se puede anular: tiene un suplente.')
    expect(html).toContain('traza-qa-0102')
  })

  it('el rechazo del servidor queda dentro con su motivo y código de soporte', async () => {
    vi.spyOn(apiClient, 'post').mockRejectedValue(new ApiError('La persona no es vocal principal vigente.', 422, 'ELEGIBILIDAD', [], 'traza-qa-0103'))
    const valores = { ...comun, funcion: 'VocalAdministracion', origen: 'cliente', idCliente: '15' }
    await enviar(integrante, valores)
    await vi.waitFor(() => expect(prueba.rechazo).not.toBeNull())
    const html = pintar(integrante)
    expect(html).toContain('La persona no es vocal principal vigente.')
    expect(html).toContain('traza-qa-0103')
    expect(cierre.onGuardado).not.toHaveBeenCalled()
  })

  it('todos los campos miden lo mismo, también los buscadores', () => {
    const campos = (valores: Record<string, unknown>) => {
      prueba.valores = valores
      const html = pintar(<><ComiteDialog {...cierre} />{integrante}<SalidaDialog integrante={ANA} nombre="Ana Prueba" {...cierre} /></>)
      return (html.match(/<(?:input|select)\b[^>]*>/g) ?? []).filter((c) => !c.includes('type="checkbox"'))
    }
    const todos = [...campos({ tipo: 'Riesgos', ...comun, funcion: 'Gerente', origen: 'cliente' }), ...campos({ ...comun, funcion: 'AuditorInterno', origen: 'usuario' })]
    for (const id of ['comite-anios', 'integrante-cliente', 'integrante-personal']) expect(todos.some((c) => c.includes(`id="${id}"`))).toBe(true)
    for (const c of todos) expect(c).toMatch(/class="[^"]*\bh-11\b[^"]*\brounded-xl\b[^"]*\btext-base\b/)
  })
})
