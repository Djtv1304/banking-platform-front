import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * Sin DOM: `valores` simula lo escrito en el formulario, `enviar` es el envío del último diálogo pintado y
 * `rechazo` guarda el error de la última escritura para volver a pintar el diálogo con él.
 */
const prueba = vi.hoisted(() => ({
  roles: ['ADMIN'], valores: {} as Record<string, unknown>, enviar: null as null | (() => Promise<void>), rechazo: null as unknown,
}))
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

import type { AvisoGobierno, Gobierno, Miembro } from '@/features/organizacion/api/gobierno.contract'
import { obtenerGobierno } from '@/features/organizacion/api/gobierno.api'
import { AnularDialog, CeseDialog, CeseSecretarioDialog, DesignarDialog, MiembroDialog, OrganoDialog, RegistroDialog } from '@/features/organizacion/components/DialogosGobierno'
import { AvisosGobierno, ConsejosPage, RechazoAnulacion } from '@/features/organizacion/pages/ConsejosPage'
import { ApiError, apiClient } from '@/shared/api'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { SelectorCliente } from '@/features/notificaciones'
import { fechaEcuador } from '@/shared/lib'

const HOY = fechaEcuador()
const ORGANO = { idOrgano: 1, tipo: 'ConsejoAdministracion', nombre: 'Consejo QA', atribuciones: 'Dirigir', modalidadAsamblea: null, principalesEstatuto: 5, aniosPeriodo: 4, estado: 'A', version: 1 } as const
const ANA: Miembro = {
  idMiembro: 7, idDignidad: null, idOrgano: 1, idCliente: 11, nombre: 'Ana Prueba', cargo: 'Vocal', calidad: 'Principal', idPrincipal: null, fechaEleccion: '2026-01-10',
  fechaRegistro: '2026-02-01', vigenteDesde: '2026-02-01', fechaFin: '2030-02-01', fechaCese: null, causaCese: null, estado: 'Vigente', dignidad: 'Presidente', completaPeriodo: false, version: 3,
}
const LUIS: Miembro = { ...ANA, idMiembro: 8, idCliente: 12, nombre: 'Luis Prueba', dignidad: null, fechaRegistro: '2022-01-05', vigenteDesde: '2022-01-05', fechaFin: '2026-01-05', estado: 'EnFuncionesHastaReemplazo' }
const EVA: Miembro = { ...ANA, idMiembro: 9, idCliente: 13, nombre: 'Eva Prueba', dignidad: null, fechaRegistro: null, vigenteDesde: null, fechaFin: null, estado: 'PendienteRegistro' }
const SARA: Miembro = { ...ANA, idMiembro: null, idDignidad: 4, idCliente: 14, nombre: 'Sara Prueba', cargo: 'Secretario', calidad: null, dignidad: 'Secretario', fechaRegistro: null, vigenteDesde: null, fechaFin: null }
const AVISOS: AvisoGobierno[] = [
  { codigo: 'VOCALES_FUERA_DE_RANGO', idOrgano: 1, idMiembro: null, parametros: { actual: 2, minimo: 3, maximo: 7 } },
  { codigo: 'PRINCIPAL_SIN_SUPLENTE', idOrgano: 1, idMiembro: 7, parametros: {} },
  { codigo: 'VACANTE', idOrgano: 1, idMiembro: 99, parametros: { fechaCese: '2026-05-02' } },
  { codigo: 'CODIGO_NUEVO', idOrgano: null, idMiembro: null, parametros: {} },
]
const GOBIERNO: Gobierno = { fecha: HOY, organos: [ORGANO], miembros: [ANA, LUIS, EVA, SARA], avisos: AVISOS }

function pintar(nodo: ReactNode, preparar: (c: QueryClient) => void = (c) => c.setQueryData(['organizacion', 'gobierno', HOY], GOBIERNO), idioma: 'es' | 'en' = 'es') {
  const client = new QueryClient()
  preparar(client)
  const html = renderToStaticMarkup(<TranslationScope.Provider value={idioma}><QueryClientProvider client={client}>{nodo}</QueryClientProvider></TranslationScope.Provider>)
  client.clear()
  return html
}
const BOTONES = /aria-label="(?:Anotar registro|Anular registro|Designar|Registrar cese)|Nuevo órgano|Registrar miembro/

beforeEach(() => {
  vi.restoreAllMocks()
  Object.assign(prueba, { roles: ['ADMIN'], valores: {}, enviar: null, rechazo: null })
})

describe('listado de consejos y representantes', () => {
  it('consulta por fecha y nunca manda la entidad', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: GOBIERNO, status: 200 })
    expect((await obtenerGobierno('2025-06-30')).miembros).toHaveLength(4)
    expect(get).toHaveBeenCalledWith('/api/v1/organizacion/gobierno', { params: { fecha: '2025-06-30' }, signal: undefined })
    get.mockResolvedValue({ data: { ...GOBIERNO, miembros: [{ ...ANA, estado: 'Otro' }] }, status: 200 })
    await expect(obtenerGobierno('2025-06-30')).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it('muestra registro, fin de período, los tres estados y los avisos', () => {
    const html = pintar(<ConsejosPage />)
    for (const texto of ['Vigente', 'En funciones hasta reemplazo', 'Pendiente de registro', 'Vocal · Principal · Presidente', '1 feb 2026', '1 feb 2030', '—']) expect(html).toContain(texto)
    for (const texto of ['Consejo QA: Hay 2 vocales principales; deben ser entre 3 y 7.', 'Consejo QA: Ana Prueba no tiene suplente.', 'Hay un puesto vacante desde el 2 may 2026.', 'CODIGO_NUEVO']) expect(html).toContain(texto)
    expect(html.toLowerCase()).not.toContain('socio')
  })

  it('está en inglés', () => {
    const html = pintar(<ConsejosPage />, undefined, 'en')
    for (const texto of ['Councils and representatives', 'In office until replaced', 'Record departure', 'Ana Prueba has no alternate.']) expect(html).toContain(texto)
  })

  it('«Anotar registro» aparece solo sin fecha y «Designar» solo donde hay puesto', () => {
    const html = pintar(<ConsejosPage />)
    expect(html.match(/aria-label="Anotar registro de [^"]+"/g)).toEqual(['aria-label="Anotar registro de Eva Prueba"'])
    expect(html.match(/aria-label="Designar a [^"]+"/g)).toEqual(['aria-label="Designar a Ana Prueba"', 'aria-label="Designar a Luis Prueba"'])
    expect(html.match(/aria-label="Registrar cese de [^"]+"/g)).toHaveLength(4)
  })

  it('quien asume sin registro ante la SEPS está vigente y admite anotarlo sin cambiar su período', () => {
    const asume: Miembro = { ...ANA, idMiembro: 10, nombre: 'Iris Prueba', dignidad: null, fechaEleccion: null, fechaRegistro: null, vigenteDesde: '2026-05-02', completaPeriodo: true }
    const html = pintar(<ConsejosPage />, (c) => c.setQueryData(['organizacion', 'gobierno', HOY], { ...GOBIERNO, miembros: [asume], avisos: [] }))
    expect(html).toMatch(/—.*1 feb 2030.*Vigente/)
    expect(html).not.toContain('Pendiente de registro')
    for (const accion of ['Anotar registro de', 'Designar a', 'Registrar cese de']) expect(html).toContain(`aria-label="${accion} Iris Prueba"`)
    const cierre = { onCerrar: () => {}, onGuardado: () => {} }
    expect(pintar(<RegistroDialog miembro={asume} idMiembro={10} {...cierre} />)).toContain('no cambia su período')
    expect(pintar(<RegistroDialog miembro={EVA} idMiembro={9} {...cierre} />)).toContain('El período empieza en la fecha de registro')
  })

  it('el exceso de reelección distingue el puesto del cargo de vocal', () => {
    const avisos = [{ periodos: 3 }, { periodos: 3, dignidad: 'Presidente' }].map((parametros) => ({ codigo: 'REELECCION_EXCEDIDA', idOrgano: 1, idMiembro: 7, parametros: parametros as AvisoGobierno['parametros'] }))
    const dibujar = (idioma: 'es' | 'en') => pintar(<AvisosGobierno avisos={avisos} organos={[ORGANO]} miembros={[ANA]} />, undefined, idioma)
    expect(dibujar('es')).toContain('Ana Prueba suma 3 períodos seguidos en los consejos; el máximo es dos.')
    expect(dibujar('es')).toContain('Ana Prueba suma 3 períodos seguidos como Presidente; el máximo es dos.')
    expect(dibujar('en')).toContain('3 consecutive terms as President')
  })

  it('«Anular» sale en vigentes, pendientes y cesados, nunca en el secretario que no es vocal', () => {
    const cesada: Miembro = { ...ANA, idMiembro: 11, nombre: 'Olga Prueba', dignidad: null, fechaCese: '2026-05-02', causaCese: 'Renuncia' }
    const html = pintar(<ConsejosPage />, (c) => c.setQueryData(['organizacion', 'gobierno', HOY], { ...GOBIERNO, miembros: [ANA, LUIS, EVA, cesada, SARA] }))
    expect(html.match(/aria-label="Anular registro de [^"]+"/g)).toEqual(['Ana', 'Luis', 'Eva', 'Olga'].map((nombre) => `aria-label="Anular registro de ${nombre} Prueba"`))
    expect(html).not.toContain('aria-label="Registrar cese de Olga Prueba"')
  })

  it.each(['SUPERVISOR', 'AUDITOR'])('%s consulta sin acciones', (rol) => {
    prueba.roles = [rol]
    const html = pintar(<ConsejosPage />)
    expect(html).toContain('Ana Prueba')
    expect(html).not.toMatch(BOTONES)
    expect(html).not.toContain('Acciones')
  })

  it('muestra carga, vacío y error con su código de soporte', async () => {
    expect(pintar(<ConsejosPage />, () => {})).toContain('aria-busy="true"')
    expect(pintar(<ConsejosPage />, (c) => c.setQueryData(['organizacion', 'gobierno', HOY], { ...GOBIERNO, miembros: [], avisos: [] }))).toContain('No hay miembros en esta fecha.')
    const client = new QueryClient()
    // Un error ya guardado: sin esto, montar la consulta la volvería a poner en carga
    client.setDefaultOptions({ queries: { retryOnMount: false } })
    await client.prefetchQuery({ queryKey: ['organizacion', 'gobierno', HOY], queryFn: () => Promise.reject(new ApiError('Falla de prueba', 500, 'ERROR', [], 'traza-qa-0001')), retry: false })
    const html = renderToStaticMarkup(<QueryClientProvider client={client}><ConsejosPage /></QueryClientProvider>)
    client.clear()
    expect(html).toContain('Falla de prueba')
    expect(html).toContain('traza-qa-0001')
  })

  it('un nombre con HTML se muestra como texto', () => {
    const html = pintar(<AvisosGobierno avisos={[]} asume={{ ...ANA, nombre: '<img src=x>' }} organos={[]} miembros={[]} />)
    expect(html).toContain('&lt;img src=x&gt; asume el cargo hasta el 1 feb 2030.')
  })
})

describe('anulación', () => {
  const guardado = vi.fn()
  const dialogo = <AnularDialog miembro={ANA} idMiembro={7} onCerrar={() => {}} onGuardado={guardado} />
  const MOTIVO = 'Se registró a otra persona'
  beforeEach(() => { guardado.mockReset() })
  const enviar = async (motivo: string) => {
    prueba.valores = { motivo }
    pintar(dialogo)
    await prueba.enviar!()
  }

  it.each([
    ['es', ['Anular registro', 'El registro de Ana Prueba deja de contar', 'No se puede deshacer y queda en la bitácora.', 'Motivo']],
    ['en', ['Void record', 'This cannot be undone and is kept in the audit log.', 'Reason']],
  ] as const)('explica en %s qué pasa antes de confirmar', (idioma, textos) => {
    const html = pintar(dialogo, undefined, idioma).replaceAll('&#x27;', "'")
    for (const texto of textos) expect(html).toContain(texto)
    expect(html).toContain('maxLength="300"')
  })

  it.each([[true, true], [false, false], [undefined, false]])('con asumio=%s, avisar que el titular vuelve: %s', async (asumio, avisa) => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { ...GOBIERNO, miembros: [{ ...ANA, asumio }] }, status: 200 })
    const [miembro] = (await obtenerGobierno(HOY)).miembros
    const ventana = <AnularDialog miembro={miembro} idMiembro={7} onCerrar={() => {}} onGuardado={guardado} />
    for (const [idioma, texto] of [
      ['es', 'queda en la bitácora. Quien dejó el cargo vuelve a su puesto y esta persona vuelve a ser suplente.'],
      ['en', 'audit log. The person who left office returns to their position and this person becomes an alternate again.'],
    ] as const) expect(pintar(ventana, undefined, idioma).includes(texto)).toBe(avisa)
  })

  it.each([['', 0], ['   nueve 12   ', 0], ['x'.repeat(301), 0], ['x'.repeat(10), 1], ['x'.repeat(300), 1]])('motivo %j: %i envíos', async (motivo, envios) => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { idMiembro: 7, avisos: [] }, status: 200 })
    await enviar(motivo)
    expect(post).toHaveBeenCalledTimes(envios)
  })

  it('envía el motivo recortado con su versión y entrega los avisos', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { idMiembro: 7, avisos: [AVISOS[0]] }, status: 200 })
    await enviar(`  ${MOTIVO}  `)
    await vi.waitFor(() => expect(guardado).toHaveBeenCalledExactlyOnceWith({ avisos: [AVISOS[0]] }))
    expect(post).toHaveBeenCalledExactlyOnceWith('/api/v1/organizacion/gobierno/miembros/7/anulacion', { motivo: MOTIVO, version: 3 })
  })

  it.each([
    ['ANULACION_NO_PERMITIDA', 'Otro registro lo tiene como principal o como reemplazado: anule antes ese registro.', 'anule antes ese registro.', 'void that record first.'],
    ['ANULACION_NO_PERMITIDA', 'Ocupa un puesto en el consejo: designe antes a otra persona.', 'designe antes a otra persona.', 'appoint someone else first.'],
    ['ANULACION_NO_PERMITIDA', 'Al reabrir el período anterior se cruzaría con otro registro.', 'se cruzaría con otro registro.', 'would overlap with another record.'],
    ['ANULACION_NO_PERMITIDA', 'Un motivo nuevo', 'Un motivo nuevo', 'Un motivo nuevo'],
    ['REGISTRO_CAMBIADO', 'x', 'Otra persona cambió este registro. Revisa los datos actuales', 'Someone else changed this record. Review the current data'],
  ])('el rechazo %s «%s» se explica con su código de soporte', async (codigo, mensaje, es, en) => {
    const error = new ApiError(mensaje, 409, codigo, [], 'traza-qa-0003')
    vi.spyOn(apiClient, 'post').mockRejectedValue(error)
    await enviar(MOTIVO)
    await vi.waitFor(() => expect(guardado).toHaveBeenCalledExactlyOnceWith({ rechazo: error }))
    for (const [idioma, texto] of [['es', es], ['en', en]] as const) {
      const html = pintar(<RechazoAnulacion error={error} />, undefined, idioma)
      expect(html).toContain(texto)
      expect(html).toContain('traza-qa-0003')
    }
    expect(pintar(<RechazoAnulacion />)).toBe('')
  })
})

describe('formularios', () => {
  const guardado = vi.fn()
  const cierre = { onCerrar: () => {}, onGuardado: guardado }
  const respuesta = { miembro: ANA, avisos: [] }
  const BASE = '/api/v1/organizacion/gobierno'
  const formularios: [string, ReactNode, Record<string, unknown>, unknown, string, unknown][] = [
    ['Nuevo órgano', <OrganoDialog {...cierre} />,
      { tipo: 'AsambleaGeneral', nombre: 'Asamblea QA', atribuciones: 'Elegir', modalidadAsamblea: 'Socios', principalesEstatuto: '30', aniosPeriodo: '4' }, ORGANO,
      `${BASE}/organos`, { tipo: 'AsambleaGeneral', nombre: 'Asamblea QA', atribuciones: 'Elegir', modalidadAsamblea: 'Socios', principalesEstatuto: 30, aniosPeriodo: 4 }],
    ['Registrar miembro', <MiembroDialog gobierno={GOBIERNO} {...cierre} />,
      { idOrgano: '1', cargo: 'Vocal', idCliente: '15', fechaRegistro: '2020-01-01', esHistorico: true, fechaFin: '2024-01-01', completaPeriodo: true }, respuesta,
      `${BASE}/miembros`, { idOrgano: 1, cargo: 'Vocal', idCliente: 15, calidad: 'Principal', idPrincipal: null, fechaEleccion: null, fechaRegistro: '2020-01-01', idMiembroOrigen: null, completaPeriodo: true, referenciaActa: null, esHistorico: true, fechaFin: '2024-01-01', fechaCese: null }],
    ['Registrar presidencia anterior', <MiembroDialog gobierno={GOBIERNO} {...cierre} />,
      { idOrgano: '1', cargo: 'Vocal', idCliente: '15', fechaRegistro: '2020-01-01', esHistorico: true, fechaFin: '2024-01-01', dignidad: 'Presidente', referenciaResolucion: 'RES-QA-2' }, respuesta,
      `${BASE}/miembros`, { idOrgano: 1, cargo: 'Vocal', idCliente: 15, calidad: 'Principal', idPrincipal: null, fechaEleccion: null, fechaRegistro: '2020-01-01', idMiembroOrigen: null, completaPeriodo: false, referenciaActa: null, esHistorico: true, fechaFin: '2024-01-01', fechaCese: null, dignidad: 'Presidente', referenciaResolucion: 'RES-QA-2' }],
    ['Anotar registro', <RegistroDialog miembro={EVA} idMiembro={9} {...cierre} />, { fechaRegistro: '2026-02-10' }, respuesta,
      `${BASE}/miembros/9/registro`, { fechaRegistro: '2026-02-10', version: 3 }],
    ['Designar', <DesignarDialog miembro={ANA} idMiembro={7} puestos={['Presidente']} {...cierre} />,
      { dignidad: 'Presidente', desde: '2026-03-01', referenciaResolucion: 'RES-QA-1', fechaCapacitacion: '2026-01-15' }, respuesta,
      `${BASE}/miembros/7/dignidades`, { dignidad: 'Presidente', desde: '2026-03-01', referenciaResolucion: 'RES-QA-1', fechaCapacitacion: '2026-01-15', version: 3 }],
    ['Registrar cese', <CeseDialog miembro={ANA} idMiembro={7} {...cierre} />, { fechaCese: '2026-05-02', causa: 'Renuncia' }, { cesado: ANA, asume: LUIS, avisos: [] },
      `${BASE}/miembros/7/cese`, { fechaCese: '2026-05-02', causa: 'Renuncia', detalle: null, version: 3 }],
    ['Cese del secretario', <CeseSecretarioDialog miembro={SARA} idDignidad={4} {...cierre} />, { hasta: '2026-05-02' }, respuesta,
      `${BASE}/dignidades/4/cese`, { hasta: '2026-05-02', version: 3 }],
  ]
  beforeEach(() => { guardado.mockReset() })

  it.each(formularios)('%s: envía lo escrito y avisa que guardó', async (_nombre, dialogo, valores, data, url, cuerpo) => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data, status: 201 })
    prueba.valores = valores
    pintar(dialogo)
    await prueba.enviar!()
    await vi.waitFor(() => expect(guardado).toHaveBeenCalledOnce())
    expect(post).toHaveBeenCalledExactlyOnceWith(url, cuerpo)
  })

  it.each(formularios)('%s: sin completar no llama al servidor', async (_nombre, dialogo) => {
    const post = vi.spyOn(apiClient, 'post')
    prueba.valores = { fechaCese: '', hasta: '' }
    pintar(dialogo)
    await prueba.enviar!()
    expect(post).not.toHaveBeenCalled()
    expect(guardado).not.toHaveBeenCalled()
  })

  it.each(formularios.flatMap(([nombre, dialogo, valores]) => [
    [nombre, 'REGISTRO_CAMBIADO', 'Otra persona cambió este registro.', dialogo, valores] as const,
    [nombre, 'REELECCION_NO_PERMITIDA', nombre === 'Designar' ? 'Ese puesto admite una sola reelección seguida.' : 'La persona ya cumplió dos períodos seguidos', dialogo, valores] as const,
  ]))('%s: el rechazo %s se explica dentro, con su código de soporte', async (_nombre, codigo, texto, dialogo, valores) => {
    vi.spyOn(apiClient, 'post').mockRejectedValue(new ApiError('Rechazo', 409, codigo, [], 'traza-qa-0002'))
    prueba.valores = valores
    pintar(dialogo)
    await prueba.enviar!()
    await vi.waitFor(() => expect(prueba.rechazo).not.toBeNull())
    const html = pintar(dialogo)
    expect(html).toContain(texto)
    expect(html).toContain('traza-qa-0002')
    expect(guardado).not.toHaveBeenCalled()
  })

  it.each(formularios.filter(([nombre]) => ['Registrar miembro', 'Anotar registro'].includes(nombre)))('%s: sin el aporte mínimo dice cuánto exige y cuánto tiene', async (_nombre, dialogo, valores) => {
    const detalle = 'Requiere USD 100.00 en aportes y tiene USD 40.00.'
    vi.spyOn(apiClient, 'post').mockRejectedValue(new ApiError('Rechazo', 422, 'REQUISITO_APORTES_NO_CUMPLIDO', [], undefined, [detalle]))
    prueba.valores = valores
    pintar(dialogo)
    await prueba.enviar!()
    await vi.waitFor(() => expect(prueba.rechazo).not.toBeNull())
    expect(pintar(dialogo)).toContain(`El cliente no tiene el aporte mínimo para ocupar un cargo. ${detalle}`)
    expect(guardado).not.toHaveBeenCalled()
  })

  it('«Puesto» sale solo en un período anterior de vocal principal, y «Resolución» al elegirlo', () => {
    const campos = (valores: Record<string, unknown>) => {
      prueba.valores = { idOrgano: '1', cargo: 'Vocal', esHistorico: true, ...valores }
      const html = pintar(<MiembroDialog gobierno={GOBIERNO} {...cierre} />)
      return [html.includes('Puesto (opcional)'), html.includes('Resolución')]
    }
    expect(campos({})).toEqual([true, false])
    expect(campos({ dignidad: 'Presidente' })).toEqual([true, true])
    expect(campos({ dignidad: 'Presidente', esHistorico: false })).toEqual([false, false])
    expect(campos({ dignidad: 'Presidente', calidad: 'Suplente' })).toEqual([false, false])
    expect(campos({ cargo: 'Secretario', esHistorico: false })).toEqual([false, true])
  })

  it('ofrece reemplazar a quien sigue en funciones y a quien dejó la vacante', () => {
    prueba.valores = { idOrgano: '1', cargo: 'Vocal' }
    const html = pintar(<MiembroDialog gobierno={GOBIERNO} {...cierre} />, (c) =>
      c.setQueryData(['organizacion', 'gobierno', '2026-05-01'], { ...GOBIERNO, miembros: [{ ...ANA, idMiembro: 99, nombre: 'Rosa Prueba', fechaCese: '2026-05-02' }] }))
    expect(html).toContain('<option value="99">Rosa Prueba</option>')
    expect(html).toContain('<option value="8">Luis Prueba</option>')
    expect(html).not.toContain('<option value="7">')
  })

  it.each(['éxito', 'rechazo'])('tras un %s se relee el listado', async (caso) => {
    const { useEscrituraGobierno } = await vi.importActual<typeof import('@/features/organizacion/hooks/useGobierno')>('@/features/organizacion/hooks/useGobierno')
    const client = new QueryClient()
    const releer = vi.spyOn(client, 'invalidateQueries')
    let escribir: () => Promise<unknown> = () => Promise.reject(new Error('sin montar'))
    const Sonda = () => {
      const escritura = useEscrituraGobierno(() => caso === 'éxito' ? Promise.resolve(1) : Promise.reject(new ApiError('Rechazo', 409, 'REGISTRO_CAMBIADO')))
      escribir = () => escritura.mutateAsync(undefined)
      return null
    }
    renderToStaticMarkup(<QueryClientProvider client={client}><Sonda /></QueryClientProvider>)
    await escribir().catch(() => {})
    expect(releer).toHaveBeenCalledExactlyOnceWith({ queryKey: ['organizacion', 'gobierno'] })
  })
})

it('todos los campos de una línea miden lo mismo, también el buscador de clientes', () => {
  const cierre = { onCerrar: () => {}, onGuardado: () => {} }
  const html = pintar(<><OrganoDialog {...cierre} /><MiembroDialog gobierno={GOBIERNO} {...cierre} /></>)
  const campos = (html.match(/<(?:input|select)\b[^>]*>/g) ?? []).filter((c) => !c.includes('type="checkbox"'))
  expect(campos.some((c) => c.includes('id="miembro-cliente"'))).toBe(true)
  for (const c of campos) expect(c).toMatch(/class="[^"]*\bh-11\b[^"]*\brounded-xl\b[^"]*\btext-base\b/)
  // Las pantallas de Avisos conservan su tamaño
  expect(pintar(<SelectorCliente id="aviso" onChange={() => {}} />)).toMatch(/class="h-8 /)
})
