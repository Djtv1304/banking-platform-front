import { useState, type FormEvent } from 'react'
import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { formatRol, hasAnyRole, useAuthStore } from '@/features/auth'
import { consultarCampana, decidirAcceso, listarCampanas, type AccesoPorCertificar, type DecisionCertificacion, type EquipoCertificacion } from '@/features/seguridad/api/certificacion.api'
import { CrearCampanaCertificacion } from '@/features/seguridad/components/CrearCampanaCertificacion'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Badge, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle, ErrorApi, Label, Textarea } from '@/shared/ui'

const RUTA_LISTA = ['seguridad', 'certificaciones'] as const

function fecha(valor: string, idioma: string) {
  return new Intl.DateTimeFormat(idioma, { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Guayaquil' }).format(new Date(valor))
}

function fechaPeriodo(valor: string, idioma: string) {
  return new Intl.DateTimeFormat(idioma, { dateStyle: 'short', timeZone: 'UTC' }).format(new Date(valor))
}

type Seleccion = { acceso: AccesoPorCertificar; decision: DecisionCertificacion }

function DetalleCampana({ equipo, consultadoEn, alDecidir }: { equipo: EquipoCertificacion; consultadoEn: number; alDecidir: (seleccion: Seleccion) => void }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const decididos = equipo.accesos.filter((acceso) => acceso.decision !== null).length
  const vencida = Date.parse(equipo.venceUtc) <= consultadoEn
  const abierta = !equipo.cerradaUtc && !vencida

  return (
    <section className="space-y-4" aria-label={t('Accesos del equipo')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-heading">{t('Accesos del equipo')}</h2>
          <p className="text-sm text-muted-foreground">{t('Plazo de revisión')} · {fecha(equipo.venceUtc, idioma)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge>{t('{decididos} de {total} revisados', { decididos, total: equipo.accesos.length })}</Badge>
          <Badge variant="outline">{equipo.cerradaUtc ? t('Cerrada') : vencida ? t('Vencida') : t('Abierta')}</Badge>
        </div>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[46rem] text-left text-sm">
          <thead className="border-b border-border bg-muted/30 text-muted-foreground">
            <tr>{(['Persona', 'Rol', 'Agencias', 'Último acceso', 'Decisión'] as const).map((encabezado) => <th key={encabezado} scope="col" className="p-3 font-medium">{t(encabezado)}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-border">
            {equipo.accesos.map((acceso) => (
              <tr key={acceso.idAcceso}>
                <th scope="row" className="p-3 font-medium">{acceso.nombre}</th>
                <td className="p-3">{formatRol(acceso.codigoAcceso)}</td>
                <td className="p-3">{acceso.agencias.join(', ') || '—'}</td>
                <td className="p-3">{acceso.ultimoAcceso ? fecha(acceso.ultimoAcceso, idioma) : '—'}</td>
                <td className="p-3">
                  {acceso.decision ? (
                    <div className="space-y-1">
                      <Badge variant="outline">{acceso.decision === 'Confirmar' ? t('Confirmado') : t('Acceso retirado')}</Badge>
                      <p className="break-words">{acceso.comentario}</p>
                      <p className="text-xs text-muted-foreground">{t('Usuario #{id}', { id: acceso.decididoPor ?? '—' })} · {acceso.fechaDecisionUtc ? fecha(acceso.fechaDecisionUtc, idioma) : '—'}</p>
                    </div>
                  ) : abierta ? (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" onClick={() => alDecidir({ acceso, decision: 'Confirmar' })}>{t('Confirmar')}</Button>
                      <Button variant="outline" onClick={() => alDecidir({ acceso, decision: 'Retirar' })}>{t('Retirar')}</Button>
                    </div>
                  ) : <Badge variant="outline">{t('Pendiente')}</Badge>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function DialogoDecision({ idCampana, seleccion, alCerrar, alGuardar }: {
  idCampana: number
  seleccion: Seleccion
  alCerrar: () => void
  alGuardar: () => Promise<void>
}) {
  const t = useTranslate()
  const [comentario, setComentario] = useState('')
  const texto = comentario.trim()
  const cambio = useMutation({
    mutationFn: () => decidirAcceso(idCampana, seleccion.acceso.idAcceso, seleccion.decision, texto),
    onSuccess: async () => { await alGuardar(); alCerrar() },
  })

  function guardar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (texto.length > 0 && !cambio.isPending) cambio.mutate()
  }

  return (
    <Dialog open onOpenChange={(abierto) => { if (!abierto && !cambio.isPending) alCerrar() }}>
      <DialogContent showCloseButton={!cambio.isPending}>
        <DialogTitle>{seleccion.decision === 'Retirar' ? t('Retirar acceso') : t('Confirmar acceso')}</DialogTitle>
        <DialogDescription>{seleccion.acceso.nombre} · {formatRol(seleccion.acceso.codigoAcceso)}</DialogDescription>
        <form onSubmit={guardar} className="space-y-3">
          {seleccion.decision === 'Retirar' && <Aviso>{t('El retiro quita este rol y cierra las sesiones activas de la persona en la cooperativa.')}</Aviso>}
          {seleccion.decision === 'Confirmar' && <label><input required type="checkbox" /> Confirmo que este acceso sigue siendo necesario y se limita a las funciones asignadas.</label>}
          <Label htmlFor="cert-comentario">{t('Comentario de la decisión')}</Label>
          <Textarea id="cert-comentario" required maxLength={500} value={comentario} onChange={(e) => setComentario(e.target.value)} disabled={cambio.isPending} />
          {cambio.isError && <ErrorApi error={cambio.error} />}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={cambio.isPending} onClick={alCerrar}>{t('Cancelar')}</Button>
            <Button type="submit" variant={seleccion.decision === 'Retirar' ? 'destructive' : 'default'} disabled={!texto || cambio.isPending}>{t(seleccion.decision)}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function CertificacionAccesosPage() {
  const t = useTranslate()
  const idioma = useLanguage()
  const usuario = useAuthStore((state) => state.user)
  const cache = useQueryClient()
  const llave = [...RUTA_LISTA, usuario?.idOrganizacion, usuario?.idUsuario] as const
  const [elegida, setElegida] = useState<number | null>(null)
  const [seleccion, setSeleccion] = useState<Seleccion | null>(null)
  const lista = useQuery({ queryKey: llave, queryFn: ({ signal }) => listarCampanas(signal), gcTime: 0, retry: false })
  const id = elegida ?? lista.data?.[0]?.idCampana
  const equipo = useQuery({
    queryKey: [...llave, id],
    queryFn: id === undefined ? skipToken : ({ signal }) => consultarCampana(id, signal),
    gcTime: 0,
    retry: false,
  })

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <h1 className="text-[32px] font-bold leading-tight text-heading sm:text-[40px]">{t('Certificación de accesos')}</h1>
      {lista.isPending && <p role="status">{t('Cargando campañas…')}</p>}
      {lista.isError && <ErrorApi error={lista.error} reintentar={() => void lista.refetch()} />}
      {lista.isSuccess && hasAnyRole(usuario?.roles ?? [], ['ADMIN']) && <CrearCampanaCertificacion alCrear={() => void lista.refetch()} />}
      {lista.data?.some(c => !c.cerradaUtc && Date.parse(c.venceUtc) <= lista.dataUpdatedAt) && <p role="alert">Hay certificaciones vencidas. Solicita una nueva revisión a Seguridad.</p>}
      {lista.data?.length === 0 && <Aviso>{t('Todavía no tienes campañas asignadas.')}</Aviso>}
      {!!lista.data?.length && (
        <div className="max-w-md space-y-2">
          <Label htmlFor="cert-campana">{t('Campaña')}</Label>
          <select id="cert-campana" className="h-11 w-full rounded-xl border border-border bg-background px-3" value={id} onChange={(e) => { setElegida(Number(e.target.value)); setSeleccion(null) }}>
            {lista.data.map((campana) => <option key={campana.idCampana} value={campana.idCampana}>#{campana.idCampana} · {fechaPeriodo(campana.periodoDesde, idioma)} – {fechaPeriodo(campana.periodoHasta, idioma)} · {campana.decididos}/{campana.total}</option>)}
          </select>
        </div>
      )}
      {id !== undefined && equipo.isPending && <p role="status">{t('Cargando accesos…')}</p>}
      {equipo.isError && <ErrorApi error={equipo.error} reintentar={() => void equipo.refetch()} />}
      {equipo.data && <DetalleCampana equipo={equipo.data} consultadoEn={equipo.dataUpdatedAt} alDecidir={setSeleccion} />}
      {seleccion && id !== undefined && <DialogoDecision idCampana={id} seleccion={seleccion} alCerrar={() => setSeleccion(null)} alGuardar={() => cache.invalidateQueries({ queryKey: llave })} />}
    </div>
  )
}
