import type { FieldErrors, UseFormRegisterReturn } from 'react-hook-form'

import type { PrimerAdministrador } from '@/features/organizacion/api/plataforma-entidades'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Input, Label } from '@/shared/ui'

const CAMPOS = [
  ['username', 'Nombre de usuario'],
  ['nombres', 'Nombres'],
  ['apellidos', 'Apellidos'],
  ['email', 'Correo electrónico'],
  ['cedula', 'Cédula'],
] as const

/** Datos de una persona administradora: en el alta van dos, en el diálogo de la plataforma una */
export function CamposAdministrador({ titulo, prefijo, registrar, errores, soloLectura }: {
  titulo: string
  prefijo: string
  registrar: (campo: keyof PrimerAdministrador) => UseFormRegisterReturn
  errores?: FieldErrors<PrimerAdministrador>
  soloLectura: boolean
}) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  return (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      <legend className="mb-3 font-semibold text-heading">{titulo}</legend>
      {CAMPOS.map(([nombre, etiqueta]) => {
        const id = `${prefijo}-${nombre}`
        const mensaje = errores?.[nombre]?.message
        return (
          <div key={nombre} className="flex flex-col gap-2">
            <Label htmlFor={id}>{t(etiqueta)}</Label>
            <Input
              id={id}
              autoComplete="off"
              readOnly={soloLectura}
              inputMode={nombre === 'cedula' ? 'numeric' : nombre === 'email' ? 'email' : undefined}
              aria-invalid={mensaje ? true : undefined}
              aria-describedby={mensaje ? `${id}-error` : undefined}
              {...registrar(nombre)}
            />
            {mensaje && <p id={`${id}-error`} className="text-sm text-destructive">{tKnown(mensaje)}</p>}
          </div>
        )
      })}
    </fieldset>
  )
}
