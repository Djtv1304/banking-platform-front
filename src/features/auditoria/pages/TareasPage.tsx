import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { History, Play, Power } from 'lucide-react'

import { useAuthStore } from '@/features/auth'
import { cambiarEstadoTarea, listarEjecucionesTarea, listarTareas, reejecutarTarea } from '@/features/auditoria/api/tareas.api'
import { nombreEvento, nombreModulo, textoTarea } from '@/features/auditoria/lib/presentacion'
import { esTareaCritica, etiquetaEstadoTarea, puedeCambiarEstadoTarea, puedeReejecutarTarea } from '@/features/auditoria/lib/tareas'
import { MOTIVO_TAREA, type TareaSistema } from '@/features/auditoria/api/tareas.contract'
import { Button, DialogoConfirmacion, ErrorApi, InsigniaEstado, Paginacion, type TonoInsignia } from '@/shared/ui'

const PAGE_SIZE = 15
const CLAVE_TAREAS = ['sistema', 'tareas'] as const

function tonoEstadoTarea(valor: string | null | undefined): TonoInsignia {
  const normalizado = valor?.trim().toLowerCase()
  if (!normalizado) return 'neutro'
  if (['exitoso', 'ok', 'completado', 'activo', 'activa'].includes(normalizado)) return 'exito'
  if (['fallido', 'error', 'fallo', 'roto', 'rota'].includes(normalizado)) return 'peligro'
  if (['encurso', 'en_curso', 'en curso', 'ejecutando'].includes(normalizado)) return 'info'
  if (['parcial', 'advertencia', 'atrasado', 'demorado'].includes(normalizado)) return 'advertencia'
  return 'neutro'
}

function formatearFechaUtc(fechaUtc: string | null): string {
  return fechaUtc ? new Date(fechaUtc).toLocaleString('es-EC', { timeZone: 'America/Guayaquil' }) : '—'
}

/** E8-08 · Monitor de tareas del sistema: estado actual, historial paginado y reejecución manual (solo ADMIN). */
export function TareasPage() {
  const cliente = useQueryClient()
  const roles = useAuthStore((state) => state.user?.roles) ?? []
  const [tareaSeleccionada, setTareaSeleccionada] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [tareaReejecutar, setTareaReejecutar] = useState<TareaSistema | null>(null)
  const [tareaEstado, setTareaEstado] = useState<TareaSistema | null>(null)

  const tareas = useQuery({
    queryKey: CLAVE_TAREAS,
    queryFn: listarTareas,
    gcTime: 0,
  })

  const historial = useQuery({
    queryKey: [...CLAVE_TAREAS, tareaSeleccionada, 'ejecuciones', page],
    queryFn: () => listarEjecucionesTarea(tareaSeleccionada!, page, PAGE_SIZE),
    enabled: tareaSeleccionada !== null,
    gcTime: 0,
  })

  const reejecutar = useMutation({
    mutationFn: ({ codigo, motivo }: { codigo: string; motivo: string }) => reejecutarTarea(codigo, motivo),
    onSuccess: () => {
      setTareaReejecutar(null)
      void cliente.invalidateQueries({ queryKey: CLAVE_TAREAS })
    },
    onError: () => {
      setTareaReejecutar(null)
    },
  })

  const cambiarEstado = useMutation({
    mutationFn: ({ tarea, motivo }: { tarea: TareaSistema; motivo: string }) =>
      cambiarEstadoTarea(tarea.codigo, tarea.estado === 'A' ? 'I' : 'A', motivo, esTareaCritica(tarea.codigo)),
    onSuccess: () => {
      setTareaEstado(null)
      void cliente.invalidateQueries({ queryKey: CLAVE_TAREAS })
    },
    onError: () => {
      setTareaEstado(null)
    },
  })

  const totalPaginas = historial.data ? Math.max(1, Math.ceil(historial.data.total / PAGE_SIZE)) : 1

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">Monitor de tareas</h1>
        <p className="text-muted-foreground">
          Estado de las tareas programadas del sistema, historial de ejecuciones y reejecución manual controlada.
        </p>
      </div>

      {cambiarEstado.isError && <ErrorApi error={cambiarEstado.error} />}
      {reejecutar.isError && <ErrorApi error={reejecutar.error} />}
      {reejecutar.data && (
        <p role="status" className="rounded-xl border border-border bg-card p-3 text-sm">
          Reejecución de <strong>{nombreEvento(reejecutar.data.codigo)}</strong>: {reejecutar.data.resultado} (procesados:{' '}
          {reejecutar.data.procesados}, modificados: {reejecutar.data.modificados}, errores: {reejecutar.data.errores}).
        </p>
      )}

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-xl font-semibold text-heading">Tareas configuradas</h2>
        {tareas.isPending && (
          <div role="status" aria-busy="true" aria-label="Cargando tareas" className="flex flex-col gap-2">
            {[0, 1, 2, 3].map((n) => <div key={n} className="h-10 animate-pulse rounded-lg bg-muted" />)}
          </div>
        )}
        {tareas.isError && <ErrorApi error={tareas.error} reintentar={() => void tareas.refetch()} />}
        {tareas.data && (
          tareas.data.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Tareas programadas del sistema</caption>
                <thead>
                  <tr className="border-b border-border">
                    {['Tarea', 'Módulo', 'Programación', 'Estado', 'Última ejecución (hora de Ecuador)', 'Resultado', 'Acciones'].map((titulo) => (
                      <th key={titulo} scope="col" className="p-2">{titulo}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tareas.data.map((tarea) => {
                    const seleccionada = tareaSeleccionada === tarea.codigo
                    const ultima = tarea.ultimaEjecucion
                    const bloqueada = tarea.enCurso || reejecutar.isPending || cambiarEstado.isPending
                    return (
                      <tr key={tarea.codigo} className={`border-b border-border ${seleccionada ? 'bg-muted/50' : ''}`}>
                        <td className="p-2">
                          <div className="font-medium text-heading">{nombreEvento(tarea.codigo)}</div>
                          <div className="text-xs text-muted-foreground">{textoTarea(tarea.descripcion)} · <span title="Código interno">{tarea.codigo}</span></div>
                        </td>
                        <td className="p-2">{nombreModulo(tarea.modulo)}</td>
                        <td className="p-2">
                          <div>{tarea.programacion}</div>
                          {tarea.ventanaEsperadaMin != null && (
                            <div className="text-xs text-muted-foreground">Ventana: {tarea.ventanaEsperadaMin} min</div>
                          )}
                        </td>
                        <td className="p-2">
                          <div className="flex flex-wrap gap-1.5">
                            <InsigniaEstado tono={tonoEstadoTarea(tarea.estado === 'A' ? 'activa' : tarea.estado === 'I' ? 'inactiva' : tarea.estado)}>{etiquetaEstadoTarea(tarea.estado)}</InsigniaEstado>
                            {tarea.enCurso && <InsigniaEstado tono="info">En curso</InsigniaEstado>}
                          </div>
                        </td>
                        <td className="p-2">
                          <div>{formatearFechaUtc(ultima?.inicioUtc ?? null)}</div>
                          {ultima && (
                            <div className="text-xs text-muted-foreground">
                              {ultima.procesados} proc. / {ultima.modificados} mod.
                              {ultima.duracionMs != null ? ` · ${ultima.duracionMs} ms` : ''}
                            </div>
                          )}
                        </td>
                        <td className="p-2">
                          {ultima?.resultado ? (
                            <div className="flex flex-col items-start gap-1">
                              <InsigniaEstado tono={tonoEstadoTarea(ultima.resultado)}>{ultima.resultado}</InsigniaEstado>
                              {ultima.codigoError && <span className="text-xs text-destructive" title={ultima.codigoError}>{nombreEvento(ultima.codigoError)}</span>}
                            </div>
                          ) : (
                            <InsigniaEstado tono="neutro">Sin ejecuciones</InsigniaEstado>
                          )}
                        </td>
                        <td className="p-2">
                          <div className="flex flex-wrap gap-2">
                            <Button
                              type="button"
                              variant={seleccionada ? 'secondary' : 'outline'}
                              size="sm"
                              onClick={() => {
                                setTareaSeleccionada(tarea.codigo)
                                setPage(1)
                              }}
                            >
                              <History className="size-4" />
                              Historial
                            </Button>
                            {puedeCambiarEstadoTarea(roles) && (tarea.estado === 'A' || tarea.estado === 'I') && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={bloqueada}
                                onClick={() => {
                                  cambiarEstado.reset()
                                  setTareaEstado(tarea)
                                }}
                              >
                                <Power className="size-4" />
                                {tarea.estado === 'A' ? 'Desactivar' : 'Activar'}
                              </Button>
                            )}
                            {puedeReejecutarTarea(roles, tarea) && (
                              <Button
                                type="button"
                                size="sm"
                                disabled={bloqueada}
                                onClick={() => {
                                  reejecutar.reset()
                                  setTareaReejecutar(tarea)
                                }}
                              >
                                <Play className="size-4" />
                                Reejecutar
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p role="status">No hay tareas registradas.</p>
          )
        )}
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-xl font-semibold text-heading">
          {tareaSeleccionada ? `Historial de ejecuciones: ${nombreEvento(tareaSeleccionada)}` : 'Historial de ejecuciones'}
        </h2>
        {!tareaSeleccionada && (
          <p className="text-sm text-muted-foreground">Selecciona una tarea para consultar su historial de ejecuciones.</p>
        )}
        {tareaSeleccionada && historial.isPending && <p role="status">Cargando historial…</p>}
        {tareaSeleccionada && historial.isError && (
          <ErrorApi error={historial.error} reintentar={() => void historial.refetch()} />
        )}
        {tareaSeleccionada && historial.data && (
          <>
            {historial.data.items.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Historial de ejecuciones de {tareaSeleccionada}</caption>
                  <thead>
                    <tr className="border-b border-border">
                      {['ID', 'Inicio (hora de Ecuador)', 'Fin (hora de Ecuador)', 'Duración', 'Resultado', 'Procesados / Modificados', 'Ejecutada por', 'Motivo'].map((titulo) => (
                        <th key={titulo} scope="col" className="p-2">{titulo}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {historial.data.items.map((ej) => (
                      <tr key={ej.idEjecucion} className="border-b border-border">
                        <td className="p-2 tabular-nums">#{ej.idEjecucion}</td>
                        <td className="p-2">{formatearFechaUtc(ej.inicioUtc)}</td>
                        <td className="p-2">{formatearFechaUtc(ej.finUtc)}</td>
                        <td className="p-2 tabular-nums">{ej.duracionMs != null ? `${ej.duracionMs} ms` : '—'}</td>
                        <td className="p-2">
                          {ej.resultado ? (
                            <div className="flex flex-col items-start gap-1">
                              <InsigniaEstado tono={tonoEstadoTarea(ej.resultado)}>{ej.resultado}</InsigniaEstado>
                              {ej.codigoError && <span className="text-xs text-destructive" title={ej.codigoError}>{nombreEvento(ej.codigoError)}</span>}
                            </div>
                          ) : (
                            <InsigniaEstado tono="neutro">Sin resultado</InsigniaEstado>
                          )}
                        </td>
                        <td className="p-2 tabular-nums">{ej.procesados} / {ej.modificados}</td>
                        <td className="p-2">{ej.ejecutadaPor == null ? 'Programada' : <>Manual<div className="text-xs break-all text-muted-foreground">{ej.ejecutadaPor}</div></>}</td>
                        <td className="p-2">{ej.motivo ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p role="status">Esta tarea aún no tiene ejecuciones registradas.</p>
            )}
            <Paginacion
              resumen={`Página ${page} de ${totalPaginas} · ${historial.data.total} ejecuciones`}
              page={page}
              totalPaginas={totalPaginas}
              ocupado={historial.isFetching}
              onCambiar={setPage}
            />
          </>
        )}
      </section>

      <DialogoConfirmacion
        key={tareaReejecutar?.codigo ?? 'cerrado'}
        abierto={tareaReejecutar !== null}
        onAbiertoChange={(abierto) => {
          if (!abierto && !reejecutar.isPending) setTareaReejecutar(null)
        }}
        titulo={`Reejecutar tarea ${tareaReejecutar?.codigo ?? ''}`}
        descripcion={tareaReejecutar?.descripcion ?? 'Indica el motivo de la reejecución manual.'}
        textoConfirmar={reejecutar.isPending ? 'Ejecutando…' : 'Reejecutar'}
        motivo={MOTIVO_TAREA}
        procesando={reejecutar.isPending}
        onConfirmar={async (motivo) => {
          if (!tareaReejecutar || !motivo) return
          try {
            await reejecutar.mutateAsync({ codigo: tareaReejecutar.codigo, motivo })
          } catch {
            // El error normalizado se muestra con ErrorApi al cerrarse el diálogo.
          }
        }}
      />

      <DialogoConfirmacion
        key={`estado-${tareaEstado?.codigo ?? 'cerrado'}`}
        abierto={tareaEstado !== null}
        onAbiertoChange={(abierto) => {
          if (!abierto && !cambiarEstado.isPending) setTareaEstado(null)
        }}
        titulo={`${tareaEstado?.estado === 'A' ? 'Desactivar' : 'Activar'} tarea ${tareaEstado?.codigo ?? ''}`}
        descripcion={
          tareaEstado && tareaEstado.estado === 'A' && esTareaCritica(tareaEstado.codigo)
            ? `Advertencia: ${tareaEstado.codigo} es una tarea crítica de seguridad. Desactivarla deja sin vigilancia controles de la plataforma. Al confirmar acepta esta consecuencia; quedará auditado.`
            : (tareaEstado?.descripcion ?? 'Indica el motivo del cambio de estado.')
        }
        textoConfirmar={cambiarEstado.isPending ? 'Guardando…' : tareaEstado?.estado === 'A' ? 'Desactivar' : 'Activar'}
        destructiva={tareaEstado?.estado === 'A'}
        motivo={MOTIVO_TAREA}
        procesando={cambiarEstado.isPending}
        onConfirmar={async (motivo) => {
          if (!tareaEstado || !motivo) return
          try {
            await cambiarEstado.mutateAsync({ tarea: tareaEstado, motivo })
          } catch {
            // El error normalizado se muestra con ErrorApi al cerrarse el diálogo.
          }
        }}
      />
    </div>
  )
}
