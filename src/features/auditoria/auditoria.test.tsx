import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError, apiClient } from '@/shared/api'
import { descargarCsv } from '@/shared/lib'
import { buscarEventos, buscarUsuarios, exportarEventos, listarVerificaciones, obtenerOpcionesFiltros, obtenerEvento, verificarIntegridad } from '@/features/auditoria/api/auditoria.api'
import { detalleEventoSchema, type DetalleEvento as Detalle, type EventoItem } from '@/features/auditoria/api/auditoria.contract'
import { DetalleEvento } from '@/features/auditoria/components/DetalleEvento'
import { SelectorUsuario } from '@/features/auditoria/components/SelectorUsuario'
import { PestanaHistorial } from '@/features/auditoria/components/PestanaHistorial'
import { IntegridadPage } from '@/features/auditoria/pages/IntegridadPage'
import { aFiltros, consultaOpciones, DEPENDIENTES, esquemaFiltros, type FormularioFiltros } from '@/features/auditoria/lib/filtros'
import { fechaEcuador, nombreEvento, nombreModulo, nombreOperacion, textoDescripcion, textoFechaLocal, textoFiltro, textoGrupo, textoTarea, textoResultado } from '@/features/auditoria/lib/presentacion'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
// El barril de auth necesita el navegador; aquí solo interesan los roles de la sesión
const auth = vi.hoisted(() => ({ roles: undefined as string[] | undefined }))
vi.mock('@/features/auth', () => ({
  AUDITORIA_ROLES: ['ADMIN', 'SUPERVISOR', 'AUDITOR'],
  hasAnyRole: (roles: readonly string[], permitidos: readonly string[]) => roles.some((r) => permitidos.includes(r)),
  useAuthStore: (selector: (estado: { user: { roles: string[] } | null }) => unknown) => selector({ user: auth.roles ? { roles: auth.roles } : null }),
}))
vi.mock('@/shared/lib', async (original) => ({ ...await original<typeof import('@/shared/lib')>(), descargarCsv: vi.fn() }))

const evento = (cambios: Partial<EventoItem> = {}): EventoItem => ({
  id: 100, idEvento: '3f2b0c1e-0000-4000-8000-000000000001', codigoEvento: 'CLI_EDICION', modulo: 'clientes', severidad: 'Sensible',
  fechaHoraUtc: '2026-11-20T18:00:00Z', fechaHoraLocal: '2026-11-20T13:00:00-05:00', usuario: 7, nombreUsuario: 'Ana Pérez',
  agencia: '001', canal: 'WEB', origen: '10.0.0.1', resultado: 'Exitoso', tipoObjetivo: 'cliente', idObjetivo: '15',
  correlacion: 'corr-1', descripcion: 'cambio de apellido', formatoAnterior: false, ...cambios,
})
const detalle = (cambios: Partial<Detalle> = {}): Detalle => ({ ...evento(), cambios: null, aprobacion: null, relacionados: [], ...cambios })
const formulario = (cambios: Partial<FormularioFiltros> = {}): FormularioFiltros => ({
  desde: '2026-11-01', hasta: '2026-11-20', usuario: '', agencia: '', modulo: '', codigoEvento: '', resultado: '',
  tipoObjetivo: '', idObjetivo: '', origen: '', canal: '', correlacion: '', idSolicitud: '', ...cambios,
})
const pintar = (nodo: React.ReactNode) => renderToStaticMarkup(
  <QueryClientProvider client={new QueryClient()}><MemoryRouter>{nodo}</MemoryRouter></QueryClientProvider>,
)
const sesion = (roles: string[]) => { auth.roles = roles }

beforeEach(() => vi.restoreAllMocks())
afterEach(() => { auth.roles = undefined })

describe('E8-01 · búsqueda', () => {
  it('envía el rango y los filtros en el cuerpo, nunca en la URL (ASVS 14.2.1)', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: { items: [evento()], total: 1, page: 1, pageSize: 25 } })
    const filtros = aFiltros(formulario({ agencia: '001', resultado: 'Fallido', idSolicitud: '9' }))
    await buscarEventos({ ...filtros, page: 1, pageSize: 25 })
    expect(post).toHaveBeenCalledWith('/api/v1/auditoria/eventos/busqueda', {
      desde: '2026-11-01', hasta: '2026-11-20', agencia: '001', resultado: 'Fallido', idSolicitud: 9, page: 1, pageSize: 25,
    })
    expect(post.mock.calls[0]).toHaveLength(2)
  })
  it('el rango es obligatorio y la fecha de fin no puede ser anterior (no se envía nada)', () => {
    expect(esquemaFiltros.safeParse(formulario({ desde: '' })).error?.issues[0].message).toBe('Indica la fecha de inicio.')
    expect(esquemaFiltros.safeParse(formulario({ hasta: '2026-10-01' })).error?.issues[0].path).toEqual(['hasta'])
    expect(esquemaFiltros.safeParse(formulario({ agencia: '1' })).success).toBe(false)
    expect(esquemaFiltros.safeParse(formulario()).success).toBe(true)
  })
  it('la fecha por defecto es la del calendario de Ecuador y se muestra con su zona', () => {
    expect(fechaEcuador(0, new Date('2026-11-27T03:00:00Z'))).toBe('2026-11-26')
    expect(textoFechaLocal('2026-11-20T13:00:00-05:00')).toBe('2026-11-20 13:00:00 (hora de Ecuador)')
  })
})

describe('E8-01 · listas de filtros', () => {
  it('pide los valores del rango en el cuerpo y el id solo junto al tipo', async () => {
    const data = { agencias: [{ codigo: '001', nombre: 'MATRIZ' }], modulos: ['clientes'], codigosEvento: ['CLI_ESTADO'], tiposObjetivo: [{ codigo: 'cliente', nombre: 'Cliente' }], canales: ['API'], idsObjetivo: ['15'], correlaciones: ['abc'], limite: 200 }
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data })
    await expect(obtenerOpcionesFiltros(consultaOpciones('2026-11-01', '2026-11-20', 'clientes', 'CLI_ESTADO', 'cliente', '15')!)).resolves.toEqual(data)
    expect(post).toHaveBeenCalledWith('/api/v1/auditoria/eventos/opciones', {
      desde: '2026-11-01', hasta: '2026-11-20', modulo: 'clientes', codigoEvento: 'CLI_ESTADO', tipoObjetivo: 'cliente', idObjetivo: '15',
    })
    expect(consultaOpciones('2026-11-01', '2026-11-20', '', '', '', '15')).toEqual({ desde: '2026-11-01', hasta: '2026-11-20' })
  })
  it('no consulta sin un rango válido y al cambiar el tipo descarta el id, no el ID de traza', () => {
    expect(consultaOpciones('', '2026-11-20', '', '', '', '')).toBeNull()
    expect(consultaOpciones('2026-11-20', '2026-11-01', '', '', '', '')).toBeNull()
    expect(DEPENDIENTES.tipoObjetivo).toEqual(['idObjetivo', 'canal'])
    // la cadena: módulo → tipo de evento → tipo de objetivo → ID; la agencia no depende del rango
    expect(DEPENDIENTES.modulo).toEqual(expect.arrayContaining(['codigoEvento', 'tipoObjetivo', 'idObjetivo']))
    expect(DEPENDIENTES.codigoEvento).toEqual(expect.arrayContaining(['tipoObjetivo', 'idObjetivo']))
    expect(DEPENDIENTES.desde).toContain('modulo')
    expect(DEPENDIENTES.desde).not.toContain('agencia')
    expect(Object.values(DEPENDIENTES).flat()).not.toContain('correlacion')
  })
})

describe('E8-01 · detalle del evento', () => {
  it('muestra antes y después enmascarados tal como llegan y la aprobación con solicitante y aprobador', () => {
    const html = pintar(<DetalleEvento evento={detalle({
      cambios: { antes: { apellidos: 'L****' }, despues: { apellidos: 'G*****' } },
      aprobacion: {
        idSolicitud: 4, operacion: 'CLI-EDITAR', estado: 'Ejecutada', fechaSolicitud: '2026-11-20T17:00:00Z', fechaResolucion: '2026-11-20T17:30:00Z',
        solicitante: { nombre: 'Ana Pérez', idInterno: 7 }, aprobador: { nombre: 'Carlos Ruiz', idInterno: 8 },
      },
    })} />)
    expect(html).toContain('L****')
    expect(html).toContain('G*****')
    expect(html).toContain('Ana Pérez')
    expect(html).toContain('Carlos Ruiz')
    expect(html).toContain('/aprobaciones/4')
  })
  it('un cambio sin tabla de historial se muestra completo, sin truncar', () => {
    const largo = 'A'.repeat(2000)
    const html = pintar(<DetalleEvento evento={detalle({ tipoObjetivo: 'Agencia', cambios: { antes: { direccion: largo }, despues: { direccion: 'Av. Nueva' } } })} />)
    expect(html).toContain(largo)
  })
  it('lista los eventos de la misma petición con enlace por su identificador de bitácora', () => {
    const html = pintar(<DetalleEvento evento={detalle({ relacionados: [evento({ id: 101, codigoEvento: 'AUD_LECTURA' })] })} />)
    expect(html).toContain('Eventos de la misma petición')
    expect(html).toContain('href="/auditoria/eventos/101"')
  })
  it('marca las filas del formato anterior', () => {
    expect(pintar(<DetalleEvento evento={detalle({ formatoAnterior: true, fechaHoraLocal: null })} />)).toContain('Formato anterior')
  })
  it('rechaza una respuesta que corresponde a otro evento', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue({ data: detalle({ id: 5 }) })
    await expect(obtenerEvento(100)).rejects.toBeInstanceOf(ApiError)
  })
  it('el contrato acepta los campos nulos del formato anterior', () => {
    expect(detalleEventoSchema.safeParse(detalle({ codigoEvento: null, modulo: null, severidad: null, fechaHoraUtc: null, resultado: null })).success).toBe(true)
  })
})

describe('E8-01 · pestaña Historial', () => {
  it.each(['CAJERO', 'ASESOR', 'AUDITOR'])('no se muestra al rol %s', (rol) => {
    sesion([rol])
    expect(pintar(<PestanaHistorial tipo="Clientes.Cliente" id={15} />)).toBe('')
  })
  it.each(['ADMIN', 'SUPERVISOR'])('se muestra a %s en cualquier ficha', (rol) => {
    sesion([rol])
    const html = pintar(<PestanaHistorial tipo="Cuentas.Cuenta" id={1} />)
    expect(html).toContain('Historial de auditoría')
    expect(html).toContain('Cargando historial de auditoría')
  })
})

describe('E8-01 · exportación', () => {
  it('CSV: mismo cuerpo con el formato y descarga sin guardar en caché', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: 'id\n1', status: 200, headers: { 'content-type': 'text/csv' } })
    await exportarEventos({ desde: '2026-11-01', hasta: '2026-11-20', formato: 'csv' })
    expect(post).toHaveBeenCalledWith('/api/v1/auditoria/eventos/exportacion', { desde: '2026-11-01', hasta: '2026-11-20', formato: 'csv' }, { responseType: 'text' })
    expect(descargarCsv).toHaveBeenCalledWith('auditoria-2026-11-01-2026-11-20.csv', 'id\n1')
  })
  it('PDF: rechaza una respuesta que no es un PDF', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue({ data: new Blob(['<html>'], { type: 'text/html' }), status: 200 })
    await expect(exportarEventos({ desde: '2026-11-01', hasta: '2026-11-20', formato: 'pdf' })).rejects.toBeInstanceOf(ApiError)
  })
})

describe('E8-02 · integridad de la bitácora', () => {
  it('verifica un rango enviándolo en el cuerpo y valida la respuesta', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data: {
      idVerificacion: 3, secuenciaDesde: 1, secuenciaHasta: 40, resultado: 'Rota', primeraRota: 7, ejecutadaPor: 1, fechaUtc: '2026-11-27T06:00:00Z',
    } })
    const v = await verificarIntegridad('2026-11-01', '2026-11-26')
    expect(post).toHaveBeenCalledWith('/api/v1/auditoria/verificaciones', { desde: '2026-11-01', hasta: '2026-11-26' })
    expect(textoResultado(v)).toBe('Rota desde la secuencia 7')
    expect(textoResultado({ resultado: 'Integra', primeraRota: null })).toBe('Íntegra')
  })
  it('lista las verificaciones paginadas, nocturnas y manuales', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({ data: { items: [], total: 0, page: 2, pageSize: 20 } })
    await listarVerificaciones(2, 20)
    expect(get).toHaveBeenCalledWith('/api/v1/auditoria/verificaciones', { params: { page: 2, pageSize: 20 } })
  })
  it('la pantalla ofrece verificar ahora y muestra las últimas verificaciones', () => {
    const html = pintar(<IntegridadPage />)
    expect(html).toContain('Integridad de la bitácora')
    expect(html).toContain('Verificar ahora')
    expect(html).toContain('Cargando verificaciones')
  })
})

describe('nombres legibles de módulos y eventos', () => {
  it('traduce siglas y deja el código como respaldo', () => {
    expect(nombreModulo('boveda')).toBe('Bóveda')
    expect(nombreModulo('nuevo')).toBe('Nuevo')
    expect(nombreEvento('APR_SOLICITUD_CREADA')).toBe('Aprobación · solicitud creada')
    expect(nombreEvento('ABRIR_JORNADA')).toBe('Abrir jornada')
    expect(nombreModulo('atm')).toBe('ATM')
    expect(nombreEvento('ATM_CONSULTA')).toBe('ATM · consulta')
    expect(nombreEvento('ATM_AUTH_FALLIDA')).toBe('ATM · autenticación fallida')
    expect(nombreEvento('SEG_CONSULTADO')).toBe('Seguridad · consultado')
    expect(nombreEvento('REP_EJECUCION')).toBe('Reporte · ejecución')
    expect(textoTarea('Verificacion de integridad de la bitacora')).toBe('Verificación de integridad de la bitácora')
  })
})

describe('E8-01 · selector de usuario', () => {
  it('busca por texto en el cuerpo (nunca en la URL) y valida la respuesta', async () => {
    const data = { items: [{ id: 7, nombre: 'Ana Pérez', rol: 'CAJERO', agencia: '001' }], page: 1, pageSize: 10, total: 1 }
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({ data })
    await expect(buscarUsuarios('ana')).resolves.toEqual(data)
    expect(post.mock.calls[0][0]).toBe('/api/v1/auditoria/usuarios/busqueda')
    expect(post.mock.calls[0][1]).toEqual({ q: 'ana', page: 1, pageSize: 10 })
    post.mockResolvedValue({ data: { ...data, items: [{ id: 'x' }] } })
    await expect(buscarUsuarios('ana')).rejects.toThrow()
  })
  it('se muestra como cuadro de búsqueda, no como número de ID', () => {
    const html = pintar(<SelectorUsuario id="aud-usuario" onChange={() => undefined} />)
    expect(html).toContain('role="combobox"')
    expect(html).toContain('Nombre, correo o documento')
    expect(html).not.toContain('type="number"')
  })
})

describe('etiquetas en español (pulido 2)', () => {
  it('nombra con tildes los códigos de evento conocidos', () => {
    expect(nombreEvento('CAJ_LIMITE_EFECTIVO_ACTUALIZADO')).toBe('Caja · límite efectivo actualizado')
    expect(nombreEvento('APR_OPERACION_EJECUTADA')).toBe('Aprobación · operación ejecutada')
    expect(nombreEvento('CON_ASIENTO_AUTOMATICO')).toBe('Contabilidad · asiento automático')
    expect(nombreEvento('CRE_SITUACION')).toBe('Crédito · situación')
    expect(nombreEvento('CRE_BURO_CONSULTADO')).toBe('Crédito · buró consultado')
    expect(nombreEvento('CRE_DATO_FINANCIERO_LEIDO')).toBe('Crédito · dato financiero leído')
    expect(nombreEvento('REGISTRAR_DEVOLUCION')).toBe('Registrar devolución')
    expect(nombreEvento('SOLICITAR_DOTACION')).toBe('Solicitar dotación')
    expect(nombreEvento('TRX_COMPROBANTE_IMPRESO')).toBe('Transacción · comprobante impreso')
    expect(nombreEvento('USR_CONSULTADO')).toBe('Usuario · consultado')
    expect(nombreEvento('ACCESOS_DENEGADOS_USUARIO')).toBe('Accesos denegados por usuario')
    expect(nombreEvento('TAREA_ERROR')).toBe('Error al ejecutar la tarea')
    expect(nombreEvento('CLI_ARCHIVOS_HUERFANOS')).toBe('Cliente · archivos huérfanos')
  })
  it('traduce operaciones y humaniza descripciones y filtros', () => {
    for (const [crudo, esperado] of [['Insert', 'Alta'], ['Crear', 'Alta'], ['Actualizar', 'Modificación'], ['Vincular', 'Vinculación'], ['PAR-EDITAR', 'Parámetros · modificación'], ['PRD-CONDICION', 'Producto · condición'], ['PAR-CANCELAR', 'Parámetros · cancelación']]) expect(nombreOperacion(crudo)).toBe(esperado)
    expect(textoDescripcion('en_revision cuadre: 6')).toBe('En revisión cuadre: 6')
    expect(textoDescripcion('AUT-01 Inicio de sesión workos')).toBe('Inicio de sesión WorkOS')
    expect(textoFiltro('estado=CON_DIFERENCIA')).toBe('estado: con diferencia')
    expect(textoGrupo('GLOBAL')).toBe('Global')
  })
})
