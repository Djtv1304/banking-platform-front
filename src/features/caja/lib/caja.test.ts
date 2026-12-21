import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import {
  mensajeErrorAporte, mensajeErrorCaja, mensajeErrorDeposito, mensajeErrorSeries, mensajeSolicitudFallida, operacionSinConfirmar,
  seriesRechazadas,
} from '@/features/caja/api/caja.api'
import { abrirJornadaSchema, jornadaSchema, paginaMovimientosCajaSchema } from '@/features/caja/api/caja.contract'
import { etiquetaTipoMovimiento, montoConSigno, nombreVentanilla, tieneComprobante, totalDotado } from '@/features/caja/lib/formato'

describe('contrato de caja', () => {
  it('lee la jornada del backend con la hora de Ecuador y sin cierre', () => {
    const jornada = jornadaSchema.parse({
      idJornadaCaja: 7,
      idUsuario: 3,
      idCajaFisica: 2,
      idAgencia: '001',
      fechaHoraApertura: '2026-11-26T08:01:00-05:00',
      fechaHoraCierre: null,
      dineroInicial: 0,
      estado: 'ABIERTA',
      observacion: null,
    })
    expect(jornada.estado).toBe('ABIERTA')
  })

  it('lee movimientos con campos opcionales en null', () => {
    const pagina = paginaMovimientosCajaSchema.parse({
      items: [{ idMovimientoCaja: 1, idTransaccion: null, naturaleza: 'I', monto: 500, fechaHora: null, observacion: null }],
      page: 1,
      pageSize: 10,
      total: 1,
    })
    expect(pagina.items).toHaveLength(1)
  })

  it('el body de apertura no admite campos que el backend no conoce', () => {
    expect(abrirJornadaSchema.safeParse({ idCajaFisica: 2, dineroInicial: 0 }).success).toBe(true)
    expect(abrirJornadaSchema.safeParse({ idCajaFisica: 2, dineroInicial: 0, idAgencia: '001' }).success).toBe(false)
    expect(abrirJornadaSchema.safeParse({ idCajaFisica: 2, dineroInicial: -1 }).success).toBe(false)
  })
})

describe('mensajes de la ventanilla', () => {
  it('explica los códigos de negocio de la apertura', () => {
    const conflicto = (codigo: string) => new ApiError('detalle del backend', 409, codigo)
    expect(mensajeErrorCaja(conflicto('CAJA_EN_USO'), 'abrir la jornada')).toMatch(/ya tiene una jornada abierta/)
    expect(mensajeErrorCaja(conflicto('LIMITE_CAJA_PENDIENTE'), 'abrir la jornada')).toContain('límite de efectivo aprobado')
    expect(mensajeErrorCaja(conflicto('LIMITE_CAJA_INSUFICIENTE'), 'abrir la jornada')).toContain('mínimo de apertura')
    expect(mensajeErrorCaja(conflicto('LIMITE_CAJA_EXCEDIDO'), 'abrir la jornada')).toContain('dinero inicial')
    expect(mensajeErrorCaja(conflicto('CAJA_INACTIVA'), 'abrir la jornada')).toMatch(/inactiva/)
    expect(mensajeErrorCaja(conflicto('AGENCIA_NO_ACTIVA'), 'abrir la jornada')).toBe('No puedes abrir la ventanilla porque su agencia está inactiva. Avisa a tu supervisor.')
    expect(mensajeErrorCaja(conflicto('CAJERO_NO_ASIGNADO_A_AGENCIA'), 'abrir la jornada')).toMatch(/agencia principal vigente/)
    expect(mensajeErrorCaja(new ApiError('x', 422, 'CAJA_FISICA_NO_ENCONTRADA'), 'abrir la jornada')).toMatch(/ya no existe/)
    expect(mensajeErrorCaja(new ApiError('x', 404, 'JORNADA_NO_ENCONTRADA'), 'consultar')).toMatch(/No encontramos la jornada/)
    expect(mensajeErrorCaja(new ApiError('x', 403, 'USUARIO_INTERNO_NO_VINCULADO'), 'consultar')).toMatch(/no está habilitado/)
  })

  it('un 403 sin código conocido habla del rol y un 409 desconocido muestra el detalle del backend', () => {
    expect(mensajeErrorCaja(new ApiError('x', 403, 'SIN_PERMISO'), 'abrir la jornada')).toBe('Tu rol no tiene permiso para abrir la jornada.')
    expect(mensajeErrorCaja(new ApiError('detalle del backend', 409, 'OTRO'), 'abrir la jornada')).toBe('detalle del backend')
  })

  it('una respuesta sin confirmar pide revisar antes de reintentar', () => {
    const incierta = new ApiError('No pudimos confirmar la apertura de la jornada.', 200, 'sin_confirmar')
    expect(operacionSinConfirmar(incierta)).toBe(true)
    expect(operacionSinConfirmar(new ApiError('x', 409, 'CAJA_EN_USO'))).toBe(false)
    expect(mensajeErrorCaja(incierta, 'abrir la jornada', true)).toMatch(/Actualiza la pantalla/)
    expect(mensajeErrorCaja(new ApiError('Network Error', null, 'network'), 'abrir la jornada', true)).toMatch(/Actualiza la pantalla/)
    expect(mensajeErrorCaja(new ApiError('trace interno', 503, 'http_503'), 'consultar tu jornada')).not.toMatch(/trace/)
  })

  it('CONFIGURACION_INCOMPLETA es definitiva: no pide revisar si quedó hecha', () => {
    const configuracion = new ApiError('El monto mínimo de apertura supera el límite de efectivo de la caja.', 503, 'CONFIGURACION_INCOMPLETA')
    const incierto = 'No pudimos confirmar si la solicitud se envió.'
    expect(operacionSinConfirmar(configuracion)).toBe(false)
    expect(mensajeErrorCaja(configuracion, 'solicitar dotaciones', incierto)).toMatch(/no se registró/)
    expect(mensajeErrorCaja(configuracion, 'solicitar dotaciones', incierto)).not.toBe(incierto)
    // Otros 5xx y la falta de respuesta siguen siendo inciertos
    expect(operacionSinConfirmar(new ApiError('x', 503, 'http_503'))).toBe(true)
    expect(operacionSinConfirmar(new ApiError('x', 500, 'CONFIGURACION_INCOMPLETA_OTRA'))).toBe(true)
    expect(operacionSinConfirmar(new ApiError('Network Error', null, 'CONFIGURACION_INCOMPLETA'))).toBe(true)
  })

  it('con la función de depósito apagada lo dice, sin mostrar el texto técnico del backend', () => {
    const apagada = new ApiError('La funcion no esta disponible.', 404, 'FUNCION_NO_DISPONIBLE')
    expect(mensajeErrorDeposito(apagada, 'registrar depósitos')).toBe('Los depósitos en ventanilla no están habilitados por ahora.')
    expect(operacionSinConfirmar(apagada)).toBe(false)
    // Los demás códigos siguen con los mensajes comunes de la ventanilla
    const fuera = new ApiError('x', 409, 'FUERA_DE_HORARIO')
    expect(mensajeErrorDeposito(fuera, 'registrar depósitos')).toBe(mensajeErrorCaja(fuera, 'registrar depósitos'))
  })

  it('explica los rechazos de series de billetes (CAJ-10) como definitivos', () => {
    const rechazo = (status: number, codigo: string) => new ApiError('detalle del backend', status, codigo)
    const noCoinciden = rechazo(409, 'SERIES_EFECTIVO_NO_COINCIDEN')
    expect(mensajeErrorDeposito(noCoinciden, 'registrar el depósito')).toBe(
      'Registra una serie distinta por cada billete que la requiere; la operación no se registró. Vuelve a editar para revisarla de nuevo.',
    )
    expect(operacionSinConfirmar(noCoinciden)).toBe(false)
    expect(mensajeErrorDeposito(rechazo(422, 'LIMITE_SERIES_SUPERADO'), 'x')).toMatch(/hasta 1000 series/)
    for (const codigo of ['SERIE_INVALIDA', 'SERIES_REPETIDAS', 'SERIES_NO_COINCIDEN_CON_CANTIDAD', 'SERIES_SUPERAN_MONTO']) {
      const error = rechazo(422, codigo)
      expect(mensajeErrorDeposito(error, 'x')).toMatch(/^Las series de billetes fueron rechazadas.*Vuelve a editar/)
      expect(operacionSinConfirmar(error)).toBe(false)
    }
    // El aporte (E7-10) se prevalida y captura las series como el depósito: el mismo mensaje
    expect(mensajeErrorAporte(noCoinciden, 'x')).toBe(mensajeErrorDeposito(noCoinciden, 'x'))
    expect(mensajeErrorAporte(rechazo(422, 'SERIES_NO_ADMITIDAS_EN_OPERACION'), 'x'))
      .toBe('Los aportes con billetes que requieren serie aún no están habilitados.')
    expect(mensajeErrorAporte(rechazo(422, 'SERIE_INVALIDA'), 'x')).toMatch(/series de billetes fueron rechazadas/)
    // En el cobro de crédito, con la acción de esa pantalla y sin el texto técnico del backend
    const enCobro = (error: ApiError) => mensajeErrorSeries(error, [], 'Pulsa «Revisar efectivo» para revisarla de nuevo.')
    expect(enCobro(noCoinciden)).toBe(
      'Registra una serie distinta por cada billete que la requiere; la operación no se registró. Pulsa «Revisar efectivo» para revisarla de nuevo.',
    )
    expect(enCobro(rechazo(422, 'SERIES_REPETIDAS'))).toMatch(/fueron rechazadas.*Revisar efectivo/)
    expect(enCobro(rechazo(422, 'LIMITE_SERIES_SUPERADO'))).toMatch(/hasta 1000 series/)
    // Lo que no es de series queda para el mensaje propio de cada pantalla
    expect(enCobro(rechazo(409, 'CANCELACION_EFECTIVO_NO_CONFIRMABLE'))).toBeNull()
  })

  it('ubica las piezas que rechazó el backend con 400 DATOS_INVALIDOS', () => {
    const invalido = new ApiError('x', 400, 'DATOS_INVALIDOS', [
      { field: 'piezas.1.series.0', message: 'x' }, { field: 'piezas.0', message: 'x' }, { field: 'monto', message: 'x' },
    ])
    const piezas = [
      { idDenominacion: 12, cantidadDeclarada: 1, series: ['A1'] },
      { idDenominacion: 9, cantidadDeclarada: 1, series: ['B1'] },
    ]
    expect([...seriesRechazadas(invalido, piezas)]).toEqual([9, 12])
    expect(mensajeErrorDeposito(invalido, 'x', false, piezas)).toBe('Corrige las series marcadas y vuelve a confirmar.')
    // Sin las piezas enviadas no hay nada que marcar
    expect(seriesRechazadas(invalido, undefined).size).toBe(0)
    // Sin piezas en los campos sigue el mensaje común
    const otro = new ApiError('x', 400, 'DATOS_INVALIDOS', [{ field: 'monto', message: 'x' }])
    expect(seriesRechazadas(otro, piezas).size).toBe(0)
    expect(mensajeErrorDeposito(otro, 'x', false, piezas)).toBe('Revisa los campos marcados.')
    expect(seriesRechazadas(new ApiError('x', 422, 'X', [{ field: 'piezas.0', message: 'x' }]), piezas).size).toBe(0)
  })

  it('explica la solicitud Fallida porque cambió la política de series', () => {
    const fallida = { idSolicitud: 7, estado: 'Fallida' as const, codigoError: 'SERIES_EFECTIVO_NO_COINCIDEN' }
    expect(mensajeSolicitudFallida(fallida, 'depósito')).toMatch(/El depósito no se registró: haz uno nuevo/)
    expect(mensajeSolicitudFallida({ ...fallida, codigoError: 'OTRO' }, 'depósito')).toBeNull()
    expect(mensajeSolicitudFallida({ ...fallida, estado: 'Ejecutada' }, 'depósito')).toBeNull()
    expect(mensajeSolicitudFallida(undefined, 'depósito')).toBeNull()
  })

  it('explica horario, calendario y cierre contable', () => {
    const conflicto = (codigo: string) => new ApiError('detalle del backend', 409, codigo)
    expect(mensajeErrorCaja(conflicto('FUERA_DE_HORARIO'), 'abrir la jornada')).toMatch(/fuera de su horario/)
    expect(mensajeErrorCaja(conflicto('HORARIO_NO_CONFIGURADO'), 'abrir la jornada')).toMatch(/horario de atención válido/)
    expect(mensajeErrorCaja(conflicto('CALENDARIO_SIN_FECHA'), 'abrir la jornada')).toMatch(/calendario institucional/)
    expect(mensajeErrorCaja(conflicto('DIA_CERRADO'), 'abrir la jornada')).toMatch(/día contable ya está cerrado/)
    expect(mensajeErrorCaja(conflicto('PERIODO_CERRADO'), 'abrir la jornada')).toMatch(/período contable está cerrado/)
  })

  it('la jornada actual trae el mínimo de apertura; las demás consultas no lo necesitan', () => {
    const base = { idJornadaCaja: 7, idUsuario: 3, idCajaFisica: 2, idAgencia: '001', fechaHoraApertura: '2026-12-14T08:00:00-05:00', dineroInicial: 0, estado: 'ABIERTA' }
    expect(jornadaSchema.parse({ ...base, montoMinimoApertura: 500 }).montoMinimoApertura).toBe(500)
    expect(jornadaSchema.parse({ ...base, montoMinimoApertura: null }).montoMinimoApertura).toBeNull()
    expect(jornadaSchema.parse(base).montoMinimoApertura).toBeUndefined()
  })
})

describe('formato de la ventanilla', () => {
  it('suma las dotaciones en centavos', () => {
    expect(totalDotado([{ monto: 0.1 }, { monto: 0.2 }, { monto: null }])).toBe(0.3)
  })

  it('pone el signo según la naturaleza', () => {
    expect(montoConSigno({ naturaleza: 'I', monto: 20 })).toMatch(/^\+/)
    expect(montoConSigno({ naturaleza: 'E', monto: 20 })).toMatch(/^−/)
    expect(montoConSigno({ naturaleza: null, monto: null })).toBe('—')
  })

  it('nombra la ventanilla y el tipo de movimiento aunque falten datos', () => {
    expect(nombreVentanilla({ idCajaFisica: 7, codigoCaja: '  ' })).toBe('Ventanilla 7')
    expect(nombreVentanilla({ idCajaFisica: 7, codigoCaja: 'C01' })).toBe('C01')
    const tipos = [{ idTipoMovimientoCaja: 4, codigo: 'DEP', descripcion: 'Depósito', naturaleza: 'I' as const }]
    expect(etiquetaTipoMovimiento({ idTipoMovimiento: 4, codigoTipoMovimiento: null }, tipos)).toBe('Depósito')
    expect(etiquetaTipoMovimiento({ idTipoMovimiento: 9, codigoTipoMovimiento: 'RET' }, tipos)).toBe('RET')
  })
})

describe('clasificación CAJ-12 de certificados', () => {
  it('conserva el ingreso físico con la etiqueta de negocio y su comprobante', () => {
    const aporte = { idTransaccion: 80, tipoTransaccion: 'Aporte_Certificado', codigoTipoMovimiento: 'DEPOSITO' }
    expect(etiquetaTipoMovimiento(aporte, [])).toBe('Aporte a certificados')
    expect(tieneComprobante(aporte, [])).toBe(true)
    expect(etiquetaTipoMovimiento({ ...aporte, tipoOperacion: 'Reverso' }, [])).toBe('Reverso de aporte a certificados')
  })
})
