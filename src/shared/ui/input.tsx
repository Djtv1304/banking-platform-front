import * as React from "react"
import { cn } from "@/shared/lib"

import { admiteEdicionNumerica, type FormatoNumerico } from '@/shared/lib/entrada-numerica'

function Input({
  className, type, min, step, onKeyDown, onPaste, onDrop, onBeforeInput, onChange, onFocus, formatoNumerico, ...props
}: React.ComponentProps<'input'> & { formatoNumerico?: FormatoNumerico }) {
  const ultimoValor = React.useRef(String(props.value ?? props.defaultValue ?? ''))
  const admite = (texto: string) => !formatoNumerico || admiteEdicionNumerica(texto, formatoNumerico)
  const siguiente = (input: HTMLInputElement, texto: string) =>
    input.value.slice(0, input.selectionStart ?? 0) + texto + input.value.slice(input.selectionEnd ?? input.value.length)

  const numerico = type === 'number'
  const negativos = min === undefined || Number(min) < 0
  const fraccion = step === 'any' || (step !== undefined && !Number.isInteger(Number(step))) ||
    (min !== undefined && !Number.isInteger(Number(min)))
  const entradaNumerica = (texto: string) => {
    if (!/^-?\d+(?:\.\d+)?$/.test(texto) || !Number.isFinite(Number(texto))) return false
    return (negativos || !texto.startsWith('-')) && (fraccion || !texto.includes('.'))
  }
  return (
    <input
      type={type}
      min={min}
      step={step}
      onFocus={formatoNumerico ? event => {
        ultimoValor.current = event.currentTarget.value
        onFocus?.(event)
      } : onFocus}
      onBeforeInput={formatoNumerico ? event => {
        onBeforeInput?.(event)
        if (event.data && !admite(siguiente(event.currentTarget, event.data))) event.preventDefault()
      } : onBeforeInput}
      onChange={formatoNumerico ? event => {
        const input = event.currentTarget
        if (!admite(input.value)) {
          input.value = String(props.value ?? ultimoValor.current)
          return
        }
        ultimoValor.current = input.value
        onChange?.(event)
      } : onChange}
      onKeyDown={event => {
        onKeyDown?.(event)
        if (!numerico || event.ctrlKey || event.metaKey || event.altKey || event.key.length !== 1) return
        const permitida = /^\d$/.test(event.key) || (fraccion && event.key === '.') || (negativos && event.key === '-')
        if (!permitida) event.preventDefault()
      }}
      onPaste={event => {
        onPaste?.(event)
        if (formatoNumerico && !event.defaultPrevented) {
          const valor = siguiente(event.currentTarget, event.clipboardData.getData('text'))
          if (!admite(valor) || (props.maxLength !== undefined && valor.length > props.maxLength)) event.preventDefault()
        }
        if (numerico && !entradaNumerica(event.clipboardData.getData('text'))) event.preventDefault()
      }}
      onDrop={event => {
        onDrop?.(event)
        if (formatoNumerico && !admite(event.dataTransfer.getData('text'))) event.preventDefault()
        if (numerico && !entradaNumerica(event.dataTransfer.getData('text'))) event.preventDefault()
      }}
      data-slot="input"
      className={cn(
        "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Input }
