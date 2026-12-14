import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { RefreshCw } from 'lucide-react'

import { Aviso, Button, InsigniaEstado, Label } from '@/shared/ui'
import { ApiError } from '@/shared/api'
import { etiquetaEstado, funcionApagada, mensajeError, tonoEstado } from '@/features/interbancarias/lib/presentacion'

/** Pares etiqueta/valor, en dos columnas desde tablet */
export function Datos({ datos }: { datos: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      {datos.map(([etiqueta, valor]) => (
        <div key={etiqueta} className="min-w-0">
          <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
          <dd className="break-words font-semibold text-heading">{valor ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Estado({ valor }: { valor: string | null | undefined }) {
  if (!valor) return <span className="text-muted-foreground">—</span>
  return <InsigniaEstado tono={tonoEstado(valor)}>{etiquetaEstado(valor)}</InsigniaEstado>
}

export function Campo({ id, etiqueta, error, ayuda, children }: { id: string; etiqueta: string; error?: string; ayuda?: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={id}>{etiqueta}</Label>
      {children}
      {ayuda && !error && <p id={`${id}-ayuda`} className="text-xs text-muted-foreground">{ayuda}</p>}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

/** Enlace a la solicitud E0-08: la decide otra persona desde Aprobaciones */
export function EnlaceSolicitud({ idSolicitud }: { idSolicitud: number | null | undefined }) {
  if (!idSolicitud) return <span className="text-muted-foreground">Sin solicitud</span>
  return (
    <Link to={`/aprobaciones/${idSolicitud}`} className="font-medium text-primary underline-offset-4 hover:underline">
      Solicitud {idSolicitud}
    </Link>
  )
}

/** Recordatorio tras un 202: la operación está aceptada, no aplicada */
export function AvisoAceptada({ children }: { children?: ReactNode }) {
  return (
    <Aviso>
      <p className="font-semibold">Solicitud aceptada. Aún no está aplicada.</p>
      <p>{children ?? 'El movimiento se aplicará cuando se apruebe y el servidor lo procese. Consulta el estado antes de repetir la operación.'}</p>
    </Aviso>
  )
}

/** Error de una escritura con su mensaje de negocio; la bandera apagada se explica sin tono de fallo técnico */
export function ErrorOperacion({ error }: { error: unknown }) {
  if (!error) return null
  const traceId = error instanceof ApiError ? error.traceId : undefined
  return (
    <Aviso tono={funcionApagada(error) ? 'info' : 'error'}>
      <p>{mensajeError(error)}</p>
      {traceId && <p className="text-xs">Código de soporte: <code className="font-mono">{traceId}</code></p>}
    </Aviso>
  )
}

export function BotonActualizar({ onClick, ocupado }: { onClick: () => void; ocupado: boolean }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={onClick} disabled={ocupado} className="w-fit">
      <RefreshCw className={ocupado ? 'animate-spin' : undefined} aria-hidden />
      {ocupado ? 'Actualizando…' : 'Actualizar'}
    </Button>
  )
}

export function Encabezado({ titulo, agencia, children }: { titulo: string; agencia: string | null; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">{titulo}</h1>
        {agencia && <p className="mt-2 text-base text-muted-foreground">Agencia {agencia}</p>}
      </div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </header>
  )
}

export const TARJETA = 'grid grid-cols-[minmax(0,1fr)] gap-5 rounded-3xl border border-border bg-card p-4 sm:p-6'
