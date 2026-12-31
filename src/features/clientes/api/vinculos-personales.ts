import { z } from 'zod'
import { apiClient } from '@/shared/api'
import { CLIENTES_ENDPOINTS } from '@/features/clientes/api/clientes.contract'

const tipoSchema = z.enum(['Conyuge', 'Referencia', 'SujetoCupo', 'Vinculado', 'Consanguinidad', 'Afinidad'])
const vinculoSchema = z.object({
  idRelacion: z.number(), idClienteRelacionado: z.number(), tipo: tipoSchema,
  grado: z.number().int().min(1).max(4).nullish(),
  nombre: z.string(), fechaInicio: z.iso.date(), fechaFin: z.iso.date().nullable(),
})

export type TipoVinculoPersonal = z.infer<typeof tipoSchema>
export type VinculoPersonal = z.infer<typeof vinculoSchema>
type AltaVinculo = { tipo: TipoVinculoPersonal; idClienteRelacionado: number; fechaInicio: string; grado?: number }

const ruta = (id: number) => `${CLIENTES_ENDPOINTS.detalle(id)}/relaciones/personales`

export async function listarVinculosPersonales(id: number, signal?: AbortSignal) {
  const { data } = await apiClient.get<unknown>(ruta(id), { signal })
  return z.array(vinculoSchema).parse(data)
}

export async function agregarVinculoPersonal(id: number, datos: AltaVinculo) {
  await apiClient.post(ruta(id), datos)
}

export async function finalizarVinculoPersonal(id: number, relacion: number, fechaFin: string) {
  await apiClient.post(`${ruta(id)}/${relacion}/fin`, { fechaFin })
}
