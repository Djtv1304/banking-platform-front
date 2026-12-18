import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiClient } from '@/shared/api'
import { PERMISOS } from '@/shared/lib/permisos'
import { obtenerAlertaIntegridadCuadre, solicitarReingresoCuadre } from '@/features/atm/api/atm.api'
import {
  ESTADOS_CUADRE,
  ETIQUETA_ESTADO_CUADRE,
  alertaIntegridadCuadreSchema,
  cuadreSchema,
  solicitudEfectivoSchema,
} from '@/features/atm/api/atm.contract'
import { accesoAtm, formatearMonto } from '@/features/atm/lib/acceso'
import { armarAlta, armarEdicion, armarSolicitud } from '@/features/atm/lib/formularios'

describe('acceso a cajeros', () => {
  it('el cajero de ventanilla, sin permisos atm-*, no ve nada', () => {
    expect(accesoAtm([])).toEqual({ consultar: false, operar: false, administrar: false })
  })
  it('el auditor y el contador (atm-consultar) consultan pero no operan', () => {
    expect(accesoAtm([PERMISOS.atmConsultar])).toEqual({ consultar: true, operar: false, administrar: false })
  })
  it('el supervisor (consultar y operar) no administra', () => {
    expect(accesoAtm([PERMISOS.atmConsultar, PERMISOS.atmOperar])).toEqual({ consultar: true, operar: true, administrar: false })
  })
  it('los permisos de otros módulos no abren ATM', () => {
    expect(accesoAtm([PERMISOS.productosConsultar]).consultar).toBe(false)
  })
})

describe('contrato', () => {
  it('acepta un cuadre pendiente sin conteo físico', () => {
    const r = cuadreSchema.safeParse({ idCuadreATM: 1, idATM: 2, saldoInicial: 100, totalDepositos: 0, totalRetiros: 0, saldoFinalTeorico: 100, estadoCuadre: 'PENDIENTE_ARQUEO', idUsuarioResponsable: 3 })
    expect(r.success).toBe(true)
  })
  it('rechaza un estado de cuadre desconocido', () => {
    expect(cuadreSchema.safeParse({ idCuadreATM: 1, idATM: 2, saldoInicial: 1, totalDepositos: 0, totalRetiros: 0, saldoFinalTeorico: 1, estadoCuadre: 'X', idUsuarioResponsable: 3 }).success).toBe(false)
  })
  it('rechaza una solicitud sin tipo válido', () => {
    expect(solicitudEfectivoSchema.safeParse({ idSolicitud: 1, idATM: 1, idBoveda: 1, tipo: 'Otro', estado: 'Pendiente', monto: 1, gavetas: [], solicitadoPor: 1, fechaSolicitud: 'x' }).success).toBe(false)
  })
  it('da formato de moneda y guion si no hay valor', () => {
    expect(formatearMonto(null)).toBe('—')
    expect(formatearMonto(12.5)).toContain('12,50')
    expect(formatearMonto(-20)).toBe('-$20,00')
  })
})

const ALTA = { codigoATM: 'ATM00001', codigoAdquirente: '12345', tipoTerminal: 'ATM' as const, idCanal: '2', fechaInstalacion: '2026-12-01', idAgencia: '', ubicacion: '  ', numeroSerieATM: '' }

describe('formularios de cajeros (E10-02 y E10-03)', () => {
  it('solo con atm-administrar se da de alta y configura', () => {
    expect(accesoAtm([PERMISOS.atmAdministrar]).administrar).toBe(true)
    expect(accesoAtm([PERMISOS.atmConsultar, PERMISOS.atmOperar]).administrar).toBe(false)
  })
  it('omite los campos opcionales vacíos en el alta', () => {
    expect(armarAlta(ALTA)).toEqual({ codigoATM: 'ATM00001', codigoAdquirente: '12345', tipoTerminal: 'ATM', idCanal: 2, fechaInstalacion: '2026-12-01' })
  })
  it('rechaza códigos con formato inválido', () => {
    expect(armarAlta({ ...ALTA, codigoATM: 'ATM1' })).toBeNull()
    expect(armarAlta({ ...ALTA, codigoAdquirente: '123' })).toBeNull()
    expect(armarEdicion({ ubicacion: '', numeroSerieATM: '', codigoAdquirente: '1' })).toBeNull()
  })
  it('la solicitud lleva solo las gavetas con piezas', () => {
    expect(armarSolicitud('7', { 1: '100', 2: '', 3: '0' }, ' ')).toEqual({ idBoveda: 7, gavetas: [{ numeroGaveta: 1, cantidad: 100 }] })
    expect(armarSolicitud('', { 1: '100' }, '')).toBeNull()
    expect(armarSolicitud('7', { 1: '1.5' }, '')).toBeNull()
  })
})

describe('liquidación de redes', () => {
  it('valida extensión y tamaño del archivo', async () => {
    const { validarArchivoLiquidacion } = await import('@/features/atm/lib/acceso')
    expect(validarArchivoLiquidacion({ name: 'a.CSV', size: 10 }, 100)).toBeNull()
    expect(validarArchivoLiquidacion({ name: 'a.xlsx', size: 10 }, 100)).toMatch(/CSV/)
    expect(validarArchivoLiquidacion({ name: 'a.csv', size: 101 }, 100)).toMatch(/máximo/)
    expect(validarArchivoLiquidacion({ name: 'a.csv', size: 0 }, 100)).toMatch(/vacío/)
  })
  it('el contrato exige montos con dos decimales', async () => {
    const { paginaPartidasSchema } = await import('@/features/atm/api/atm.contract')
    const base = { items: [], page: 1, pageSize: 1, total: 0 }
    expect(paginaPartidasSchema.safeParse({ ...base, abiertasPorRed: [{ idRed: 1, codigoRed: 'VISA', porCobrar: '1.00', porPagar: '0.00' }] }).success).toBe(true)
    expect(paginaPartidasSchema.safeParse({ ...base, abiertasPorRed: [{ idRed: 1, codigoRed: 'VISA', porCobrar: 1, porPagar: '0.00' }] }).success).toBe(false)
  })
})

describe('piezasEnDescargaPendiente', () => {
  const base = { idATM: 1, idBoveda: 1, monto: 10, solicitadoPor: 1, fechaSolicitud: '2026-12-16T10:00:00' }
  it('suma solo las descargas pendientes por gaveta', async () => {
    const { piezasEnDescargaPendiente } = await import('@/features/atm/lib/formularios')
    const piezas = piezasEnDescargaPendiente([
      { ...base, idSolicitud: 1, tipo: 'Descarga', estado: 'Pendiente', gavetas: [{ numeroGaveta: 1, cantidad: 3 }] },
      { ...base, idSolicitud: 2, tipo: 'Descarga', estado: 'Pendiente', gavetas: [{ numeroGaveta: 1, cantidad: 2 }, { numeroGaveta: 2, cantidad: 1 }] },
      { ...base, idSolicitud: 3, tipo: 'Descarga', estado: 'Confirmada', gavetas: [{ numeroGaveta: 1, cantidad: 9 }] },
      { ...base, idSolicitud: 4, tipo: 'Abastecimiento', estado: 'Pendiente', gavetas: [{ numeroGaveta: 1, cantidad: 9 }] },
    ])
    expect(piezas.get(1)).toBe(5)
    expect(piezas.get(2)).toBe(1)
  })
  it('el estado I se muestra como inactivo (fuera de servicio)', async () => {
    const { ETIQUETA_ESTADO_TERMINAL } = await import('@/features/atm/api/atm.contract')
    expect(ETIQUETA_ESTADO_TERMINAL.I).toBe('Inactivo (fuera de servicio)')
  })
})

describe('alerta de integridad y reingreso de cuadre', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('incluye ALERTA_INTEGRIDAD en los estados y etiquetas de cuadre', () => {
    expect(ESTADOS_CUADRE).toContain('ALERTA_INTEGRIDAD')
    expect(ETIQUETA_ESTADO_CUADRE.ALERTA_INTEGRIDAD).toBe('Alerta de integridad')
    expect(cuadreSchema.safeParse({
      idCuadreATM: 9,
      idATM: 1,
      saldoInicial: 100,
      totalDepositos: 0,
      totalRetiros: 0,
      saldoFinalTeorico: 100,
      estadoCuadre: 'ALERTA_INTEGRIDAD',
      idUsuarioResponsable: 3,
    }).success).toBe(true)
  })

  it('valida alertaIntegridadCuadreSchema con montos como texto o número', () => {
    const r = alertaIntegridadCuadreSchema.safeParse({
      idCuadreATM: 9,
      idATM: 1,
      estadoCuadre: 'ALERTA_INTEGRIDAD',
      alarmaIntegridad: true,
      saldoGavetasArqueo: '500.00',
      saldoFisicoDeclarado: 420,
      diferenciaIntegridad: '-80.00',
      saldoFinalTeorico: '500.00',
    })
    expect(r.success).toBe(true)
    if (r.success) {
      expect(r.data.saldoGavetasArqueo).toBe(500)
      expect(r.data.diferenciaIntegridad).toBe(-80)
    }
    expect(alertaIntegridadCuadreSchema.safeParse({
      idCuadreATM: 9,
      idATM: 1,
      estadoCuadre: 'ALERTA_INTEGRIDAD',
      alarmaIntegridad: true,
      saldoGavetasArqueo: '',
      saldoFisicoDeclarado: 420,
      diferenciaIntegridad: -80,
      saldoFinalTeorico: 500,
    }).success).toBe(false)
  })

  it('obtenerAlertaIntegridadCuadre consulta el endpoint ATM20 y valida la respuesta', async () => {
    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValue({
      status: 200,
      data: {
        idCuadreATM: 9,
        idATM: 1,
        estadoCuadre: 'ALERTA_INTEGRIDAD',
        alarmaIntegridad: true,
        saldoGavetasArqueo: '500.00',
        saldoFisicoDeclarado: 420,
        diferenciaIntegridad: -80,
        saldoFinalTeorico: 500,
      },
    })
    const res = await obtenerAlertaIntegridadCuadre(9)
    expect(getSpy).toHaveBeenCalledWith('/api/v1/atm/cuadres/9/alerta-integridad', { signal: undefined })
    expect(res.saldoGavetasArqueo).toBe(500)
    expect(res.diferenciaIntegridad).toBe(-80)
  })

  it('solicitarReingresoCuadre envía motivo opcional al endpoint ATM21 y valida 202', async () => {
    const postSpy = vi.spyOn(apiClient, 'post').mockResolvedValue({
      status: 202,
      data: { idSolicitud: 77, estado: 'Pendiente', requiereAprobacion: true },
    })

    const conMotivo = await solicitarReingresoCuadre(9, '  Error de conteo  ')
    expect(postSpy).toHaveBeenCalledWith('/api/v1/atm/cuadres/9/reingreso', { motivo: 'Error de conteo' })
    expect(conMotivo).toEqual({ idSolicitud: 77, estado: 'Pendiente', requiereAprobacion: true })

    await solicitarReingresoCuadre(9, '   ')
    expect(postSpy).toHaveBeenLastCalledWith('/api/v1/atm/cuadres/9/reingreso', {})
  })
})
