import type { ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { Cuadres } from '@/features/atm/components/Cuadres'

type DialogoCapturado = {
  titulo: string
  textoConfirmar: string
  motivo?: { obligatorio?: boolean; minimo?: number; maximo?: number }
  onConfirmar: (motivo?: string) => void
}

const dialogoMock = vi.fn<(p: DialogoCapturado) => void>()

vi.mock('@/shared/ui', () => ({
  Aviso: ({ children, tono = 'info' }: ComponentProps<'div'> & { tono?: string }) => <div data-tono={tono}>{children}</div>,
  Cargando: () => <div />,
  Input: (props: ComponentProps<'input'>) => <input {...props} />,
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  DialogoConfirmacion: (p: DialogoCapturado) => {
    dialogoMock(p)
    return <span data-titulo={p.titulo} data-confirmar={p.textoConfirmar} data-motivo={JSON.stringify(p.motivo ?? null)} />
  },
}))

const base = { idATM: 1, saldoInicial: 100, totalDepositos: 0, totalRetiros: 0, saldoFinalTeorico: 100, diferencia: -10, idUsuarioResponsable: 3 }
let estadoActual = 'CON_DIFERENCIA'
const alertaSpy = vi.fn()
const mutateReingreso = vi.fn()
let alertaState: { isPending: boolean; isError: boolean; error?: unknown; data?: Record<string, unknown> } = {
  isPending: false,
  isError: false,
  data: {
    idCuadreATM: 9,
    idATM: 1,
    estadoCuadre: 'ALERTA_INTEGRIDAD',
    alarmaIntegridad: true,
    saldoGavetasArqueo: 500,
    saldoFisicoDeclarado: 420,
    diferenciaIntegridad: -80,
    saldoFinalTeorico: 500,
  },
}
let reingresoState: {
  isPending: boolean
  isError: boolean
  isSuccess: boolean
  error?: unknown
  data?: { idSolicitud: number; estado: 'Pendiente'; requiereAprobacion: true }
  mutate: typeof mutateReingreso
} = {
  isPending: false,
  isError: false,
  isSuccess: false,
  mutate: mutateReingreso,
}

vi.mock('@/features/atm/hooks/useAtm', () => ({
  useCuadres: () => ({ isPending: false, isError: false, data: { items: [{ ...base, idCuadreATM: 9, estadoCuadre: estadoActual, resolucionCierre: estadoActual === 'CERRADO' ? 'Faltante justificado' : null }] } }),
  useTerminales: () => ({ data: { items: [] } }),
  useCodigosAtm: () => () => 'ATM-001',
  useAbrirCuadre: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
  useRegistrarArqueo: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
  useIniciarRevision: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
  useCerrarCuadre: () => ({ isPending: false, isError: false, mutate: vi.fn() }),
  useAlertaIntegridadCuadre: (id: number, habilitado: boolean) => {
    alertaSpy(id, habilitado)
    return alertaState
  },
  useSolicitarReingreso: () => reingresoState,
}))

const html = (estado: string, puedeOperar: boolean) => {
  estadoActual = estado
  return renderToStaticMarkup(<Cuadres puedeOperar={puedeOperar} />)
}

describe('Cuadres con diferencia', () => {
  it('con atm-operar, CON_DIFERENCIA ofrece «Iniciar revisión»', () => {
    const salida = html('CON_DIFERENCIA', true)
    expect(salida).toContain('Iniciar revisión')
    expect(salida).not.toContain('Cerrar con resolución</button>')
    expect(salida).not.toContain('el backend aún no permite')
  })
  it('con atm-operar, EN_REVISION ofrece cerrar con resolución obligatoria de al menos 10 caracteres', () => {
    const salida = html('EN_REVISION', true)
    expect(salida).toContain('Cerrar con resolución</button>')
    expect(salida).toContain('&quot;obligatorio&quot;:true,&quot;minimo&quot;:10')
  })
  it('sin atm-operar no hay botones', () => {
    expect(html('CON_DIFERENCIA', false)).not.toContain('Iniciar revisión</button>')
    expect(html('EN_REVISION', false)).not.toContain('Cerrar con resolución</button>')
  })
  it('un cuadre cerrado muestra su resolución y ningún botón', () => {
    const salida = html('CERRADO', true)
    expect(salida).toContain('Faltante justificado')
    expect(salida).not.toContain('<button type="button">')
  })
})

describe('Cuadres con alerta de integridad', () => {
  const alertaPorDefecto = {
    isPending: false,
    isError: false,
    data: {
      idCuadreATM: 9,
      idATM: 1,
      estadoCuadre: 'ALERTA_INTEGRIDAD',
      alarmaIntegridad: true,
      saldoGavetasArqueo: 500,
      saldoFisicoDeclarado: 420,
      diferenciaIntegridad: -80,
      saldoFinalTeorico: 500,
    },
  }

  it('consulta la alerta solo cuando el cuadre está en ALERTA_INTEGRIDAD y muestra el detalle con severidad alta', () => {
    alertaSpy.mockClear()
    alertaState = { ...alertaPorDefecto }
    reingresoState = { isPending: false, isError: false, isSuccess: false, mutate: mutateReingreso }

    const sinAlerta = html('CON_DIFERENCIA', true)
    expect(sinAlerta).not.toContain('Saldo de gavetas')
    expect(alertaSpy).toHaveBeenCalledWith(9, false)

    alertaSpy.mockClear()
    const conAlerta = html('ALERTA_INTEGRIDAD', true)
    expect(alertaSpy).toHaveBeenCalledWith(9, true)
    expect(conAlerta).toContain('Alerta de integridad')
    expect(conAlerta).toContain('data-tono="error"')
    expect(conAlerta).toContain('Saldo de gavetas')
    expect(conAlerta).toContain('$500,00')
    expect(conAlerta).toContain('Saldo físico declarado')
    expect(conAlerta).toContain('$420,00')
    expect(conAlerta).toContain('Diferencia de integridad')
    expect(conAlerta).toContain('-$80,00')
  })

  it('muestra estado de carga mientras se consulta el detalle de la alerta', () => {
    alertaState = { isPending: true, isError: false, data: undefined }
    const salida = html('ALERTA_INTEGRIDAD', true)
    expect(salida).toContain('Cargando el detalle de la alerta…')
  })

  it('con atm-operar ofrece «Solicitar reingreso» con motivo opcional (máx 300) y llama a la mutación', () => {
    alertaState = { ...alertaPorDefecto }
    mutateReingreso.mockClear()
    dialogoMock.mockClear()
    reingresoState = { isPending: false, isError: false, isSuccess: false, mutate: mutateReingreso }

    const salida = html('ALERTA_INTEGRIDAD', true)
    expect(salida).toContain('Solicitar reingreso</button>')
    expect(salida).toContain('&quot;obligatorio&quot;:false,&quot;maximo&quot;:300')
    expect(salida).toContain('doble control')

    const dialogo = dialogoMock.mock.calls.at(-1)?.[0]
    expect(dialogo).toBeDefined()
    dialogo?.onConfirmar('Verificado en sitio')
    expect(mutateReingreso).toHaveBeenCalledWith({ id: 9, motivo: 'Verificado en sitio' }, expect.any(Object))

    dialogo?.onConfirmar(undefined)
    expect(mutateReingreso).toHaveBeenCalledWith({ id: 9, motivo: undefined }, expect.any(Object))
  })

  it('sin atm-operar no ofrece el botón de solicitar reingreso', () => {
    alertaState = { ...alertaPorDefecto }
    const salida = html('ALERTA_INTEGRIDAD', false)
    expect(salida).toContain('Alerta de integridad')
    expect(salida).not.toContain('Solicitar reingreso</button>')
  })

  it('tras solicitar reingreso muestra confirmación de solicitud pendiente de aprobación', () => {
    alertaState = { ...alertaPorDefecto }
    reingresoState = {
      isPending: false,
      isError: false,
      isSuccess: true,
      data: { idSolicitud: 77, estado: 'Pendiente', requiereAprobacion: true },
      mutate: mutateReingreso,
    }
    const salida = html('ALERTA_INTEGRIDAD', true)
    expect(salida).toContain('Solicitud #77 enviada: quedó pendiente de aprobación (doble control)')
    expect(salida).not.toContain('Solicitar reingreso</button>')
  })
})
