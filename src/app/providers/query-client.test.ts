import { onlineManager, MutationObserver } from '@tanstack/react-query'
import { afterEach, expect, it, vi } from 'vitest'

import { queryClient, reintentarConsulta } from '@/app/providers/query-client'
import { ApiError } from '@/shared/api'

afterEach(() => { onlineManager.setOnline(true); queryClient.clear() })

it('reintenta una vez lo que pudo ser un corte, no lo que se repetiría igual', () => {
  const error = (status: number | null, code = 'x') => new ApiError('m', status, code)
  expect(reintentarConsulta(0, error(503))).toBe(true)
  expect(reintentarConsulta(0, error(null, 'network_error'))).toBe(true)
  expect(reintentarConsulta(1, error(503))).toBe(false)
  expect(reintentarConsulta(0, error(404))).toBe(false)
  expect(reintentarConsulta(0, error(null, 'tiempo_agotado'))).toBe(false)
})

it('sin conexión, una operación falla en el momento: no se queda en espera para enviarse sola después', async () => {
  onlineManager.setOnline(false)
  const enviar = vi.fn().mockRejectedValue(new ApiError('Sin red', null, 'network_error'))
  await expect(new MutationObserver(queryClient, { mutationFn: enviar }).mutate(undefined)).rejects.toThrow('Sin red')
  onlineManager.setOnline(true)
  await queryClient.resumePausedMutations()
  expect(enviar).toHaveBeenCalledOnce()
})

it('sin conexión, una consulta muestra el error en vez de quedarse cargando', async () => {
  onlineManager.setOnline(false)
  const queryFn = vi.fn().mockRejectedValue(new ApiError('Sin red', null, 'network_error'))
  await expect(queryClient.fetchQuery({ queryKey: ['prueba'], queryFn })).rejects.toThrow('Sin red')
})
