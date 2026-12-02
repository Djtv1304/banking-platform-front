import { useState } from 'react'
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Aviso, Badge, Button, Cargando, DialogoConfirmacion } from '@/shared/ui'
import { useAuthStore } from '@/features/auth'
import type { Feriado } from '@/features/contabilidad/api/feriados.contract'
import { FeriadoDialog, type FeriadoEnEdicion } from '@/features/contabilidad/components/FeriadoDialog'
import { useEliminarFeriado, useFeriados } from '@/features/contabilidad/hooks/useFeriados'
import { formatearFechaCorta } from '@/features/contabilidad/lib/fecha-contable'
import { ROLES_FERIADOS, esEditable, esModificable, mensajeErrorFeriados, rangoFeriado } from '@/features/contabilidad/lib/feriados'

const puedeGestionar = (roles: readonly string[] | undefined) =>
  !!roles?.some((rol) => (ROLES_FERIADOS as readonly string[]).includes(rol))

/** E4-05 · Feriados del año: los ve y los cambia CONTADOR, ADMIN o SUPERVISOR (desde la Matriz) */
export function FeriadosAnio({ fechaVigente }: { fechaVigente: string }) {
  const roles = useAuthStore((state) => state.user?.roles)
  if (!puedeGestionar(roles)) return null
  return <Feriados fechaVigente={fechaVigente} />
}

function Feriados({ fechaVigente }: { fechaVigente: string }) {
  const [anio, setAnio] = useState(() => Number(fechaVigente.slice(0, 4)))
  const [enEdicion, setEnEdicion] = useState<FeriadoEnEdicion>(undefined)
  const [porEliminar, setPorEliminar] = useState<Feriado | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null)
  const feriados = useFeriados(anio)
  const eliminar = useEliminarFeriado()

  const terminar = (mensaje: string) => {
    setEnEdicion(undefined)
    setAviso(mensaje)
  }

  const confirmarEliminar = () => {
    if (!porEliminar) return
    const { idFeriado, nombre } = porEliminar
    setErrorEliminar(null)
    eliminar.mutate(idFeriado, {
      onSuccess: () => {
        setPorEliminar(null)
        setAviso(`Eliminamos el feriado ${nombre}. Sus días vuelven a ser hábiles.`)
      },
      onError: (error) => {
        setPorEliminar(null)
        setErrorEliminar(mensajeErrorFeriados(toApiError(error), 'mantenimiento'))
      },
    })
  }

  const contenido = (() => {
    if (feriados.isError) {
      return (
        <Aviso tono="error">
          {mensajeErrorFeriados(toApiError(feriados.error), 'consulta')}
          <Button variant="outline" size="sm" onClick={() => feriados.refetch()} className="w-fit">
            Reintentar
          </Button>
        </Aviso>
      )
    }
    if (feriados.isPending) return <Cargando texto="Consultando los feriados…" />
    if (feriados.data.length === 0) return <p className="text-sm text-muted-foreground">No hay feriados registrados en {anio}.</p>
    return (
      <ul className="divide-y divide-border rounded-xl border border-border">
        {feriados.data.map((feriado) => (
          <li key={feriado.idFeriado} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <div className="min-w-48 flex-1">
              <p className="font-medium text-heading">{feriado.nombre}</p>
              <p className="text-sm text-muted-foreground">
                {rangoFeriado(feriado, formatearFechaCorta)}
                {feriado.esTrasladado && feriado.fechaOriginal && ` · trasladado del ${formatearFechaCorta(feriado.fechaOriginal)}`}
                {feriado.motivoTraslado && ` (${feriado.motivoTraslado})`}
              </p>
            </div>
            {!esEditable(feriado) && <Badge variant="outline">Local</Badge>}
            {esModificable(feriado, fechaVigente) && (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setEnEdicion(feriado)} aria-label={`Editar ${feriado.nombre}`}>
                  <Pencil /> Editar
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPorEliminar(feriado)}
                  aria-label={`Eliminar ${feriado.nombre}`}
                  className="text-destructive"
                >
                  <Trash2 /> Eliminar
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    )
  })()

  return (
    <section aria-labelledby="feriados-titulo" className="rounded-3xl border border-border bg-card p-6 sm:p-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="feriados-titulo" className="text-lg font-semibold text-heading">Feriados nacionales</h2>
          <p className="mt-1 text-sm text-muted-foreground">Registrar un feriado quita sus días del calendario hábil.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => setAnio(anio - 1)} aria-label="Año anterior">
            <ChevronLeft />
          </Button>
          <span className="min-w-12 text-center font-semibold text-heading" aria-live="polite">{anio}</span>
          <Button variant="outline" size="icon" onClick={() => setAnio(anio + 1)} aria-label="Año siguiente">
            <ChevronRight />
          </Button>
          <Button onClick={() => setEnEdicion(null)} className="ml-2 font-semibold">
            <Plus /> Registrar feriado
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {aviso && <Aviso>{aviso}</Aviso>}
        {errorEliminar && <Aviso tono="error">{errorEliminar}</Aviso>}
        {contenido}
      </div>

      <FeriadoDialog feriado={enEdicion} fechaVigente={fechaVigente} onCerrar={() => setEnEdicion(undefined)} onHecho={terminar} />
      <DialogoConfirmacion
        abierto={porEliminar !== null}
        onAbiertoChange={(abierto) => !abierto && setPorEliminar(null)}
        titulo={porEliminar ? `Eliminar ${porEliminar.nombre}` : ''}
        descripcion="Sus días vuelven a ser hábiles en el calendario contable. No se puede deshacer: si te equivocas, regístralo de nuevo."
        textoConfirmar="Eliminar"
        destructiva
        procesando={eliminar.isPending}
        onConfirmar={confirmarEliminar}
      />
    </section>
  )
}
