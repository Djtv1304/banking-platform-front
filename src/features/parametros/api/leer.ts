import type { z } from 'zod'

import { ApiError } from '@/shared/api'

/** Valida una respuesta del servidor; si no cumple el contrato, falla con `codigo` en vez de pintar datos a medias */
export function leer<T extends z.ZodType>(schema: T, data: unknown, status: number, codigo = 'respuesta_invalida'): z.infer<T> {
  const r = schema.safeParse(data)
  if (!r.success) throw new ApiError('No pudimos leer la respuesta del servidor.', status, codigo)
  return r.data
}
