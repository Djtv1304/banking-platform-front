import { useTranslate } from '@/shared/i18n/use-translate'
import { useState, type ComponentProps } from 'react'

import { cn } from '@/shared/lib'
import { centavosDeTexto, formatearCentavos } from '@/shared/lib/monto'
import { admiteEdicionNumerica } from '@/shared/lib/entrada-numerica'
import { Input } from '@/shared/ui/input'

type Props = Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type' | 'inputMode' | 'children'> & {
  validacionEstricta?: boolean
  value: string
  onChange: (texto: string) => void
}

/**
 * Monto en dólares con dos decimales (es-EC: «1.234,50»). Guarda el texto tal como se escribe y,
 * al salir del campo, lo deja con el formato completo si es válido; si no, lo deja como está
 * para que quien lo escribió vea el error y lo corrija.
 */
export function MontoInput({ value, onChange, onBlur, className, validacionEstricta, ...props }: Props) {
  const t = useTranslate()
  const [rechazado, setRechazado] = useState(false)
  return (
    <div>
      <div className="relative">
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">
        $
      </span>
      <Input
        {...props}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        value={value}
        className={cn('pl-7 text-right tabular-nums', className)}
        onChange={event => {
          const texto = event.target.value
          const valido = validacionEstricta ? admiteEdicionNumerica(texto, "moneda") : /^\d*[\d.,]*$/.test(texto)
          setRechazado(!valido)
          if (valido) onChange(texto)
        }}
        onPaste={event => {
          props.onPaste?.(event)
          if (event.defaultPrevented) return
          const texto = event.clipboardData.getData('text').trim().replace(/^\$\s*/, '')
          const input = event.currentTarget
          const compuesto = value.slice(0, input.selectionStart ?? 0) + texto + value.slice(input.selectionEnd ?? value.length)
          event.preventDefault()
          const valido = centavosDeTexto(compuesto) !== null
          setRechazado(!valido)
          if (valido) onChange(compuesto)
        }}
        onBlur={event => {
          const centavos = centavosDeTexto(value)
          if (centavos !== null) onChange(formatearCentavos(centavos))
          onBlur?.(event)
        }}
      />
      </div>
      {rechazado && <p role="status" className="text-xs text-destructive">{t('Ingresa un monto válido, por ejemplo 25.000,00.')}</p>}
    </div>
  )
}
