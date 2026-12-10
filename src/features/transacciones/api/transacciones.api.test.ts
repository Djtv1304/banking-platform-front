import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/shared/api', async (original) => ({
  ...(await original<typeof import('@/shared/api')>()),
  apiClient: { get: vi.fn(), post: vi.fn() },
}))

import { apiClient } from '@/shared/api'
import { reversoSchema } from '@/features/transacciones/api/transacciones.contract'
import { obtenerTransaccion, reversarTransaccion } from '@/features/transacciones/api/transacciones.api'

const post = vi.mocked(apiClient.post)
const get = vi.mocked(apiClient.get)

beforeEach(() => {
  post.mockReset()
  get.mockReset()
})

describe('reverso (TRX-03)', () => {
  it('envía el motivo recortado y devuelve la transacción espejo', async () => {
    post.mockResolvedValue({ data: { idTransaccion: 42, tipoOperacion: 'Reverso', idTransaccionRelacionada: 41, estado: 'Completada' }, status: 201 })
    const body = reversoSchema.parse({ motivo: '  Monto equivocado  ' })
    const espejo = await reversarTransaccion(41, body)
    expect(post).toHaveBeenCalledWith('/api/v1/transacciones/41/reverso', { motivo: 'Monto equivocado' })
    expect(espejo).toMatchObject({ tipo: 'aplicado', espejo: { idTransaccion: 42, idTransaccionRelacionada: 41 } })
  })

  it('con E7-08 el reverso queda pendiente de aprobación (202)', async () => {
    post.mockResolvedValue({ data: { idSolicitud: 77, estado: 'Pendiente', requiereAprobacion: true }, status: 202 })
    await expect(reversarTransaccion(41, { motivo: 'x' })).resolves.toEqual({ tipo: 'solicitado', idSolicitud: 77 })
  })

  it('si el reverso quedó hecho pero la respuesta no se lee, no falla', async () => {
    post.mockResolvedValue({ data: { inesperado: true }, status: 201 })
    await expect(reversarTransaccion(41, { motivo: 'x' })).resolves.toEqual({ tipo: 'aplicado', espejo: null })
  })

  it('el motivo es obligatorio y llega hasta 300 caracteres', () => {
    expect(reversoSchema.safeParse({ motivo: '   ' }).success).toBe(false)
    expect(reversoSchema.safeParse({ motivo: 'a'.repeat(300) }).success).toBe(true)
    expect(reversoSchema.safeParse({ motivo: 'a'.repeat(301) }).success).toBe(false)
  })
})

describe('detalle ampliado (TRX-02, E7-12)', () => {
  // Forma de transacciones/detalle.py: un depósito en ventanilla con comisión gravada
  const detalle = {
    idTransaccion: 41,
    tipoTransaccion: 'Deposito',
    tipoOperacion: 'Normal',
    estado: 'Completada',
    monto: 120.5,
    idJornadaCaja: 9,
    motivoReverso: null,
    movimientosCuenta: [{ idMovimiento: 1, idCuenta: 7, tipoMovimiento: 'C', rolCuenta: 'Destino', monto: 120.5 }],
    movimientosCaja: [{ idMovimientoCaja: 3, idJornadaCaja: 9, codigoTipoMovimiento: 'DEPOSITO', naturaleza: 'I', monto: 120.5 }],
    comisiones: [
      {
        idComision: 5,
        montoAplicado: 1.15,
        impuesto: { tratamiento: 'GRAVADA', baseImponible: 1, porcentaje: 15, monto: 0.15 },
        exonerada: false,
        motivoExoneracion: null,
        idTransaccionCobro: 42,
      },
    ],
    asientos: [{ idAsientoContable: 88, numeroAsiento: 'AS-000088', fechaAsiento: '2026-12-09', estado: 'CONTABILIZADO', total: 120.5 }],
    persona: { rol: 'Tercero', nombre: 'Ana Pérez', tipoDocumento: 'CED', documentoEnmascarado: '****5675', documentoVerificado: true, declaraOrigenFondos: false },
    aprobacion: null,
    reverso: null,
    impresiones: { total: 2, reimpresiones: 1 },
  }

  it('lee el detalle completo del back', async () => {
    get.mockResolvedValue({ data: detalle, status: 200 })
    const trx = await obtenerTransaccion(41)
    expect(get).toHaveBeenCalledWith('/api/v1/transacciones/41', expect.objectContaining({ params: undefined }))
    expect(trx.comisiones[0].impuesto?.porcentaje).toBe(15)
    expect(trx.persona?.documentoEnmascarado).toBe('****5675')
    expect(trx.asientos[0].numeroAsiento).toBe('AS-000088')
  })

  it('sin las listas del detalle ampliado sigue mostrando la transacción', async () => {
    get.mockResolvedValue({ data: { idTransaccion: 41, estado: 'Completada' }, status: 200 })
    await expect(obtenerTransaccion(41)).resolves.toMatchObject({ idTransaccion: 41, movimientosCuenta: [], comisiones: [], asientos: [] })
  })

  it('una respuesta que no cuadra con el contrato se informa como tal', async () => {
    get.mockResolvedValue({ data: { ...detalle, persona: { rol: 'Titular' } }, status: 200 })
    await expect(obtenerTransaccion(41)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })
})
