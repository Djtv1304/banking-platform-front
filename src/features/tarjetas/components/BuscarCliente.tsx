import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState, type FormEvent } from 'react'
import { CircleAlert, LoaderCircle, Search, UserRound } from 'lucide-react'

import { cn } from '@/shared/lib'
import { Badge, Button, Input } from '@/shared/ui'
import type { Cliente } from '@/features/tarjetas/api/tarjetas.contract'
import { fieldClassName, FieldError } from '@/features/tarjetas/components/form-fields'
import { errorDocumento, limpiarDocumento, TIPOS, type TipoDocumento } from '@/features/tarjetas/lib/documento'
import { a11y, nombreCliente } from '@/features/tarjetas/lib/formulario'

interface BuscarClienteProps {
  /** Identificación ya buscada (`undefined` antes de la primera búsqueda) */
  buscada: string | undefined
  cliente: Cliente | null
  buscando: boolean
  error: Error | null
  onBuscar: (identificacion: string) => void
  /** Qué no se puede hacer con un cliente que no está activo (cambia según la pantalla que lo use) */
  avisoInactivo?: string
}

/** Búsqueda del cliente por su identificación exacta (CLI-03); la consulta vive en el formulario */
export function BuscarCliente({
  buscada,
  cliente,
  buscando,
  error,
  onBuscar,
  avisoInactivo = 'El cliente no está activo. Revisa su situación antes de solicitar una tarjeta.',
}: BuscarClienteProps) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const [texto, setTexto] = useState('')
  const [tipo, setTipo] = useState<TipoDocumento>('C')
  const [errorTexto, setErrorTexto] = useState<string>()

  const buscar = (event: FormEvent) => {
    event.preventDefault()
    const valor = texto.trim()
    const mensaje = errorDocumento(tipo, valor)
    if (mensaje) {
      setErrorTexto(mensaje)
      return
    }
    setErrorTexto(undefined)
    onBuscar(valor)
  }

  const sinResultado = buscada && !buscando && !error && !cliente

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={buscar} noValidate className="flex flex-col gap-2.5">
        <label htmlFor="identificacion" className="text-[15px] font-semibold text-heading">
          {t("Identificación del cliente")}
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <select
            aria-label={t("Tipo de documento")}
            value={tipo}
            onChange={(event) => {
              setTipo(event.target.value as TipoDocumento)
              setTexto('')
              setErrorTexto(undefined)
            }}
            className={cn(fieldClassName, 'sm:w-40')}
          >
            {(Object.keys(TIPOS) as TipoDocumento[]).map((clave) => (
              <option key={clave} value={clave}>
                {localize(TIPOS[clave].etiqueta)}
              </option>
            ))}
          </select>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="identificacion"
              inputMode={tipo === 'P' ? 'text' : 'numeric'}
              autoComplete="off"
              value={texto}
              onChange={(event) => setTexto(limpiarDocumento(tipo, event.target.value))}
              placeholder={localize(TIPOS[tipo].placeholder)}
              className={cn(fieldClassName, 'pl-12')}
              {...a11y('identificacion', errorTexto)}
            />
          </div>
          <Button type="submit" variant="outline" disabled={buscando} className="h-[52px] rounded-xl px-6 text-base">
            {buscando ? <LoaderCircle className="animate-spin" /> : <Search />}
            {t("Buscar")}
          </Button>
        </div>
        <FieldError id="identificacion" error={errorTexto && localize(errorTexto)} />
      </form>

      {error && (
        <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <CircleAlert className="size-4" />
          {error.message}
        </p>
      )}

      {sinResultado && (
        <p role="status" className="rounded-xl border border-border bg-field px-4 py-3 text-sm text-muted-foreground">
          {t("No hay un cliente registrado con la identificación")} <span className="font-semibold">{buscada}</span>.
        </p>
      )}

      {cliente && (
        <div className="flex items-center gap-4 rounded-2xl border border-primary/40 bg-primary/5 p-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-link">
            <UserRound className="size-5" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-semibold text-heading">{nombreCliente(cliente)}</span>
            <span className="text-sm text-muted-foreground">
              {cliente.identificacion} · {cliente.tipoCliente === 'Natural' ? t("Persona natural") : t("Persona jurídica")}
            </span>
          </div>
          <Badge variant={cliente.estado === 'Activo' ? 'default' : 'destructive'}>{localize(cliente.estado)}</Badge>
        </div>
      )}

      {cliente && cliente.estado !== 'Activo' && (
        <p role="alert" className="flex items-center gap-2 text-sm text-destructive">
          <CircleAlert className="size-4" />
          {localize(avisoInactivo)}
        </p>
      )}
    </div>
  )
}
