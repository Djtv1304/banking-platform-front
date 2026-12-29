import { z } from 'zod'

/*
 * E1-11 (#368) · Límites operativos institucionales (Backend/app/modules/parametros/limites_api.py y limites.py).
 * - GET   /parametros/limites-operacion[?idAgencia] → Limite[]: los globales y los de la agencia consultada.
 *   Leen ADMIN, SUPERVISOR y ASESOR. Sin `idAgencia` el backend usa la agencia de la sesión (o todas con alcance global).
 * - POST  /parametros/limites-operacion LimiteEntrada → 202 { idSolicitud, estado: 'Pendiente', requiereAprobacion }.
 * - PATCH /parametros/limites-operacion/{id} LimiteParche → 202. Solo montos y vigencias; tipo, canal y alcance no cambian.
 *   Escriben ADMIN desde la Matriz operativa (exigir_matriz). Otra persona con `parametros:aprobar` lo aprueba en E0-08
 *   (PAR-EDITAR, objetivo LimiteOperacion). Al aplicar se revalidan versión y vigencia.
 * - Alcance: tipo de transacción + canal + grupo (opcional) + agencia (opcional, null = global). Precedencia al operar:
 *   agencia > grupo > global (usp_AutorizarOperacion). Los grupos válidos salen de E111_GRUPOS_WORKOS y los publica
 *   GET /parametros/limites-operacion/grupos → [{ grupoId, roles }] (mismos lectores; [] si no hay ninguno). Un grupo
 *   fuera de esa lista responde 422 GRUPO_NO_CONFIGURADO. El código del backend lo define entero (limites.GrupoLimite).
 * - Montos Decimal positivos con dos decimales; llegan como texto JSON. Al menos uno de los tres; el umbral de
 *   aprobación no supera el máximo por operación; vigenciaHasta ≥ vigenciaDesde ≥ hoy.
 * - Un límite que ya rige solo se sustituye con otra vigencia: la nueva vigenciaDesde debe ser futura y estar dentro
 *   de la vigencia actual (422 VIGENCIA_NUEVA_REQUERIDA). Uno programado se corrige en su lugar.
 */

const BASE = '/api/v1/parametros/limites-operacion'
export const LIMITES_ENDPOINTS = { lista: BASE, grupos: `${BASE}/grupos`, acumulado: `${BASE}/acumulado`, limite: (id: number) => `${BASE}/${id}` } as const

/** Leen la consulta; escribe solo ADMIN desde la Matriz */
export const LIMITES_ROLES = { consultar: ['ADMIN', 'SUPERVISOR', 'ASESOR'], editar: ['ADMIN'] } as const

const monto = z.union([z.string(), z.number()]).transform(Number).pipe(z.number().positive()).nullable()

export const limiteSchema = z.object({
  idLimiteOperacion: z.number().int().positive(),
  codigoTipoTransaccion: z.string(),
  idCanal: z.number().int().nullable(),
  idClienteLimite: z.number().int().positive().nullish(),
  grupoId: z.number().int().nullable(),
  idAgencia: z.string().nullable(),
  montoRequiereAprobacion: monto,
  montoMaximoOperacion: monto,
  montoMaximoDiario: monto,
  vigenciaDesde: z.iso.date(),
  vigenciaHasta: z.iso.date().nullable(),
  estado: z.string(),
})
export type Limite = z.infer<typeof limiteSchema>

const acumulado = z.union([z.string(), z.number()]).transform(Number).pipe(z.number().nonnegative())
export const acumuladoRetiroSchema = z.object({
  idCliente: z.number().int().positive(),
  acumuladoCuenta: acumulado,
  acumuladoPersona: acumulado,
})

/** Los montos viajan como texto con dos decimales para no perder exactitud */
const montoTexto = z.string().regex(/^\d{1,16}\.\d{2}$/).nullable()

export const limiteEntradaSchema = z.object({
  codigoTipoTransaccion: z.string().min(1).max(30),
  idCanal: z.number().int().positive().nullable(),
  idClienteLimite: z.number().int().positive().nullish(),
  grupoId: z.number().int().positive().nullable(),
  idAgencia: z.string().regex(/^\d{3}$/).nullable(),
  montoRequiereAprobacion: montoTexto,
  montoMaximoOperacion: montoTexto,
  montoMaximoDiario: montoTexto,
  vigenciaDesde: z.iso.date(),
  vigenciaHasta: z.iso.date().nullable(),
}).strict()
export type LimiteEntrada = z.infer<typeof limiteEntradaSchema>

/** Grupo que acepta `grupoId`: los roles de WorkOS que lo tienen */
export const grupoLimiteSchema = z.object({ grupoId: z.number().int().positive(), roles: z.array(z.string()) })
export type GrupoLimite = z.infer<typeof grupoLimiteSchema>

export const limiteParcheSchema = limiteEntradaSchema.pick({
  montoRequiereAprobacion: true,
  montoMaximoOperacion: true,
  montoMaximoDiario: true,
  vigenciaDesde: true,
  vigenciaHasta: true,
}).strict()
export type LimiteParche = z.infer<typeof limiteParcheSchema>
