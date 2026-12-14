import { useId, type FormEventHandler, type ReactNode } from 'react'
import { LoaderCircle, Pencil, Search } from 'lucide-react'

import { Aviso, Button, DialogFooter, Input, InsigniaEstado, Label } from '@/shared/ui'
import type { EstadoCatalogo } from '@/features/contabilidad/api/tipos-conceptos.contract'

/* Piezas comunes de las dos tablas de E2-04 (tipos de asiento y conceptos) */

interface SeccionCatalogoProps {
  titulo: string
  accion?: ReactNode
  aviso: AvisoCatalogo | null
  children: ReactNode
}

export interface AvisoCatalogo {
  tono?: 'error'
  texto: string
}

export function SeccionCatalogo({ titulo, accion, aviso, children }: SeccionCatalogoProps) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={id} className="text-lg font-semibold text-heading">{titulo}</h2>
        {accion}
      </div>
      {aviso && <Aviso tono={aviso.tono}>{aviso.texto}</Aviso>}
      {children}
    </section>
  )
}

export function BuscadorCatalogo({ etiqueta, valor, onCambiar }: { etiqueta: string; valor: string; onCambiar: (valor: string) => void }) {
  const id = useId()
  return (
    <div className="relative max-w-md">
      <Label htmlFor={id} className="sr-only">{etiqueta}</Label>
      <Search aria-hidden className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input id={id} type="search" value={valor} placeholder={etiqueta} onChange={(e) => onCambiar(e.target.value)} className="h-11 rounded-xl bg-field pl-9" />
    </div>
  )
}

export const EstadoCatalogoBadge = ({ estado }: { estado: EstadoCatalogo }) => (
  <InsigniaEstado tono={estado === 'Activo' ? 'exito' : 'neutro'}>{estado}</InsigniaEstado>
)

interface AccionesCatalogoProps {
  nombre: string
  estado: EstadoCatalogo
  /** Motivo por el que no se puede desactivar: ocupa el lugar del botón */
  bloqueo?: string | null
  ocupado: boolean
  onEditar: () => void
  onCambiarEstado: () => void
}

export function AccionesCatalogo({ nombre, estado, bloqueo, ocupado, onEditar, onCambiarEstado }: AccionesCatalogoProps) {
  const accion = estado === 'Activo' ? 'Desactivar' : 'Activar'
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button variant="outline" size="sm" onClick={onEditar} aria-label={`Editar ${nombre}`}>
        <Pencil /> Editar
      </Button>
      {bloqueo ? (
        <span className="text-xs text-muted-foreground">{bloqueo}</span>
      ) : (
        <Button variant="outline" size="sm" disabled={ocupado} onClick={onCambiarEstado} aria-label={`${accion} ${nombre}`}>
          {accion}
        </Button>
      )}
    </div>
  )
}

interface FormularioCatalogoProps {
  onSubmit: FormEventHandler<HTMLFormElement>
  error: string | null
  guardando: boolean
  onCancelar: () => void
  children: ReactNode
}

/** Campos, error general y botones de los formularios en diálogo */
export function FormularioCatalogo({ onSubmit, error, guardando, onCancelar, children }: FormularioCatalogoProps) {
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {children}
      {error && <Aviso tono="error">{error}</Aviso>}
      <DialogFooter className="-mx-6 -mb-6 px-6">
        <Button type="button" variant="outline" size="lg" onClick={onCancelar} className="rounded-lg px-4">
          Cancelar
        </Button>
        <Button type="submit" size="lg" disabled={guardando} className="rounded-lg px-4 font-semibold">
          {guardando && <LoaderCircle aria-hidden className="animate-spin" />}
          Guardar
        </Button>
      </DialogFooter>
    </form>
  )
}
