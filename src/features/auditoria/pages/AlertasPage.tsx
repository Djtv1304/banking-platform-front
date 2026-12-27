import { useTranslate, useTranslateKnown, useLanguage } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, Eye, Pencil } from 'lucide-react'

import { useAuthStore } from '@/features/auth'
import {
  actualizarReglaAlerta,
  listarAlertas,
  listarReglasAlerta,
  obtenerAlerta,
  revisarAlerta,
} from '@/features/auditoria/api/alertas.api'
import {
  AGRUPAR_POR_OPCIONES,
  ESTADOS_ALERTA,
  NOTA_REVISION,
  actualizarReglaSchema,
  type ActualizarReglaInput,
  type AlertaSeguridad,
  type EstadoAlerta,
  type ReglaAlerta,
} from '@/features/auditoria/api/alertas.contract'
import { TablaEventos } from '@/features/auditoria/components/TablaEventos'
import {
  formatearFechaGuayaquil,
  puedeRevisarAlerta,
  textoEstadoRegla,
  tonoEstadoAlerta,
} from '@/features/auditoria/lib/alertas'
import { nombreEvento, textoFiltro, textoGrupo } from '@/features/auditoria/lib/presentacion'
import {
  AvisoRequiereAprobacion,
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogoConfirmacion,
  ErrorApi,
  Input,
  InsigniaEstado,
  Label,
  Paginacion,
} from '@/shared/ui'

const PAGE_SIZE = 15
const CLAVE_ALERTAS = ['auditoria', 'alertas'] as const
const CLAVE_REGLAS = ['auditoria', 'reglas-alerta'] as const
const SELECT =
  'h-9 rounded-xl border border-border bg-field px-3 text-sm text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50'

/** E8-09 · Alertas de seguridad: bandeja de alertas, detalle con eventos, revisión y reglas (solo ADMIN). */
export function AlertasPage() {
  const t = useTranslate()
  const idioma = useLanguage()
  const cliente = useQueryClient()
  const roles = useAuthStore((state) => state.user?.roles) ?? []

  const [filtroEstado, setFiltroEstado] = useState<'Todas' | EstadoAlerta>('Todas')
  const [page, setPage] = useState(1)
  const [alertaSeleccionada, setAlertaSeleccionada] = useState<number | null>(null)
  const [alertaRevisar, setAlertaRevisar] = useState<AlertaSeguridad | null>(null)
  const [reglaEditar, setReglaEditar] = useState<ReglaAlerta | null>(null)
  const [solicitudAprobacion, setSolicitudAprobacion] = useState<number | null>(null)

  const estadoParam = filtroEstado === 'Todas' ? undefined : filtroEstado

  const alertas = useQuery({
    queryKey: [...CLAVE_ALERTAS, estadoParam ?? 'todas', page],
    queryFn: () => listarAlertas({ estado: estadoParam, page, pageSize: PAGE_SIZE }),
    gcTime: 0,
  })

  const detalle = useQuery({
    queryKey: [...CLAVE_ALERTAS, 'detalle', alertaSeleccionada],
    queryFn: () => obtenerAlerta(alertaSeleccionada!),
    enabled: alertaSeleccionada !== null,
    gcTime: 0,
  })

  const reglas = useQuery({
    queryKey: CLAVE_REGLAS,
    queryFn: listarReglasAlerta,
    gcTime: 0,
  })

  const revisar = useMutation({
    mutationFn: ({ idAlerta, nota }: { idAlerta: number; nota: string }) => revisarAlerta(idAlerta, nota),
    onSuccess: () => {
      setAlertaRevisar(null)
      void cliente.invalidateQueries({ queryKey: CLAVE_ALERTAS })
    },
    onError: () => {
      setAlertaRevisar(null)
    },
  })

  const actualizarRegla = useMutation({
    mutationFn: ({ codigo, entrada }: { codigo: string; entrada: ActualizarReglaInput }) =>
      actualizarReglaAlerta(codigo, entrada),
    onSuccess: (respuesta) => {
      setReglaEditar(null)
      setSolicitudAprobacion(respuesta.idSolicitud)
      void cliente.invalidateQueries({ queryKey: CLAVE_REGLAS })
    },
  })

  const totalPaginas = alertas.data ? Math.max(1, Math.ceil(alertas.data.total / PAGE_SIZE)) : 1

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Alertas de seguridad')}</h1>
          <p className="text-muted-foreground">
            {t('Monitoreo de alertas detectadas en la bitácora, detalle de eventos y configuración de reglas. Fechas en hora de Ecuador.')}
          </p>
        </div>
        {alertas.data && (
          <Badge variant={alertas.data.nuevas > 0 ? 'default' : 'secondary'} className="text-sm">
            {alertas.data.nuevas} {alertas.data.nuevas === 1 ? t('alerta nueva') : t('alertas nuevas')}
          </Badge>
        )}
      </div>

      {revisar.isError && <ErrorApi error={revisar.error} />}
      {solicitudAprobacion !== null && <AvisoRequiereAprobacion idSolicitud={solicitudAprobacion} />}

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold text-heading">{t('Alertas detectadas')}</h2>
          <div className="flex items-center gap-2">
            <Label htmlFor="alertas-estado">{t('Estado')}</Label>
            <select
              id="alertas-estado"
              className={SELECT}
              value={filtroEstado}
              onChange={(e) => {
                setFiltroEstado(e.target.value as 'Todas' | EstadoAlerta)
                setPage(1)
              }}
            >
              <option value="Todas">{t('Todas')}</option>
              {ESTADOS_ALERTA.map((estado) => (
                <option key={estado} value={estado}>{t(estado)}</option>
              ))}
            </select>
          </div>
        </div>

        {alertas.isPending && <p role="status">{t('Cargando alertas…')}</p>}
        {alertas.isError && <ErrorApi error={alertas.error} reintentar={() => void alertas.refetch()} />}
        {alertas.data && (
          <>
            {alertas.data.items.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">{t('Listado de alertas de seguridad')}</caption>
                  <thead>
                    <tr className="border-b border-border">
                      {(['ID', 'Regla', 'Grupo', 'Ventana', 'Eventos', 'Estado', 'Creada', 'Acciones'] as const).map((titulo) => (
                        <th key={titulo} scope="col" className="p-2">{t(titulo)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {alertas.data.items.map((alerta) => {
                      const seleccionada = alertaSeleccionada === alerta.idAlerta
                      return (
                        <tr key={alerta.idAlerta} className={`border-b border-border ${seleccionada ? 'bg-muted/50' : ''}`}>
                          <td className="p-2 tabular-nums">#{alerta.idAlerta}</td>
                          <td className="p-2">
                            <div className="font-medium text-heading">{alerta.nombreRegla ?? nombreEvento(alerta.codigoRegla, idioma)}</div>
                            <div className="text-xs text-muted-foreground">{alerta.codigoRegla}</div>
                          </td>
                          <td className="p-2 wrap-break-word">{textoGrupo(alerta.valorGrupo)}</td>
                          <td className="p-2 whitespace-nowrap text-xs">
                            <div>{formatearFechaGuayaquil(alerta.inicioVentanaUtc, idioma)}</div>
                            <div className="text-muted-foreground">{formatearFechaGuayaquil(alerta.finVentanaUtc, idioma)}</div>
                          </td>
                          <td className="p-2 tabular-nums">{alerta.cantidadEventos}</td>
                          <td className="p-2">
                            <InsigniaEstado tono={tonoEstadoAlerta(alerta.estado)}>{t(alerta.estado)}</InsigniaEstado>
                          </td>
                          <td className="p-2 whitespace-nowrap">{formatearFechaGuayaquil(alerta.fechaCreacionUtc, idioma)}</td>
                          <td className="p-2">
                            <div className="flex flex-wrap gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant={seleccionada ? 'secondary' : 'outline'}
                                onClick={() => setAlertaSeleccionada(alerta.idAlerta)}
                              >
                                <Eye className="size-4" />
                                {t('Detalle')}
                              </Button>
                              {puedeRevisarAlerta(roles, alerta) && (
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={revisar.isPending}
                                  onClick={() => {
                                    revisar.reset()
                                    setAlertaRevisar(alerta)
                                  }}
                                >
                                  <CheckCircle2 className="size-4" />
                                  {t('Revisar')}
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
              <p role="status">{t('No hay alertas para el filtro seleccionado.')}</p>
            )}
            <Paginacion
              resumen={t('Página {page} de {totalPaginas} · {total} alertas', { page, totalPaginas, total: alertas.data.total })}
              page={page}
              totalPaginas={totalPaginas}
              ocupado={alertas.isFetching}
              onCambiar={setPage}
            />
          </>
        )}
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-xl font-semibold text-heading">
          {alertaSeleccionada !== null ? t('Detalle de la alerta #{id}', { id: alertaSeleccionada }) : t('Detalle de alerta')}
        </h2>
        {alertaSeleccionada === null && (
          <p className="text-sm text-muted-foreground">{t('Selecciona una alerta para consultar sus eventos asociados.')}</p>
        )}
        {alertaSeleccionada !== null && detalle.isPending && <p role="status">{t('Cargando detalle de la alerta…')}</p>}
        {alertaSeleccionada !== null && detalle.isError && (
          <ErrorApi error={detalle.error} reintentar={() => void detalle.refetch()} />
        )}
        {alertaSeleccionada !== null && detalle.data && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <InsigniaEstado tono={tonoEstadoAlerta(detalle.data.estado)}>{t(detalle.data.estado)}</InsigniaEstado>
                <span className="font-medium text-heading">{detalle.data.nombreRegla ?? nombreEvento(detalle.data.codigoRegla, idioma)}</span>
                <span className="text-muted-foreground">· {t('Grupo')}: {textoGrupo(detalle.data.valorGrupo)}</span>
                <span className="text-muted-foreground">· {t('Eventos')}: {detalle.data.cantidadEventos}</span>
              </div>
              {puedeRevisarAlerta(roles, detalle.data) && (
                <Button
                  type="button"
                  size="sm"
                  disabled={revisar.isPending}
                  onClick={() => {
                    revisar.reset()
                    setAlertaRevisar(detalle.data)
                  }}
                >
                  <CheckCircle2 className="size-4" />
                  {t('Marcar como revisada')}
                </Button>
              )}
            </div>

            <dl className="grid gap-3 rounded-xl border border-border bg-muted/30 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-xs text-muted-foreground">{t('Inicio de ventana')}</dt>
                <dd>{formatearFechaGuayaquil(detalle.data.inicioVentanaUtc, idioma)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t('Fin de ventana')}</dt>
                <dd>{formatearFechaGuayaquil(detalle.data.finVentanaUtc, idioma)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t('Fecha de creación')}</dt>
                <dd>{formatearFechaGuayaquil(detalle.data.fechaCreacionUtc, idioma)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t('Rango de eventos')}</dt>
                <dd className="tabular-nums">#{detalle.data.primerEventoId} – #{detalle.data.ultimoEventoId}</dd>
              </div>
              {detalle.data.estado === 'Revisada' && (
                <>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t('Revisada por')}</dt>
                    <dd>{detalle.data.nombreRevisor ?? (detalle.data.revisadaPor != null ? t('Usuario #{id}', { id: detalle.data.revisadaPor }) : '—')}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">{t('Fecha de revisión')}</dt>
                    <dd>{formatearFechaGuayaquil(detalle.data.fechaRevisionUtc, idioma)}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">{t('Nota de revisión')}</dt>
                    <dd className="wrap-break-word">{detalle.data.notaRevision ?? '—'}</dd>
                  </div>
                </>
              )}
            </dl>

            {detalle.data.eventos.length ? (
              <TablaEventos
                eventos={detalle.data.eventos}
                titulo={t('Eventos de la alerta #{id}', { id: detalle.data.idAlerta })}
                conAgencia
              />
            ) : (
              <p role="status">{t('No hay eventos asociados a esta alerta.')}</p>
            )}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-xl font-semibold text-heading">{t('Reglas de alerta')}</h2>
        {reglas.isPending && <p role="status">{t('Cargando reglas…')}</p>}
        {reglas.isError && <ErrorApi error={reglas.error} reintentar={() => void reglas.refetch()} />}
        {reglas.data && (
          reglas.data.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">{t('Reglas configuradas para alertas de seguridad')}</caption>
                <thead>
                  <tr className="border-b border-border">
                    {(['Regla', 'Evento', 'Umbral', 'Ventana', 'Agrupar por', 'Estado', 'Actualizada', 'Acciones'] as const).map((titulo) => (
                      <th key={titulo} scope="col" className="p-2">{t(titulo)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {reglas.data.map((regla) => (
                    <tr key={regla.codigo} className="border-b border-border align-top">
                      <td className="p-2">
                        <div className="font-medium text-heading">{regla.nombre}</div>
                        <div className="text-xs text-muted-foreground">{regla.codigo} · {regla.descripcion}</div>
                      </td>
                      <td className="p-2">
                        <div title={regla.codigoEvento}>{nombreEvento(regla.codigoEvento, idioma)}</div>
                        {(regla.filtroResultado || regla.filtroTexto) && (
                          <div className="text-xs text-muted-foreground">
                            {[regla.filtroResultado === 'Exitoso' || regla.filtroResultado === 'Fallido' ? t(regla.filtroResultado) : regla.filtroResultado, regla.filtroTexto && (idioma === 'en' ? regla.filtroTexto : textoFiltro(regla.filtroTexto))].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="p-2 tabular-nums">{regla.cantidadMinima}</td>
                      <td className="p-2 tabular-nums">{regla.ventanaMinutos} min</td>
                      <td className="p-2">{t(regla.agruparPor)}</td>
                      <td className="p-2">
                        <InsigniaEstado tono={regla.estado === 'A' ? 'exito' : 'neutro'}>
                          {t(textoEstadoRegla(regla.estado))}
                        </InsigniaEstado>
                      </td>
                      <td className="p-2 whitespace-nowrap">{formatearFechaGuayaquil(regla.fechaActualizacionUtc, idioma)}</td>
                      <td className="p-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            actualizarRegla.reset()
                            setReglaEditar(regla)
                          }}
                        >
                          <Pencil className="size-4" />
                          {t('Editar')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p role="status">{t('No hay reglas configuradas.')}</p>
          )
        )}
      </section>

      <DialogoConfirmacion
        key={alertaRevisar?.idAlerta ?? 'cerrado'}
        abierto={alertaRevisar !== null}
        onAbiertoChange={(abierto) => {
          if (!abierto && !revisar.isPending) setAlertaRevisar(null)
        }}
        titulo={t('Revisar alerta #{id}', { id: alertaRevisar?.idAlerta ?? '' })}
        descripcion={t('Registra la nota de revisión para {alerta}.', { alerta: alertaRevisar?.nombreRegla ?? alertaRevisar?.codigoRegla ?? t('esta alerta') })}
        textoConfirmar={revisar.isPending ? t('Guardando…') : t('Marcar como revisada')}
        motivo={{ ...NOTA_REVISION, etiqueta: t('Nota de revisión') }}
        procesando={revisar.isPending}
        onConfirmar={async (nota) => {
          if (!alertaRevisar || !nota) return
          try {
            await revisar.mutateAsync({ idAlerta: alertaRevisar.idAlerta, nota })
          } catch {
            // ErrorApi muestra el error normalizado al cerrarse el diálogo.
          }
        }}
      />

      <DialogoEditarRegla
        key={reglaEditar?.codigo ?? 'sin-regla'}
        regla={reglaEditar}
        procesando={actualizarRegla.isPending}
        error={actualizarRegla.isError ? actualizarRegla.error : null}
        onCerrar={() => {
          if (!actualizarRegla.isPending) setReglaEditar(null)
        }}
        onGuardar={(entrada) => {
          if (!reglaEditar) return
          actualizarRegla.mutate({ codigo: reglaEditar.codigo, entrada })
        }}
      />
    </div>
  )
}

function DialogoEditarRegla({
  regla,
  procesando,
  error,
  onCerrar,
  onGuardar,
}: {
  regla: ReglaAlerta | null
  procesando: boolean
  error: unknown
  onCerrar: () => void
  onGuardar: (entrada: ActualizarReglaInput) => void
}) {
  const t = useTranslate()
  const validar = useTranslateKnown()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ActualizarReglaInput>({
    resolver: zodResolver(actualizarReglaSchema),
    defaultValues: regla
      ? {
          cantidadMinima: regla.cantidadMinima,
          ventanaMinutos: regla.ventanaMinutos,
          agruparPor: regla.agruparPor,
          estado: regla.estado,
        }
      : { cantidadMinima: 1, ventanaMinutos: 1, agruparPor: 'Usuario', estado: 'A' },
  })

  return (
    <Dialog open={regla !== null} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent showCloseButton={!procesando} className="gap-5 p-6 sm:max-w-lg">
        <form noValidate onSubmit={handleSubmit(onGuardar)} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-heading">
              {t('Editar regla {codigo}', { codigo: regla?.codigo ?? '' })}
            </DialogTitle>
            <DialogDescription>
              {regla?.nombre ?? t('El cambio requiere aprobación antes de aplicarse.')}
            </DialogDescription>
          </DialogHeader>

          {error != null && <ErrorApi error={error} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="regla-cantidadMinima">{t('Cantidad mínima (1–100000)')}</Label>
              <Input
                id="regla-cantidadMinima"
                type="number"
                min={1}
                max={100000}
                aria-invalid={!!errors.cantidadMinima}
                {...register('cantidadMinima', { valueAsNumber: true })}
              />
              {errors.cantidadMinima && (
                <p role="alert" className="text-xs text-destructive">{validar(errors.cantidadMinima.message ?? '')}</p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="regla-ventanaMinutos">{t('Ventana en minutos (1–43200)')}</Label>
              <Input
                id="regla-ventanaMinutos"
                type="number"
                min={1}
                max={43200}
                aria-invalid={!!errors.ventanaMinutos}
                {...register('ventanaMinutos', { valueAsNumber: true })}
              />
              {errors.ventanaMinutos && (
                <p role="alert" className="text-xs text-destructive">{validar(errors.ventanaMinutos.message ?? '')}</p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="regla-agruparPor">{t('Agrupar por')}</Label>
              <select id="regla-agruparPor" className={SELECT} {...register('agruparPor')}>
                {AGRUPAR_POR_OPCIONES.map((opcion) => (
                  <option key={opcion} value={opcion}>{t(opcion)}</option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="regla-estado">{t('Estado')}</Label>
              <select id="regla-estado" className={SELECT} {...register('estado')}>
                <option value="A">{t('Activa')}</option>
                <option value="I">{t('Inactiva')}</option>
              </select>
            </div>
          </div>

          <DialogFooter className="-mx-6 -mb-6 px-6">
            <Button type="button" variant="outline" disabled={procesando} onClick={onCerrar}>
              {t('Cancelar')}
            </Button>
            <Button type="submit" disabled={procesando} aria-busy={procesando}>
              {procesando ? t('Enviando…') : t('Solicitar cambio')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
