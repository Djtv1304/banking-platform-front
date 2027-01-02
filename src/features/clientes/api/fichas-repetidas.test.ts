import { AxiosHeaders } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiClient } from '@/shared/api'
import { buscarParecidas, CLASES_FICHA, compararFichas, solicitarUnion } from '@/features/clientes/api/fichas-repetidas'

const respuesta = (data: unknown, status = 200) =>
  ({ data, status, statusText: 'OK', headers: {}, config: { headers: new AxiosHeaders() } })
const cantidades = Object.fromEntries(CLASES_FICHA.map((clase) => [clase, 0]))
const ficha = (idCliente: number) => ({
  idCliente, tipoCliente: 'Natural', nombre: 'PRUEBA Uno', tipoDocumento: 'CED', documento: '******4065', estado: 'Activo',
  idAgenciaRegistro: null, fechaRegistro: '2026-11-06T10:00:00Z', cantidades,
})
afterEach(() => vi.restoreAllMocks())

describe('CLI-I02 · fichas parecidas y unión', () => {
  // REQ asvs 14.2.1 — los datos personales van en el cuerpo, nunca en la URL.
  it('consulta los parecidos por el cuerpo', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue(respuesta({
      fichas: [{ idCliente: 7, nombre: 'PRUEBA Uno', identificacion: '******4065', estado: 'Activo', idAgenciaRegistro: '001', coincidencias: ['NACIMIENTO'] }],
    }))
    const datos = { nombres: 'Prueba', apellidos: 'Uno', fechaNacimiento: '1990-01-01' }
    await expect(buscarParecidas(datos)).resolves.toMatchObject([{ idCliente: 7, coincidencias: ['NACIMIENTO'] }])
    expect(post).toHaveBeenCalledWith('/api/v1/clientes/validaciones/parecidos', datos)
  })

  it('compara poniendo primero la ficha que se cierra', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue(respuesta({
      repetida: ficha(10), principal: ficha(20), estadoResultante: 'Activo', reevaluarRiesgo: false, impedimentos: [],
    }))
    await expect(compararFichas(10, 20)).resolves.toMatchObject({ repetida: { idCliente: 10 }, principal: { idCliente: 20 } })
    expect(get).toHaveBeenCalledWith('/api/v1/clientes/10/fusion/20', { signal: undefined })
  })

  it('pide la unión sobre la ficha que se cierra y devuelve la solicitud', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue(respuesta({ idSolicitud: 31, estado: 'Pendiente', requiereAprobacion: true }, 202))
    await expect(solicitarUnion({ idRepetida: 10, idPrincipal: 20, motivo: 'PRUEBA' })).resolves.toBe(31)
    expect(post).toHaveBeenCalledWith('/api/v1/clientes/10/fusion', { idClientePrincipal: 20, motivo: 'PRUEBA' })
  })

  it('rechaza una respuesta que no es la esperada', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue(respuesta('<!doctype html>'))
    await expect(compararFichas(10, 20)).rejects.toMatchObject({ code: 'respuesta_invalida' })
  })
})
