import { z } from 'zod'

/** PAR-I04 · GET /caja/cuentas/{idCuenta}/tipos-propios: los tipos activos que esa cuenta admite en ventanilla (CAJERO) */
export const tiposPropiosCuentaSchema = z.array(z.object({
  codigo: z.string(),
  nombre: z.string(),
  tipoBase: z.enum(['Deposito', 'Retiro']),
}))
export type TipoPropioCuenta = z.infer<typeof tiposPropiosCuentaSchema>[number]
