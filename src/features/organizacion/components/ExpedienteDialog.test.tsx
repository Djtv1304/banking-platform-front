import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider, QueryObserver } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/features/auth', async (original) => (await import('@/features/organizacion/gobierno.test-utils')).simularSesion(original))
vi.mock('@/shared/ui/dialog', async (original) => (await import('@/features/organizacion/gobierno.test-utils')).simularDialogo(original))
vi.mock('react-hook-form', async (original) => (await import('@/features/organizacion/gobierno.test-utils')).simularFormulario(original))
vi.mock('@/features/organizacion/hooks/useGobierno', async (original) => (await import('@/features/organizacion/gobierno.test-utils')).simularEscritura(original))
// Sin DOM no hay clics: se guarda lo que cada botón y la confirmación harían
const pulsar = vi.hoisted(() => ({ botones: new Map<string, () => void>(), confirmar: null as null | ((motivo: string) => void), descargar: vi.fn() }))
vi.mock('@/shared/ui/button', async (original) => ({
  ...(await original<object>()),
  Button: ({ children, onClick, 'aria-label': nombre }: { children?: ReactNode; onClick?: () => void; 'aria-label'?: string }) => {
    if (nombre && onClick) pulsar.botones.set(nombre, onClick)
    return <button type="button" aria-label={nombre}>{children}</button>
  },
}))
vi.mock('@/shared/ui/dialogo-confirmacion', () => ({ DialogoConfirmacion: ({ onConfirmar }: { onConfirmar: (motivo: string) => void }) => { pulsar.confirmar = onConfirmar; return null } }))
vi.mock('@/shared/lib/descarga', () => ({ descargarArchivo: pulsar.descargar }))

import { anularDocumento, anularParentesco, leerDocumento, obtenerExpediente, obtenerImpedimentos } from '@/features/organizacion/api/expediente.api'
import type { Expediente } from '@/features/organizacion/api/expediente.contract'
import type { Comites } from '@/features/organizacion/api/comites.contract'
import type { Gobierno } from '@/features/organizacion/api/gobierno.contract'
import { IntegranteDialog } from '@/features/organizacion/components/DialogosComites'
import { MiembroDialog, OrganoDialog } from '@/features/organizacion/components/DialogosGobierno'
import { PreguntasImpedimentos } from '@/features/organizacion/components/PreguntasImpedimentos'
import { AnulacionDeFila, ExpedienteDialog, NuevaDeclaracion, Resumen, NuevoParentesco, SubirDocumento } from '@/features/organizacion/components/ExpedienteDialog'
import { MAX_BYTES_DOCUMENTO, revisarRespuestas } from '@/features/organizacion/lib/expediente'
import { AvisosGobierno } from '@/features/organizacion/pages/ConsejosPage'
import { AvisosComites } from '@/features/organizacion/components/SeccionComites'
import { pintarCon, prueba, reiniciar } from '@/features/organizacion/gobierno.test-utils'
import { ApiError, apiClient } from '@/shared/api'
import { fechaEcuador } from '@/shared/lib'

const HOY = fechaEcuador()
const BASE = '/api/v1/organizacion/gobierno'
const EXPEDIENTE: Expediente = {
  completo: false,
  faltantes: [{ codigo: 'FALTA_QA', detalle: 'Falta la ficha.' }, { codigo: 'CODIGO_NUEVO' }],
  noComprobado: ['MORA_COOPERATIVA'],
  documentos: [{ idDocumento: 31, clase: 'Capacitacion', nombre: 'curso.pdf', tamanoBytes: 10, fecha: '2026-03-01', horas: 40, version: 2 }],
  declaracion: { fecha: '2026-03-02', motivo: 'Alta', impedimentos: [{ codigo: 'CondenaPendiente', declarado: false }] },
  parentescos: [{ idParentesco: 41, persona: 'Luis Prueba', vinculo: 'Afinidad', grado: 2, version: 1 }],
  codigosImpedimento: ['CondenaPendiente', 'SancionSeps'],
  clasesDocumento: ['Capacitacion', 'Titulo', 'ClaseNueva'],
}
const MIEMBRO = {
  idDignidad: null, idOrgano: 1, calidad: 'Principal', idPrincipal: null, fechaEleccion: '2026-01-10', fechaRegistro: null, vigenteDesde: null, fechaFin: null, fechaCese: null,
  causaCese: null, estado: 'PendienteRegistro', dignidad: null, completaPeriodo: false, version: 1, cargo: 'Vocal',
} as const
const GOBIERNO: Gobierno = {
  fecha: HOY, avisos: [],
  organos: [{ idOrgano: 1, tipo: 'ConsejoAdministracion', nombre: 'Consejo QA', atribuciones: 'Dirigir', modalidadAsamblea: null, principalesEstatuto: 5, aniosPeriodo: 4, estado: 'A', version: 1 }],
  miembros: [{ ...MIEMBRO, idMiembro: 7, idCliente: 11, nombre: 'Ana Prueba' }, { ...MIEMBRO, idMiembro: 8, idCliente: 12, nombre: 'Luis Prueba' }],
}
const COMITES: Comites = { fecha: HOY, comites: [{ idComite: 1, tipo: 'Cumplimiento', nombre: 'Cumplimiento QA', aniosPeriodo: null, incompatibles: [], version: 1 }], integrantes: [], avisos: [] }
const CODIGOS = ['CondenaPendiente', 'SancionSeps']

function pintar(nodo: ReactNode, idioma: 'es' | 'en' = 'es') {
  return pintarCon(nodo, (c: QueryClient) => {
    c.setQueryData(['organizacion', 'gobierno', HOY], GOBIERNO)
    c.setQueryData(['organizacion', 'gobierno', 'comites', HOY], COMITES)
    c.setQueryData(['organizacion', 'gobierno', 'expediente', 'miembros', 7], EXPEDIENTE)
    c.setQueryData(['organizacion', 'impedimentos', 'Vocal', ''], CODIGOS)
    c.setQueryData(['organizacion', 'impedimentos', '', 'Cumplimiento'], ['ConflictoInteres'])
  }, idioma)
}
async function enviar(nodo: ReactNode, valores: Record<string, unknown>) {
  prueba.valores = valores
  pintar(nodo)
  await prueba.enviar!()
}
const dialogo = (esAdmin: boolean) => <ExpedienteDialog tipo="miembros" id={7} nombre="Ana Prueba" esAdmin={esAdmin} onCerrar={() => {}} />
const respuesta = (declarado: 'si' | 'no', fechaHecho = '', gravedad = '') => ({ declarado, fechaHecho, gravedad })

beforeEach(() => {
  vi.restoreAllMocks()
  reiniciar()
})

describe('expediente', () => {
  it('muestra lo que falta, lo no comprobado y los tres apartados', () => {
    const html = pintar(dialogo(true))
    for (const texto of ['Expediente de Ana Prueba', 'Al expediente le falta:', 'Falta la ficha.', 'Dato sin descripción (CODIGO_NUEVO)', 'No se pudo comprobar: si tiene cuotas atrasadas en la cooperativa', 'curso.pdf', '40 horas', 'Última declaración: 2 mar 2026', 'Luis Prueba', 'Grado 2', 'ClaseNueva', 'Subir documento', 'Guardar declaración', 'Añadir parentesco', 'Anular curso.pdf']) expect(html).toContain(texto)
    expect(html.toLowerCase()).not.toContain('socio')
    const ingles = pintar(dialogo(true), 'en')
    for (const texto of ['File of Ana Prueba', 'Upload document', 'Family ties']) expect(ingles).toContain(texto)
  })

  it('quien solo audita mira y descarga, sin editar', () => {
    const html = pintar(dialogo(false))
    expect(html).toContain('aria-label="Descargar curso.pdf"')
    expect(html).not.toMatch(/<form|<input|<select|Anular|Subir documento|Guardar declaración|Añadir parentesco/)
  })

  it('lee, descarga y anula en las rutas del contrato', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: EXPEDIENTE, status: 200 })
    await obtenerExpediente('integrantes', 3)
    expect(get).toHaveBeenLastCalledWith(`${BASE}/integrantes/3/expediente`, { signal: undefined })
    get.mockResolvedValue({ data: ['ConflictoInteres'], status: 200 })
    await obtenerImpedimentos({ tipoComite: 'Riesgos' })
    expect(get).toHaveBeenLastCalledWith(`${BASE}/impedimentos`, { params: { tipoComite: 'Riesgos' }, signal: undefined })
    get.mockResolvedValue({ data: new Blob(['x']), status: 200 })
    await leerDocumento(31)
    expect(get).toHaveBeenLastCalledWith(`${BASE}/documentos/31/contenido`, { responseType: 'blob' })
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: {}, status: 200 })
    const cuerpo = { motivo: 'Se registró por error', version: 2 }
    await anularDocumento(31, cuerpo)
    await anularParentesco(41, cuerpo)
    expect(post.mock.calls).toEqual([[`${BASE}/documentos/31/anulacion`, cuerpo], [`${BASE}/parentescos/41/anulacion`, cuerpo]])
  })
})

describe('textos por código', () => {
  const resumen = (faltantes: Expediente['faltantes'], noComprobado: string[] = [], idioma: 'es' | 'en' = 'es') => pintar(<Resumen expediente={{ ...EXPEDIENTE, faltantes, noComprobado }} />, idioma)

  it('traduce lo que falta por código y deja el detalle como respaldo', () => {
    const faltan = [{ codigo: 'DECLARACION_PENDIENTE', detalle: 'x' }, { codigo: 'DOCUMENTO_FALTANTE', detalle: 'ficha' }, { codigo: 'CODIGO_NUEVO', detalle: 'Texto del servidor' }]
    const html = resumen(faltan, ['PERSONAL_COOPERATIVA', 'SEGMENTO_NO_REGISTRADO', 'OTRA'])
    for (const texto of ['La declaración de impedimentos.', 'Un documento: ficha.', 'Texto del servidor', 'si trabaja en la cooperativa, el segmento de la cooperativa, Dato sin descripción (OTRA)']) expect(html).toContain(texto)
    expect(resumen(faltan, [], 'en')).toContain('The disqualification statement.')
  })

  it('los avisos nuevos tienen texto en miembros y comités', () => {
    const codigos = ['PARENTESCO_SIN_AUTORIZACION', 'PARENTESCO_SIN_REGISTRAR', 'PERSONAL_NO_COMPROBADO', 'MORA_NO_COMPROBADA', 'IMPEDIMENTO_SOBREVINIENTE', 'IMPEDIMENTO_NO_COMPROBADO']
    const miembros = pintar(<AvisosGobierno avisos={codigos.map((codigo) => ({ codigo, idOrgano: null, idMiembro: 7, parametros: {} }))} organos={[]} miembros={GOBIERNO.miembros} />)
    const comites = pintar(<AvisosComites avisos={codigos.map((codigo) => ({ codigo, idComite: null, idIntegrante: null, parametros: {} }))} comites={[]} integrantes={[]} />)
    for (const html of [miembros, comites]) {
      for (const texto of ['un parentesco', 'si trabaja en la cooperativa', 'cuotas atrasadas', 'tiene ahora un impedimento']) expect(html).toContain(texto)
      for (const codigo of codigos) expect(html).not.toContain(codigo)
    }
  })
})

describe('clics y caché', () => {
  it('«Descargar» pide el contenido y lo guarda con su nombre', async () => {
    const blob = new Blob(['x'])
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: blob, status: 200 })
    pintar(dialogo(false))
    pulsar.botones.get('Descargar curso.pdf')!()
    await vi.waitFor(() => expect(pulsar.descargar).toHaveBeenCalledExactlyOnceWith('curso.pdf', blob))
    expect(get).toHaveBeenCalledWith(`${BASE}/documentos/31/contenido`, { responseType: 'blob' })
  })

  it('confirmar la anulación envía motivo y versión; el rechazo vuelve a la fila', async () => {
    const [onCerrar, onRechazo] = [vi.fn(), vi.fn()]
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: {}, status: 200 })
    const nodo = <AnulacionDeFila etiqueta="curso.pdf" version={2} anular={(body) => anularDocumento(31, body)} onCerrar={onCerrar} onRechazo={onRechazo} />
    pintar(nodo)
    pulsar.confirmar!('Se subió por error')
    await vi.waitFor(() => expect(onCerrar).toHaveBeenCalledOnce())
    expect(post).toHaveBeenCalledExactlyOnceWith(`${BASE}/documentos/31/anulacion`, { motivo: 'Se subió por error', version: 2 })
    expect(onRechazo).not.toHaveBeenCalled()
    const error = new ApiError('No se pudo anular.', 409, 'REGISTRO_CAMBIADO')
    post.mockRejectedValue(error)
    pulsar.confirmar!('Se subió por error')
    await vi.waitFor(() => expect(onRechazo).toHaveBeenCalledExactlyOnceWith(error))
  })

  it('al cerrar no queda el expediente en la caché', async () => {
    const client = new QueryClient()
    renderToStaticMarkup(<QueryClientProvider client={client}>{dialogo(false)}</QueryClientProvider>)
    const queryKey = ['organizacion', 'gobierno', 'expediente', 'miembros', 7]
    const { options } = client.getQueryCache().find({ queryKey })!
    client.setQueryData(queryKey, EXPEDIENTE)
    new QueryObserver(client, { ...options, queryKey, enabled: false }).subscribe(() => {})()
    await vi.waitFor(() => expect(client.getQueryData(queryKey)).toBeUndefined())
  })

  it('ni las respuestas enviadas en la caché de escrituras', async () => {
    const real = await vi.importActual<typeof import('@/features/organizacion/hooks/useGobierno')>('@/features/organizacion/hooks/useGobierno')
    const client = new QueryClient()
    let enviar = async () => {}
    const Sonda = () => {
      const escritura = real.useEscrituraGobierno(async (v: string) => v, 0)
      // `reset` suelta la escritura, como al cerrar la ventana
      enviar = async () => { await escritura.mutateAsync('respuestas'); escritura.reset() }
      return null
    }
    renderToStaticMarkup(<QueryClientProvider client={client}><Sonda /></QueryClientProvider>)
    await enviar()
    await vi.waitFor(() => expect(client.getMutationCache().getAll()).toHaveLength(0))
  })
})

describe('subir un documento', () => {
  const nodo = <SubirDocumento tipo="miembros" id={7} clases={EXPEDIENTE.clasesDocumento} />
  const archivo = (tipo = 'application/pdf', bytes = 4) => new File([new Uint8Array(bytes)], 'curso.pdf', { type: tipo })
  const subida = () => vi.spyOn(apiClient, 'postForm').mockResolvedValue({ data: {}, status: 201 })

  it.each([
    ['Capacitacion', { horas: '40', nivel: 'Cuarto', afin: true }, { horas: '40' }],
    ['Titulo', { horas: '40', nivel: 'Cuarto', afin: true }, { nivel: 'Cuarto', afin: 'true' }],
  ])('envía %s solo con sus datos', async (clase, valores, extra) => {
    const post = subida()
    await enviar(nodo, { clase, fecha: '2026-03-01', archivo: archivo(), ...valores })
    await vi.waitFor(() => expect(post).toHaveBeenCalledOnce())
    expect(post.mock.calls[0][0]).toBe(`${BASE}/miembros/7/documentos`)
    const { archivo: enviado, ...campos } = Object.fromEntries(post.mock.calls[0][1] as FormData)
    expect(enviado).toBeInstanceOf(Blob)
    expect(campos).toEqual({ clase, fecha: '2026-03-01', ...extra })
  })

  it.each([
    ['grande', { archivo: archivo('application/pdf', MAX_BYTES_DOCUMENTO + 1) }],
    ['de otro tipo', { archivo: archivo('text/plain') }],
    ['sin archivo', {}],
    ['sin horas', { archivo: archivo(), horas: '' }],
    ['con más de 2000 horas', { archivo: archivo(), horas: '2001' }],
  ])('no envía un archivo %s', async (_caso, valores) => {
    const post = subida()
    await enviar(nodo, { clase: 'Capacitacion', fecha: '2026-03-01', horas: '40', ...valores })
    expect(post).not.toHaveBeenCalled()
  })

  it('las horas y el nivel aparecen solo en su clase', () => {
    const con = (clase: string) => { prueba.valores = { clase }; return pintar(nodo) }
    expect(con('Capacitacion')).toContain('documento-horas')
    expect(con('Capacitacion')).not.toContain('documento-nivel')
    expect(con('Titulo')).toContain('documento-nivel')
    expect(con('Titulo')).not.toContain('documento-horas')
  })
})

describe('declaración y parentescos', () => {
  const declaracion = <NuevaDeclaracion tipo="miembros" id={7} codigos={CODIGOS} />

  it('«Sí» exige la fecha y, en una sanción, la gravedad; sin respuesta no es «No»', () => {
    expect(revisarRespuestas(CODIGOS, { CondenaPendiente: respuesta('si') }).errores).toEqual({ CondenaPendiente: 'Escribe la fecha del hecho.', SancionSeps: 'Responde sí o no.' })
    expect(revisarRespuestas(['SancionSeps'], { SancionSeps: respuesta('si', '2026-01-01') }).impedimentos).toBeNull()
  })

  it('guarda todas las respuestas del cargo', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: {}, status: 201 })
    await enviar(declaracion, { motivo: 'Semestral', respuestas: { CondenaPendiente: respuesta('no'), SancionSeps: respuesta('si', '2026-01-01', 'Leve') } })
    await vi.waitFor(() => expect(post).toHaveBeenCalledOnce())
    expect(post).toHaveBeenCalledWith(`${BASE}/miembros/7/declaraciones`, {
      motivo: 'Semestral',
      impedimentos: [{ codigo: 'CondenaPendiente', declarado: false }, { codigo: 'SancionSeps', declarado: true, fechaHecho: '2026-01-01', gravedad: 'Leve' }],
    })
  })

  it('el rechazo muestra el mensaje del servidor y su código de soporte', async () => {
    vi.spyOn(apiClient, 'post').mockRejectedValue(new ApiError('Falta la ficha del expediente.', 409, 'EXPEDIENTE_INCOMPLETO', [], 'traza-qa-0201'))
    await enviar(declaracion, { motivo: 'Alta', respuestas: { CondenaPendiente: respuesta('no'), SancionSeps: respuesta('no') } })
    await vi.waitFor(() => expect(prueba.rechazo).not.toBeNull())
    const html = pintar(declaracion)
    expect(html).toContain('Falta la ficha del expediente.')
    expect(html).toContain('traza-qa-0201')
  })

  it.each([
    ['Conyuge', {}],
    ['Consanguinidad', { grado: 3 }],
  ])('registra un parentesco %s, con grado solo si lo tiene', async (vinculo, extra) => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: {}, status: 201 })
    const nodo = <NuevoParentesco tipo="miembros" id={7} />
    await enviar(nodo, { persona: 'miembros:8', vinculo, grado: '3' })
    await vi.waitFor(() => expect(post).toHaveBeenCalledOnce())
    expect(post).toHaveBeenCalledWith(`${BASE}/miembros/7/parentescos`, { idMiembro: 8, vinculo, ...extra })
    const html = pintar(nodo)
    expect(html).toContain('Luis Prueba · Vocal')
    expect(html).not.toContain('Ana Prueba')
    expect(html.includes('parentesco-grado')).toBe(vinculo === 'Consanguinidad')
  })
})

describe('preguntas en las altas', () => {
  const cierre = { onCerrar: () => {}, onGuardado: vi.fn() }
  const miembro = <MiembroDialog gobierno={GOBIERNO} {...cierre} />
  const alta = { idOrgano: '1', cargo: 'Vocal', idCliente: '15', fechaEleccion: '2026-03-01' }

  it('salen según el cargo, no en períodos anteriores ni para el secretario', () => {
    const con = (valores: object) => { prueba.valores = { ...alta, ...valores }; return pintar(miembro) }
    expect(con({})).toContain('impedimento-SancionSeps')
    for (const valores of [{ esHistorico: true }, { cargo: 'Secretario' }, { cargo: '' }]) expect(con(valores)).not.toContain('impedimento-')
    prueba.valores = { idComite: '1', funcion: 'AuditorInterno' }
    const html = pintar(<IntegranteDialog comites={COMITES} {...cierre} />)
    expect(html).toContain('impedimento-ConflictoInteres')
    expect(html).not.toContain('impedimento-SancionSeps')
  })

  it('no guarda hasta que carguen las preguntas, salvo un servidor antiguo (404)', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { miembro: GOBIERNO.miembros[0], avisos: [] }, status: 201 })
    const enviarCon = async (preparar: (c: QueryClient) => void) => {
      prueba.valores = alta
      pintarCon(miembro, (c) => { c.removeQueries({ queryKey: ['organizacion', 'impedimentos'] }); c.setDefaultOptions({ queries: { retryOnMount: false } }); preparar(c) }, 'es')
      await prueba.enviar!()
    }
    const fallo = (status: number) => (c: QueryClient) => {
      const queryKey = ['organizacion', 'impedimentos', 'Vocal', '']
      c.getQueryCache().build(c, { queryKey }).setState({ status: 'error', error: new ApiError('Falla', status, 'ERROR') })
    }
    await enviarCon(() => {})
    await enviarCon(fallo(500))
    expect(post).not.toHaveBeenCalled()
    await enviarCon(fallo(404))
    await vi.waitFor(() => expect(post).toHaveBeenCalledOnce())
    expect(post.mock.calls[0][1]).not.toHaveProperty('declaracion')
  })

  it('cada pregunta pide su fecha; las de parentesco, ninguna', () => {
    const codigos = ['CondenaCumplida', 'Proveedor', 'ParienteDirectivo', 'ParienteEmpleado', 'ConyugeDeDirectivo']
    const respuestas = Object.fromEntries(codigos.map((c) => [c, respuesta('si', c.startsWith('Pariente') || c.startsWith('Conyuge') ? '' : '2026-01-01')]))
    expect(revisarRespuestas(codigos, respuestas).impedimentos?.slice(2)).toEqual(codigos.slice(2).map((codigo) => ({ codigo, declarado: true })))
    const html = pintar(<PreguntasImpedimentos codigos={codigos} valor={respuestas} onCambiar={() => {}} errores={{}} />)
    for (const texto of ['Fecha en que terminó de cumplirla (si aún no termina, la de hoy)', 'Última fecha de esa relación', 'de un empleado de la cooperativa?']) expect(html).toContain(texto)
    expect(html.match(/type="date"/g)).toHaveLength(2)
  })

  it('sin fecha del hecho no se registra; completas, viajan con el alta', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { miembro: GOBIERNO.miembros[0], avisos: [] }, status: 201 })
    await enviar(miembro, { ...alta, respuestas: { CondenaPendiente: respuesta('si'), SancionSeps: respuesta('no') } })
    expect(post).not.toHaveBeenCalled()
    await enviar(miembro, { ...alta, respuestas: { CondenaPendiente: respuesta('no'), SancionSeps: respuesta('no') } })
    await vi.waitFor(() => expect(post).toHaveBeenCalledOnce())
    expect(post.mock.calls[0][1]).toMatchObject({ declaracion: { impedimentos: [{ codigo: 'CondenaPendiente', declarado: false }, { codigo: 'SancionSeps', declarado: false }] } })
  })

  it('la antigüedad del estatuto viaja solo si se escribe', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: GOBIERNO.organos[0], status: 201 })
    const organo = { tipo: 'ConsejoVigilancia', nombre: 'Vigilancia QA', atribuciones: 'Vigilar', principalesEstatuto: '3', aniosPeriodo: '4' }
    await enviar(<OrganoDialog {...cierre} />, { ...organo, antiguedadMinimaAnios: '21' })
    expect(post).not.toHaveBeenCalled()
    await enviar(<OrganoDialog {...cierre} />, { ...organo, antiguedadMinimaAnios: '3' })
    await vi.waitFor(() => expect(post).toHaveBeenCalledOnce())
    expect(post.mock.calls[0][1]).toMatchObject({ antiguedadMinimaAnios: 3 })
  })
})
