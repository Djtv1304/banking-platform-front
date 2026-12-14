import { beforeEach, describe, expect, it, vi } from 'vitest'

import { crearConcepto, editarConcepto, editarTipoAsiento, listarConceptos, listarTiposAsiento } from '@/features/contabilidad/api/tipos-conceptos.api'
import { apiClient } from '@/shared/api'

vi.mock('@/shared/api', async importOriginal => ({
  ...(await importOriginal<typeof import('@/shared/api')>()),
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}))

const tipo = {
  idTipoAsiento: 3, codigo: 'CAJA_DEPOSITO', nombre: 'Depósito en ventanilla', descripcion: 'Depósito en efectivo', esManual: false,
  modulo: null, requiereAprobacion: false, tienePlantillaVigente: true, estado: 'Activo',
}
const concepto = { idConceptoContable: 7, codigo: 'PAGO_SERVICIOS', detalle: 'Pago de servicios', estado: 'Activo', tieneAsientos: false }

beforeEach(() => vi.clearAllMocks())

describe('tipos de asiento y conceptos (E2-04)', () => {
  it('lee las dos listas, también un tipo sin módulo', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: [tipo], status: 200 }).mockResolvedValueOnce({ data: [concepto], status: 200 })
    await expect(listarTiposAsiento()).resolves.toEqual([tipo])
    await expect(listarConceptos()).resolves.toEqual([concepto])
    expect(vi.mocked(apiClient.get).mock.calls.flat()).toEqual(['/api/v1/contabilidad/tipos-asiento', '/api/v1/contabilidad/conceptos'])
  })

  it('un estado desconocido es un error de contrato', async () => {
    vi.mocked(apiClient.get).mockResolvedValueOnce({ data: [{ ...concepto, estado: 'A' }], status: 200 })
    await expect(listarConceptos()).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })

  it('edita con PATCH por id y crea conceptos con POST', async () => {
    vi.mocked(apiClient.patch).mockResolvedValueOnce({ data: tipo, status: 200 }).mockResolvedValueOnce({ data: concepto, status: 200 })
    vi.mocked(apiClient.post).mockResolvedValueOnce({ data: concepto, status: 201 })
    await editarTipoAsiento(3, { estado: 'Inactivo' })
    await editarConcepto(7, { detalle: 'Otro' })
    await crearConcepto({ codigo: 'PAGO_SERVICIOS', detalle: 'Pago de servicios' })
    expect(apiClient.patch).toHaveBeenCalledWith('/api/v1/contabilidad/tipos-asiento/3', { estado: 'Inactivo' })
    expect(apiClient.patch).toHaveBeenCalledWith('/api/v1/contabilidad/conceptos/7', { detalle: 'Otro' })
    expect(apiClient.post).toHaveBeenCalledWith('/api/v1/contabilidad/conceptos', { codigo: 'PAGO_SERVICIOS', detalle: 'Pago de servicios' })
  })
})
