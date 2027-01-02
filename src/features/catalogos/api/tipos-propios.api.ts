import { z } from 'zod'

import { ApiError, apiClient } from '@/shared/api'

/*
 * PAR-I04 (#873) · /catalogos/tipos-transaccion-propios (Backend/app/modules/catalogos/tipos_transaccion.py).
 * Cada tipo nace de Depósito o de Retiro y hereda su autorización, límites, asiento, comprobante y reverso.
 * ADMIN crea y edita; ASESOR y SUPERVISOR consultan. El código y el tipo base no cambian, y el PUT lleva la versión leída.
 */
const BASE = '/api/v1/catalogos/tipos-transaccion-propios'

const tipoBase = z.enum(['Deposito', 'Retiro'])
export type TipoBase = z.infer<typeof tipoBase>

const tipoPropioSchema = z.object({
  codigo: z.string(),
  nombre: z.string(),
  tipoBase,
  activo: z.boolean(),
  version: z.number().int().positive(),
  idCanales: z.array(z.number().int()),
  /** Vacío: lo admiten todas las cuentas */
  idSubProductos: z.array(z.number().int()),
})
export type TipoPropio = z.infer<typeof tipoPropioSchema>

const tiposPropiosSchema = z.object({
  tipos: z.array(tipoPropioSchema),
  canalesDisponibles: z.array(z.object({
    idCanal: z.number().int(),
    codigo: z.string(),
    nombre: z.string(),
    tiposBase: z.array(tipoBase),
  })),
})
export type TiposPropios = z.infer<typeof tiposPropiosSchema>

export type GuardarTipoPropio = Omit<TipoPropio, 'version'> & { version?: number }

export async function listarTiposPropios(signal?: AbortSignal): Promise<TiposPropios> {
  const { data, status } = await apiClient.get<unknown>(BASE, { signal })
  const leido = tiposPropiosSchema.safeParse(data)
  if (!leido.success) throw new ApiError('No pudimos leer los tipos de transacción. Inténtalo más tarde.', status, 'respuesta_invalida')
  return leido.data
}

/** Con `version` edita; sin ella, crea (un tipo nuevo nace activo) */
export async function guardarTipoPropio({ codigo, tipoBase: base, activo, version, ...reglas }: GuardarTipoPropio) {
  if (version === undefined) await apiClient.post(BASE, { ...reglas, codigo, tipoBase: base })
  else await apiClient.put(`${BASE}/${encodeURIComponent(codigo)}`, { ...reglas, activo, version })
}
