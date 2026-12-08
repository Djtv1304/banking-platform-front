import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import { paginaTransaccionesSchema } from '@/features/transacciones/api/transacciones.contract'
import {
  admiteReverso,
  alternarOrden,
  armarParametros,
  diaLocal,
  erroresFiltros,
  etiquetaTipo,
  filaTransaccion,
  filtrosIniciales,
  mensajeError,
  ORDEN_INICIAL,
  resumenPaginacion,
  tonoEstado,
  totalPaginas,
} from '@/features/transacciones/lib/transacciones'

const TRANSACCION = {
  idTransaccion: 41,
  numeroComprobante: 'CMP-000041',
  registroUnico: null,
  mti: null,
  stan: null,
  rrn: null,
  tipoOperacion: 'Normal',
  tipoTransaccion: 'Deposito',
  idCuenta: 7,
  idCuentaDestino: null,
  idTarjeta: null,
  idCanal: 2,
  idTerminal: null,
  idAgencia: '001',
  idJornadaCaja: 9,
  idTransaccionRelacionada: null,
  monto: 125.5,
  codigoRespuesta: '00',
  estado: 'Completada',
  idFechaContable: 3,
  fechaHoraSistema: '2026-12-05T09:15:00-05:00',
  creadoPor: 12,
}

const RECHAZO = {
  idRechazoSinCuenta: 5,
  cuentaSolicitada: 999,
  tipoTransaccion: 'Retiro',
  idCanal: null,
  idAgencia: '001',
  idJornadaCaja: 9,
  monto: 20,
  codigoRespuesta: '14',
  estado: 'Rechazada',
  fechaHoraSistema: '2026-12-05T10:00:00-05:00',
  creadoPor: 12,
}

describe('filtros de la búsqueda (TRX-01)', () => {
  it('abre con el día de hoy en el calendario local', () => {
    const noche = new Date(2026, 11, 5, 23, 30)
    expect(diaLocal(noche)).toBe('2026-12-05')
    expect(filtrosIniciales(noche)).toMatchObject({ desde: '2026-12-05', hasta: '2026-12-05', idAgencia: '', estado: '' })
  })

  it('exige las dos fechas, días reales y en orden', () => {
    expect(erroresFiltros({ desde: '2026-12-01', hasta: '2026-12-05' })).toEqual({})
    expect(erroresFiltros({ desde: '', hasta: '2026-12-05' })).toHaveProperty('desde')
    expect(erroresFiltros({ desde: '2026-02-30', hasta: '2026-12-05' })).toHaveProperty('desde')
    expect(erroresFiltros({ desde: '2026-12-05', hasta: '' })).toHaveProperty('hasta')
    expect(erroresFiltros({ desde: '2026-12-06', hasta: '2026-12-05' }).hasta).toContain('anterior')
  })

  it('envía solo los filtros con valor, la página y el orden', () => {
    const filtros = { ...filtrosIniciales(new Date(2026, 11, 5)), estado: 'Rechazada', idCanal: '2' }
    expect(armarParametros(filtros, 3, ORDEN_INICIAL)).toEqual({
      desde: '2026-12-05',
      hasta: '2026-12-05',
      page: '3',
      pageSize: '20',
      sort: 'fechaHoraSistema,desc',
      estado: 'Rechazada',
      idCanal: '2',
    })
  })

  it('la misma columna invierte el orden y otra empieza de mayor a menor', () => {
    expect(alternarOrden(ORDEN_INICIAL, 'fechaHoraSistema')).toEqual({ campo: 'fechaHoraSistema', direccion: 'asc' })
    expect(alternarOrden({ campo: 'fechaHoraSistema', direccion: 'asc' }, 'monto')).toEqual({ campo: 'monto', direccion: 'desc' })
  })
})

describe('filas de la lista', () => {
  it('lee transacciones y rechazos sin cuenta en la misma página', () => {
    const pagina = paginaTransaccionesSchema.parse({ items: [TRANSACCION, RECHAZO], page: 1, pageSize: 20, total: 2 })
    const [trx, rechazo] = pagina.items.map(filaTransaccion)
    expect(trx).toMatchObject({ clave: 'trx-41', idTransaccion: 41, comprobante: 'CMP-000041', idCuenta: 7, cuentaSolicitada: null, monto: 125.5 })
    expect(rechazo).toMatchObject({ clave: 'rechazo-5', idTransaccion: null, comprobante: '—', idCuenta: null, cuentaSolicitada: 999, estado: 'Rechazada' })
  })

  it('nombra los tipos y colorea los estados', () => {
    expect(etiquetaTipo('Deposito')).toBe('Depósito')
    expect(etiquetaTipo('Pago_Credito')).toBe('Pago de crédito')
    expect(etiquetaTipo('Otro_Tipo')).toBe('Otro Tipo')
    expect(tonoEstado('Completada')).toBe('exito')
    expect(tonoEstado('Reversada')).toBe('advertencia')
    expect(tonoEstado(null)).toBe('neutro')
  })

  it('resume la paginación', () => {
    expect(resumenPaginacion(2, 45)).toBe('21–40 de 45')
    expect(resumenPaginacion(1, 0)).toBe('Sin resultados')
    expect(totalPaginas(45)).toBe(3)
    expect(totalPaginas(0)).toBe(1)
  })
})

describe('mensajes de error', () => {
  it('traduce los códigos de TRX-01 y TRX-02', () => {
    expect(mensajeError(new ApiError('x', 403, 'SIN_ACCESO_AGENCIA'))).toBe('Solo puedes consultar las transacciones de tu agencia.')
    expect(mensajeError(new ApiError('x', 404, 'TRANSACCION_NO_ENCONTRADA'))).toContain('No encontramos')
    expect(mensajeError(new ApiError('x', 403, 'OTRO'))).toBe('Tu rol no tiene permiso para consultar transacciones.')
    expect(mensajeError(new ApiError('Falló el servidor', 500, 'ERROR'))).toBe('Falló el servidor')
  })

  it('traduce los rechazos del reverso (TRX-03)', () => {
    expect(mensajeError(new ApiError('x', 409, 'TRANSACCION_YA_REVERSADA'))).toBe('Esta transacción ya fue reversada.')
    expect(mensajeError(new ApiError('x', 409, 'AUTORREVERSO_NO_PERMITIDO'))).toContain('registraste tú')
    expect(mensajeError(new ApiError('x', 409, 'JORNADA_CERRADA'))).toContain('ya se cerró')
    expect(mensajeError(new ApiError('x', 403, 'OTRO'), 'reversar')).toBe('Tu rol no tiene permiso para reversar transacciones.')
  })
})

describe('qué se puede reversar', () => {
  it('solo una operación normal y completada', () => {
    expect(admiteReverso({ estado: 'Completada', tipoOperacion: 'Normal' })).toBe(true)
    expect(admiteReverso({ estado: 'Reversada', tipoOperacion: 'Normal' })).toBe(false)
    expect(admiteReverso({ estado: 'Completada', tipoOperacion: 'Reverso' })).toBe(false)
    expect(admiteReverso({ estado: 'Rechazada', tipoOperacion: 'Normal' })).toBe(false)
  })
})
