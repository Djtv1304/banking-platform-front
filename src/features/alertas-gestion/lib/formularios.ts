import { z } from 'zod'

import {
  COMENTARIO_MAXIMO,
  FRECUENCIA_MAXIMA,
  FRECUENCIA_MINIMA,
  responsableSchema,
  type EntradaRegla,
  type ReglaGestion,
  type Responsable,
} from '@/features/alertas-gestion/api/alertas-gestion.contract'
import { centavosDeTexto } from '@/shared/lib/monto'

// Los mismos límites que el servidor, que vuelve a comprobarlos
// eslint-disable-next-line no-control-regex
const CONTROL = /[\x00-\x09\x0b-\x1f\x7f-\x9f\u2028\u2029]/
const SOLO_INVISIBLES = /^[\p{C}\p{Z}]+$/u

const comentario = z
  .string()
  .trim()
  .max(COMENTARIO_MAXIMO, 'Usa como máximo 500 caracteres.')
  .refine((texto) => !CONTROL.test(texto), 'El comentario tiene caracteres no permitidos.')

export const atenderSchema = z.object({
  comentario: comentario.min(1, 'Escribe un comentario.').refine((texto) => !SOLO_INVISIBLES.test(texto), 'Escribe un comentario.'),
  responsable: z.null(),
})

export const reasignarSchema = z.object({
  comentario: comentario.refine((texto) => !SOLO_INVISIBLES.test(texto), 'Escribe un comentario.'),
  responsable: responsableSchema.nullable().refine((elegido) => elegido !== null, 'Elige a la persona o el cargo.'),
})

export interface BorradorAccion {
  comentario: string
  responsable: Responsable | null
}

/** Umbral escrito como en Ecuador («-1.000,50»), con signo; null si no es un número con hasta dos decimales. */
export function leerUmbral(texto: string): number | null {
  const limpio = texto.trim()
  const negativo = limpio.startsWith('-')
  const centavos = centavosDeTexto(negativo ? limpio.slice(1) : limpio)
  if (centavos === null) return null
  return negativo && centavos !== 0 ? -centavos / 100 : centavos / 100
}

export const escribirUmbral = (umbral: number) => String(umbral).replace('.', ',')

export interface BorradorRegla {
  umbral: string
  frecuencia: string
  responsable: Responsable | null
  activa: boolean
}

export function esquemaRegla({ unidad, umbralMinimo, umbralMaximo, conFuente }: ReglaGestion) {
  return z
    .object({
      umbral: z.string().superRefine((texto, ctx) => {
        const valor = leerUmbral(texto)
        const mensaje =
          valor === null ? 'Escribe un número con hasta dos decimales, por ejemplo 1000,50.'
          : unidad === 'DIAS' && !Number.isInteger(valor) ? 'Los días del umbral van sin decimales.'
          : valor < umbralMinimo || valor > umbralMaximo ? 'El umbral está fuera del rango permitido.'
          : null
        if (mensaje) ctx.addIssue({ code: 'custom', message: mensaje })
      }),
      frecuencia: z.string().trim().refine(
        (texto) => /^\d{1,5}$/.test(texto) && Number(texto) >= FRECUENCIA_MINIMA && Number(texto) <= FRECUENCIA_MAXIMA,
        'La frecuencia es un número entero de 5 a 10080 minutos.',
      ),
      responsable: responsableSchema.nullable(),
      activa: z.boolean(),
    })
    .refine(({ activa, responsable }) => !activa || responsable !== null, { message: 'Una regla activa necesita un responsable.', path: ['responsable'] })
    .refine(({ activa }) => !activa || conFuente, { message: 'Todavía no hay pólizas registradas: esta regla no se puede activar.', path: ['activa'] })
}

/** Quien estaba a cargo; el nombre puede faltar aunque el responsable exista. */
export function responsableDe(
  { idUsuarioResponsable, idCargoResponsable, nombreResponsable }: Pick<ReglaGestion, 'idUsuarioResponsable' | 'idCargoResponsable' | 'nombreResponsable'>,
  sinNombre: string,
): Responsable | null {
  const nombre = nombreResponsable ?? sinNombre
  if (idUsuarioResponsable !== null) return { tipo: 'usuario', id: idUsuarioResponsable, nombre }
  return idCargoResponsable !== null ? { tipo: 'cargo', id: idCargoResponsable, nombre } : null
}

/** Solo con un borrador que ya pasó `esquemaRegla`. */
export const entradaRegla = ({ umbral, frecuencia, responsable, activa }: BorradorRegla): EntradaRegla => ({
  umbral: leerUmbral(umbral)!,
  frecuenciaMinutos: Number(frecuencia),
  responsable,
  activa,
})

/** Para `onEscapeKeyDown` del diálogo que lo contiene: con la lista abierta, Escape cierra solo la lista. */
export function conservarConListaAbierta(evento: KeyboardEvent) {
  if (evento.target instanceof HTMLInputElement && evento.target.getAttribute('aria-expanded') === 'true') evento.preventDefault()
}
