import { isMessage, translate } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'

/** Los errores del backend conservan su texto; solo se traducen validaciones propias. */
export function errorCampoBoveda(error: { message?: string; type?: string } | undefined, language: Language): string | undefined {
  const mensaje = error?.message
  if (!mensaje || error?.type === 'server') return mensaje
  const longitud = /^Usa hasta (\d+) caracteres\.$/.exec(mensaje)
  if (longitud) return translate(language, 'Usa hasta {cantidad} caracteres.', { cantidad: Number(longitud[1]) })
  return isMessage(mensaje) ? translate(language, mensaje) : mensaje
}

import { cn } from '@/shared/lib'

/* Mismo estilo de campo que los filtros de cuentas y usuarios; los selects son nativos */
export const campoClassName =
  'h-[52px] rounded-xl border-border bg-field px-4 text-base md:text-base placeholder:text-muted-foreground/80 dark:bg-field dark:scheme-dark'

export const selectClassName = cn(
  campoClassName,
  'w-full border text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive',
)

/** `aria-*` de un campo según tenga error o ayuda (los ids los pinta `Campo`) */
export const ariaCampo = (id: string, error?: string, ayuda?: boolean) => ({
  'aria-invalid': !!error,
  'aria-describedby': error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined,
})

/** Área de texto con el mismo aspecto que los campos */
export const textareaClassName = cn(
  campoClassName,
  'h-auto min-h-24 w-full resize-y border py-3 text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive',
)
