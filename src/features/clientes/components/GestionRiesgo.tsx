import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { usePuedeFuncion, useAuthStore, usePermisos } from '@/features/auth'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { AvisoRequiereAprobacion, Badge, Button } from '@/shared/ui'
import { habilitacionKey } from '@/features/clientes/api/habilitacion'
import {
  accesoRiesgo,
  consultarEstadoEvaluacion,
  estadoRiesgoKey,
  fechaRiesgoVisible,
  formatearFechaVigencia,
  listarRiesgos,
  listarTiposAntecedente,
  type RiesgoRegistrado,
  reevaluacionSchema,
  registrarEvaluacion,
  riesgoKey,
  solicitarReevaluacion,
  validezEvaluacion,
  type Riesgo,
  type RiesgoCreate,
} from '@/features/clientes/api/riesgo'
import { EvaluacionRiesgoForm } from '@/features/clientes/components/EvaluacionRiesgoForm'
import { mensajeErrorRiesgo, mensajeEvaluacionRegistrada } from '@/features/clientes/components/riesgo-presentacion'
import { DialogoFicha } from '@/features/clientes/components/DialogoFicha'

/*
 * E5-06 · Evaluación de riesgo automática y de un solo envío.
 * El backend calcula el resultado; si el cliente ya fue evaluado, solo se puede pedir una
 * reevaluación con motivo, que autoriza un supervisor o administrador (cola de aprobaciones).
 */

type Vista = 'evaluacion' | 'reevaluacion' | 'historial'

export function GestionRiesgo({
  id,
  nombre,
  estado,
  mostrarHistorialInicial = false,
}: {
  id: number
  nombre: string
  estado?: string
  mostrarHistorialInicial?: boolean
}) {
  const t = useTranslate()
  const idioma = useLanguage()
  const roles = useAuthStore((store) => store.user?.roles)
  const anterior = accesoRiesgo(roles ?? [], usePermisos())
  const acceso = { registro: usePuedeFuncion('clientes.riesgo.evaluar', anterior.registro), historial: usePuedeFuncion('clientes.riesgo.consultar', anterior.historial) }
  const cache = useQueryClient()
  const [vista, setVista] = useState<Vista | null>(mostrarHistorialInicial ? 'historial' : null)
  const disparador = useRef<HTMLButtonElement>(null)
  const [aviso, setAviso] = useState<'pendiente' | 'reevaluacion' | RiesgoRegistrado | null>(null)
  const [solicitud, setSolicitud] = useState<number | null>(null)
  const gestionable = acceso.registro && estado !== 'Eliminado'
  const consulta = useQuery({ queryKey: riesgoKey(id), queryFn: ({ signal }) => listarRiesgos(id, signal), enabled: acceso.historial, retry: false })
  const turno = useQuery({ queryKey: estadoRiesgoKey(id), queryFn: ({ signal }) => consultarEstadoEvaluacion(id, signal), enabled: gestionable, retry: false })
  const tipos = useQuery({
    queryKey: ['catalogos', 'tipos-antecedente', 'historicos'], queryFn: ({ signal }) => listarTiposAntecedente(signal, true),
    enabled: acceso.historial, staleTime: 60_000, refetchOnMount: 'always', retry: false,
  })

  const refrescar = () => Promise.allSettled([
    cache.invalidateQueries({ queryKey: riesgoKey(id) }),
    cache.invalidateQueries({ queryKey: ['clientes', 'detalle', id] }),
    cache.invalidateQueries({ queryKey: habilitacionKey(id) }),
    cache.invalidateQueries({ queryKey: ['clientes', 'busqueda'] }),
    cache.invalidateQueries({ queryKey: ['clientes', 'historial', id] }),
    cache.invalidateQueries({ queryKey: ['clientes', 'perfil', id] }),
  ])

  const mutacion = useMutation({
    mutationFn: (entrada: RiesgoCreate) => registrarEvaluacion(id, entrada),
    retry: false,
    onSuccess: async (resultado) => {
      setVista(null)
      if (resultado.tipo === 'solicitud') {
        setAviso('pendiente')
        setSolicitud(resultado.idSolicitud)
      } else {
        setSolicitud(null)
        setAviso(resultado.evaluacion)
      }
      await refrescar()
    },
  })
  const reevaluacion = useMutation({
    mutationFn: (motivo: string) => solicitarReevaluacion(id, motivo),
    retry: false,
    onSuccess: async (idSolicitud) => {
      setVista(null)
      setAviso('reevaluacion')
      setSolicitud(idSolicitud)
      await cache.invalidateQueries({ queryKey: estadoRiesgoKey(id) })
    },
  })
  if (!acceso.historial) return null
  const vigente = consulta.data?.find((fila) => fila.esVigente)
  const validez = vigente ? validezEvaluacion(vigente.vigenteHasta) : null
  const puedeEvaluar = gestionable && turno.data?.puedeEvaluar === true
  const puedeReabrir = gestionable && turno.data?.puedeEvaluar === false
  const nombreAntecedente = (idTipo: number) => tipos.data?.find((tipo) => tipo.idTipoAntecedente === idTipo)?.nombre ?? t('Tipo #{id}', { id: idTipo })
  const antecedentesDe = (fila: Riesgo) => {
    const ids = fila.antecedentes.length ? fila.antecedentes : fila.idTipoAntecedente ? [fila.idTipoAntecedente] : []
    return ids.length ? ids.map(nombreAntecedente).join(', ') : t('Ninguno')
  }
  function abrir(nueva: Vista, boton: HTMLButtonElement) {
    disparador.current = boton
    mutacion.reset()
    reevaluacion.reset()
    setAviso(null)
    setSolicitud(null)
    setVista(nueva)
  }
  const cerrar = () => {
    setVista(null)
    mutacion.reset()
    reevaluacion.reset()
  }
  const titulo = vista === 'evaluacion'
    ? (turno.data?.motivo === 'REEVALUACION_AUTORIZADA' ? t('Reevaluación de riesgo') : t('Evaluación de riesgo'))
    : vista === 'reevaluacion' ? t('Solicitar reevaluación') : t('Historial de riesgo')

  return (
    <section aria-labelledby="riesgo-titulo" className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div><h2 id="riesgo-titulo" className="text-lg font-semibold text-heading">{t("Evaluación de riesgo")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("LAFT, exposición política y antecedentes del cliente.")}</p></div>
        {puedeEvaluar && (
          <Button type="button" onClick={(e) => abrir('evaluacion', e.currentTarget)}>
            {turno.data?.motivo === 'REEVALUACION_AUTORIZADA' ? t('Realizar reevaluación') : t('Evaluar riesgo')}
          </Button>
        )}
        {puedeReabrir && <Button type="button" variant="outline" onClick={(e) => abrir('reevaluacion', e.currentTarget)}>{t("Solicitar reevaluación")}</Button>}
      </header>
      <p className="text-sm text-muted-foreground">{t("LAFT evalúa el riesgo de lavado de activos y financiamiento del terrorismo. PEP identifica a personas expuestas políticamente. El sistema calcula el resultado con los antecedentes declarados.")}</p>
      {aviso && <p role="status" className="rounded-xl border border-border bg-muted p-4 text-sm text-heading">{aviso === 'pendiente'
        ? t('La evaluación queda pendiente de la revisión del supervisor (cliente PEP o con un delito de categoría Alto).')
        : aviso === 'reevaluacion'
          ? t('Reevaluación solicitada. Un supervisor o administrador debe autorizarla antes de evaluar de nuevo.')
          : mensajeEvaluacionRegistrada(aviso, t)}</p>}
      {solicitud !== null && <AvisoRequiereAprobacion idSolicitud={solicitud} />}
      {turno.isError && <p role="alert" className="text-sm text-destructive">{mensajeErrorRiesgo(turno.error, t)}<CodigoSoporte error={turno.error} /></p>}
      {consulta.isPending && <p role="status" className="text-sm text-muted-foreground">{t("Cargando evaluaciones…")}</p>}
      {consulta.isError && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/40 p-4 text-sm"><p className="flex-1 text-destructive">{mensajeErrorRiesgo(consulta.error, t)}<CodigoSoporte error={consulta.error} /></p><Button type="button" variant="outline" disabled={consulta.isFetching} onClick={() => void consulta.refetch()}>{t("Reintentar historial")}</Button></div>}
      {consulta.isSuccess && <div className="flex flex-wrap items-center gap-3 text-sm">
        {vigente ? (
          <>
            <Badge>{t(vigente.resultadoEvaluacion)}</Badge>
            <span>{t('Riesgo LAFT')} {t(vigente.nivelRiesgoLAFT)}</span>
            <span>PEP {t(vigente.esPEP ? 'Sí' : 'No')}</span>
            <span>{t('Antecedentes')} {t(vigente.tieneAntecedentes ? 'Sí' : 'No')}</span>
            {validez && <span>{validez === 'Vencida' ? t('Vencida') : t('Vigente hasta {fecha}', { fecha: formatearFechaVigencia(vigente.vigenteHasta, idioma) })}</span>}
          </>
        ) : (
          <p className="text-muted-foreground">{t("El cliente carece de una evaluación vigente.")}</p>
        )}
      </div>}
      {consulta.isSuccess && (
        <Button type="button" variant="outline" className="self-start" onClick={(e) => abrir('historial', e.currentTarget)}>
          {t('Ver historial de riesgo ({cantidad})', { cantidad: consulta.data.length })}
        </Button>
      )}
      {(vista === 'historial' || (vista === 'evaluacion' && puedeEvaluar) || (vista === 'reevaluacion' && puedeReabrir)) && (
        <DialogoFicha titulo={titulo} descripcion={nombre} disparador={disparador} cerrar={cerrar}
          ocupado={(vista === 'evaluacion' && mutacion.isPending) || (vista === 'reevaluacion' && reevaluacion.isPending)}>
          {vista === 'evaluacion' && <EvaluacionRiesgoForm
            key={id}
            nombre={nombre}
            ocupado={mutacion.isPending}
            error={mutacion.error}
            reevaluacion={turno.data?.motivo === 'REEVALUACION_AUTORIZADA'}
            guardar={async (entrada) => { await mutacion.mutateAsync(entrada) }}
            cancelar={cerrar}
          />}
          {vista === 'reevaluacion' && <SolicitudReevaluacionForm ocupado={reevaluacion.isPending} error={reevaluacion.error}
            enviar={(motivo) => reevaluacion.mutate(motivo)} cancelar={cerrar} />}
          {vista === 'historial' && consulta.isSuccess && <div className="flex flex-col gap-3">
            {consulta.data.length === 0 && <p className="text-sm text-muted-foreground">{t("Todavía no se han registrado evaluaciones.")}</p>}
            {consulta.data.map((fila) => <article key={fila.idEvaluacion} className="rounded-xl border border-border bg-field p-4">
              <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-heading">{t('Evaluación #{id}', { id: fila.idEvaluacion })} · {t(fila.resultadoEvaluacion)}</h3><Badge variant={fila.esVigente ? 'default' : 'outline'}>{t(fila.esVigente ? 'Vigente' : 'Histórica')}</Badge></div>
              <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                <div><dt className="text-muted-foreground">{t("Fecha registrada")}</dt><dd>{fechaRiesgoVisible(fila.fechaEvaluacion, idioma)}</dd></div>
                <div><dt className="text-muted-foreground">{t("Evaluador")}</dt><dd>{t('Usuario interno #{id}', { id: fila.evaluador })}</dd></div>
                <div><dt className="text-muted-foreground">{t("Riesgo LAFT")}</dt><dd>{t(fila.nivelRiesgoLAFT)}</dd></div>
                <div><dt className="text-muted-foreground">PEP</dt><dd>{t(fila.esPEP ? 'Sí' : 'No')}</dd></div>
                <div className="sm:col-span-2"><dt className="text-muted-foreground">{t("Antecedentes")}</dt><dd>{antecedentesDe(fila)}</dd></div>
                <div><dt className="text-muted-foreground">{t("Vigente hasta")}</dt><dd>{formatearFechaVigencia(fila.vigenteHasta, idioma)}</dd></div>
                {fila.idSolicitud != null && (
                  <div className="sm:col-span-2">
                    <dt className="text-muted-foreground">{t("Aprobación")}</dt>
                    <dd>
                      <Link className="font-medium text-link underline" to={`/aprobaciones/${fila.idSolicitud}`}>
                        {t('Aprobada en la solicitud #{id}', { id: fila.idSolicitud })}
                      </Link>
                    </dd>
                  </div>
                )}
                <div className="sm:col-span-2"><dt className="text-muted-foreground">{t("Observaciones")}</dt><dd className="whitespace-pre-wrap break-words">{fila.observaciones || t('Sin observaciones registradas.')}</dd></div>
              </dl>
            </article>)}
          </div>}
        </DialogoFicha>
      )}
    </section>
  )
}

function SolicitudReevaluacionForm({ ocupado, error, enviar, cancelar }: {
  ocupado: boolean; error: Error | null; enviar: (motivo: string) => void; cancelar: () => void
}) {
  const t = useTranslate()

  const [motivo, setMotivo] = useState('')
  const [falla, setFalla] = useState<'too_small' | 'too_big' | 'otro' | null>(null)
  function solicitar(evento: FormEvent) {
    evento.preventDefault()
    const entrada = reevaluacionSchema.safeParse({ motivo })
    if (!entrada.success) {
      const codigo = entrada.error.issues[0]?.code
      setFalla(codigo === 'too_small' || codigo === 'too_big' ? codigo : 'otro')
      return
    }
    setFalla(null)
    enviar(entrada.data.motivo)
  }
  return (
    <form onSubmit={solicitar} noValidate className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t('El cliente ya fue evaluado. Para volver a evaluarlo, explica el motivo: un supervisor o administrador debe autorizarlo y la autorización sirve para una sola evaluación.')}</p>
      <label htmlFor="riesgo-reevaluacion-motivo" className="text-sm font-medium text-heading">{t('Motivo')}</label>
      <textarea id="riesgo-reevaluacion-motivo" value={motivo} maxLength={300} rows={4} disabled={ocupado}
        onChange={(e) => setMotivo(e.target.value)} aria-invalid={!!falla} aria-describedby="riesgo-reevaluacion-ayuda"
        className="w-full rounded-xl border border-border bg-field p-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      <p id="riesgo-reevaluacion-ayuda" className="text-sm text-muted-foreground">{t('{cantidad}/300 caracteres.', { cantidad: motivo.length })}</p>
      {falla && <p role="alert" className="text-sm text-destructive">{t(falla === 'too_small' ? 'Explica el motivo (10 caracteres o más).' : falla === 'too_big' ? 'Usa hasta 300 caracteres.' : 'Revisa el motivo.')}</p>}
      {error && <p role="alert" className="rounded-xl border border-destructive/40 p-4 text-sm text-destructive">{mensajeErrorRiesgo(error, t)}<CodigoSoporte error={error} /></p>}
      <div className="flex flex-wrap justify-end gap-3">
        <Button type="button" variant="outline" size="form" disabled={ocupado} onClick={cancelar}>{t('Cancelar')}</Button>
        <Button type="submit" size="form" disabled={ocupado}>{t(ocupado ? 'Enviando…' : 'Solicitar reevaluación')}</Button>
      </div>
    </form>
  )
}
