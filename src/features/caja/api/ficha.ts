import { z } from 'zod'
import { apiClient } from '@/shared/api'

// eslint-disable-next-line no-restricted-syntax -- Ruta literal del contrato de caja, sin texto visible.
const base = '/api/v1/caja/ficha-socio'
const mascara = z.string().transform(v => /[*•]/.test(v) ? v.replace(/[^*•](?=.{4})/g, '•') : '••••')
const monto = z.union([z.number(), z.string().regex(/^-?\d+(\.\d+)?$/)]).pipe(z.coerce.number())
const imagen = z.string().regex(/^iVBORw0KGgo[A-Za-z0-9+/]+=*$/).nullish()
const alertas = z.array(z.string())
const ficha = z.object({
  idAtencion: z.uuid(), nombre: z.string(), identificacion: mascara, alertas,
  fotoPng: imagen, firmaPng: imagen,
  cuentas: z.array(z.object({
    numeroCuenta: mascara, tipoCuenta: z.string(), estado: z.string(), alertas,
    saldo: monto, saldoRetenido: monto, saldoDisponible: monto,
  })),
})
export type Ficha = z.infer<typeof ficha>
export type Campo = { idAtencion: string } & (
  { campo: 'identificacion' } | { campo: 'numeroCuenta'; indice: number }
)
const reto = z.object({ idDesafio: z.string().min(1), comprobante: z.string().min(1) })
export type Reto = z.infer<typeof reto>

async function enviar<T>(ruta: string, body: object, schema: z.ZodType<T>, signal: AbortSignal) {
  const { data } = await apiClient.post<unknown>(base + ruta, body, {
    signal, headers: { 'Cache-Control': 'no-store' },
  })
  signal.throwIfAborted()
  return schema.parse(data)
}

export const consultarFicha = (datos: { cedula: string } | { numeroCuenta: string }, signal: AbortSignal) =>
  enviar('/consulta', datos, ficha, signal)
export const finalizarFicha = (idAtencion: string, signal: AbortSignal) =>
  enviar('/finalizar', { idAtencion }, z.object({ idAtencion: z.literal(idAtencion), duracionMs: z.number().int().nonnegative() }), signal)
export const pedirReto = (campo: Campo, signal: AbortSignal) =>
  enviar('/revelacion/desafio', campo, reto, signal)
export const revelarCampo = (campo: Campo, desafio: Reto, codigo: string, signal: AbortSignal) =>
  enviar('/revelacion', { ...campo, ...desafio, codigo }, z.object({ valor: z.string().min(1) }), signal)
