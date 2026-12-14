import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/shared/api'

const estado = vi.hoisted(() => ({
  agencia: '001' as string | null,
  acceso: { consultarEnviadas: true, crearOrden: false, operarLote: false, consultarRecibidas: true, prepararRecibidas: false },
  ordenes: {} as Record<string, unknown>,
  orden: {} as Record<string, unknown>,
  recibidas: {} as Record<string, unknown>,
  lote: {} as Record<string, unknown>,
}))

vi.mock('@/shared/theme', () => ({ useThemeStore: () => ({}) }))
vi.mock('@/features/cuenta', () => ({ useBuscarCuentas: () => ({}) }))
vi.mock('@/features/clientes', () => ({ useTiposIdentidad: () => ({}) }))
vi.mock('@/features/interbancarias/lib/acceso', () => ({ useAccesoInterbancario: () => estado.acceso }))

const { consulta, mutacion } = vi.hoisted(() => ({
  consulta: (data: unknown) => ({ data, isPending: false, isFetching: false, isError: false, error: null, refetch: () => undefined }),
  mutacion: () => ({ isPending: false, isError: false, isSuccess: false, error: null, mutate: () => undefined, reset: () => undefined }),
}))

vi.mock('@/features/interbancarias/hooks/useInterbancarias', () => ({
  useAgenciaOperativa: () => ({ agencia: estado.agencia, cargando: false, error: null }),
  useCursor: () => ({ pagina: 1, desdeId: 0, cambiar: () => undefined }),
  hayMas: (filas?: unknown[]) => (filas?.length ?? 0) >= 100,
  useOrdenes: () => estado.ordenes,
  useOrden: () => estado.orden,
  useInstituciones: () => consulta([{ idInstitucion: 3, codigo: 'B03', nombre: 'Banco de prueba' }]),
  useIntencion: () => consulta(undefined),
  useMotivosRechazo: () => consulta([]),
  useRecibidas: () => estado.recibidas,
  useLoteRecibido: () => estado.lote,
  useResolucion: () => consulta(undefined),
  useCrearOrden: mutacion,
  useCancelarOrden: mutacion,
  useGenerarLote: mutacion,
  useRegistrarResultado: mutacion,
  useDescargarLote: mutacion,
  useRecibirIndividual: mutacion,
  useRecibirArchivo: mutacion,
  useAsignarTransito: mutacion,
  useDevolverTransito: mutacion,
}))

import { EnviadasPage } from '@/features/interbancarias/pages/EnviadasPage'
import { OrdenDetallePage } from '@/features/interbancarias/pages/OrdenDetallePage'
import { RecibidasPage } from '@/features/interbancarias/pages/RecibidasPage'
import { LoteRecibidoPage } from '@/features/interbancarias/pages/LoteRecibidoPage'

const ORDEN = { idOrden: 15, estado: 'Creada', idAgencia: '001', idInstitucion: 3, principal: '1250.50', fechaUtc: '2026-12-14T15:00:00', idTransaccion: 77, idSolicitud: 92, historial: [{ evento: 'TIB_ORDEN_ESTADO', estadoAnterior: null, estadoNuevo: 'Creada', fechaUtc: '2026-12-14T15:00:00' }] }

const pintar = (ruta: string, patron: string, elemento: React.ReactElement) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes><Route path={patron} element={elemento} /></Routes>
    </MemoryRouter>,
  )

beforeEach(() => {
  estado.agencia = '001'
  estado.acceso = { consultarEnviadas: true, crearOrden: false, operarLote: false, consultarRecibidas: true, prepararRecibidas: false }
  estado.ordenes = consulta([{ ...ORDEN }])
  estado.orden = consulta({ ...ORDEN })
  estado.recibidas = consulta([{ idRecibida: 5, idLote: 30, numeroLinea: 1, monto: '15.00', estado: 'EnTransito', validacion: 'CUENTA_INACTIVA', motivo: 'Cuenta bloqueada' }])
  estado.lote = consulta({ idLote: 30, estado: 'Pendiente', cantidad: 1, montoTotal: '15.00', sha256: 'b'.repeat(64), versionFormato: 'TIB-E-1', idSolicitud: 120 })
})

describe('Interbancarias enviadas', () => {
  it('quien solo aprueba consulta el listado sin acciones de escritura', () => {
    const html = pintar('/', '/', <EnviadasPage />)
    expect(html).toContain('Interbancarias enviadas')
    expect(html).toContain('$1.250,50')
    expect(html).toContain('B03 · Banco de prueba')
    expect(html).not.toContain('Nueva orden')
    expect(html).not.toContain('Generar lote')
  })

  it('cada acción aparece con su capacidad', () => {
    estado.acceso = { ...estado.acceso, crearOrden: true }
    expect(pintar('/', '/', <EnviadasPage />)).toContain('Nueva orden')
    estado.acceso = { ...estado.acceso, crearOrden: false, operarLote: true }
    const html = pintar('/', '/', <EnviadasPage />)
    expect(html).toContain('Generar lote')
    expect(html).not.toContain('Nueva orden')
  })

  it('sin agencia operativa pide elegir una', () => {
    estado.agencia = null
    expect(pintar('/', '/', <EnviadasPage />)).toContain('Selecciona una agencia asignada')
  })

  it('un error de la consulta se muestra con reintento', () => {
    estado.ordenes = { ...consulta(undefined), isError: true, error: new ApiError('Falta permiso efectivo o alcance para interbancarias.', 403, 'SIN_PERMISO') }
    expect(pintar('/', '/', <EnviadasPage />)).toContain('Falta permiso efectivo')
  })
})

describe('Detalle de la orden', () => {
  const detalle = () => pintar('/interbancarias/enviadas/15', '/interbancarias/enviadas/:idOrden', <OrdenDetallePage />)

  it('enlaza la aprobación y muestra el historial', () => {
    const html = detalle()
    expect(html).toContain('Orden #15')
    expect(html).toContain('href="/aprobaciones/92"')
    expect(html).toContain('Historial de la orden')
  })

  it('cancelar solo en Creada y con capacidad de creación', () => {
    expect(detalle()).not.toContain('Cancelar orden')
    estado.acceso = { ...estado.acceso, crearOrden: true }
    expect(detalle()).toContain('Cancelar orden')
    estado.orden = consulta({ ...ORDEN, estado: 'Enviada' })
    expect(detalle()).not.toContain('Cancelar orden')
  })

  it('el resultado de la red se registra en Enviada con tib-lote-operar, y la descarga del lote aparece', () => {
    estado.acceso = { ...estado.acceso, operarLote: true }
    expect(detalle()).not.toContain('Registrar resultado de la red')
    estado.orden = consulta({ ...ORDEN, estado: 'Enviada', idLote: 4, estadoResultado: null })
    const html = detalle()
    expect(html).toContain('Registrar resultado de la red')
    expect(html).toContain('Descargar CSV')
  })

  it('con el resultado ya registrado no se ofrece otro', () => {
    estado.acceso = { ...estado.acceso, operarLote: true }
    estado.orden = consulta({ ...ORDEN, estado: 'Enviada', estadoResultado: 'Pendiente' })
    expect(detalle()).not.toContain('Registrar resultado de la red')
  })

  it('en Revision sin la clave original no se ofrece formulario y se indica escalar', () => {
    estado.acceso = { ...estado.acceso, operarLote: true }
    estado.orden = consulta({ ...ORDEN, estado: 'Enviada', estadoResultado: 'Revision' })
    const html = detalle()
    expect(html).toContain('escala la orden #15 a soporte')
    expect(html).not.toContain('Registrar resultado')
    expect(html).not.toContain('Reactivar resultado')
  })

  it('un proceso pendiente se presenta como en curso, nunca como aplicado', () => {
    estado.orden = consulta({ ...ORDEN, estado: 'Enviada', estadoResultado: 'Pendiente' })
    const html = detalle()
    expect(html).toContain('Hay un proceso en curso')
    expect(html).not.toMatch(/exitosa|aplicada con éxito/i)
  })

  it('un identificador inválido no consulta', () => {
    expect(pintar('/interbancarias/enviadas/abc', '/interbancarias/enviadas/:idOrden', <OrdenDetallePage />)).toContain('no es válido')
  })
})

describe('Interbancarias recibidas', () => {
  it('sin capacidad de preparación no hay carga ni acciones de tránsito', () => {
    const html = pintar('/', '/', <RecibidasPage />)
    expect(html).toContain('Cuenta bloqueada')
    expect(html).not.toContain('Cargar CSV')
    expect(html).not.toContain('>Asignar<')
  })

  it('quien prepara ve la carga y las acciones de las partidas en tránsito', () => {
    estado.acceso = { ...estado.acceso, prepararRecibidas: true }
    const html = pintar('/', '/', <RecibidasPage />)
    expect(html).toContain('Recepción individual')
    expect(html).toContain('Cargar CSV')
    expect(html).toContain('>Asignar<')
    expect(html).toContain('>Devolver<')
  })

  it('el lote muestra totales, la solicitud TIB-LOTE y sus partidas', () => {
    const html = pintar('/interbancarias/recibidas/lotes/30', '/interbancarias/recibidas/lotes/:idLote', <LoteRecibidoPage />)
    expect(html).toContain('Lote recibido #30')
    expect(html).toContain('href="/aprobaciones/120"')
    expect(html).toContain('$15,00')
  })
})
