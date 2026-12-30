import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'

import { solicitarOperacionTerceros, type OperacionTerceros } from '@/features/organizacion/api/entidad'
import { useTranslate } from '@/shared/i18n/use-translate'
import { AvisoRequiereAprobacion, Button, ErrorApi, Input, Label } from '@/shared/ui'

/** PAR-I01: con quién opera la cooperativa solo cambia cuando lo aprueba otra persona */
export function SolicitudTerceros({ cambio, cerrar }: {
  cambio: Omit<OperacionTerceros, 'motivo'>
  cerrar: () => void
}) {
  const t = useTranslate()
  const [motivo, setMotivo] = useState('')
  const solicitud = useMutation({ mutationFn: solicitarOperacionTerceros })

  return (
    <section aria-labelledby="terceros-titulo" className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 sm:p-8">
      <h2 id="terceros-titulo" className="text-xl font-semibold text-heading">{t('Este cambio necesita otra aprobación')}</h2>
      <p className="text-sm text-muted-foreground">
        {t('Cooperativa abierta o cerrada')}: <strong>{cambio.tipoCooperativa ? t(cambio.tipoCooperativa) : '—'}</strong>
        {' · '}{t('Autorización para operar con terceros')}: <strong>{cambio.referenciaAutorizacionTerceros ?? '—'}</strong>
      </p>
      {solicitud.isSuccess ? (
        <>
          <AvisoRequiereAprobacion idSolicitud={solicitud.data.idSolicitud} />
          <Button variant="outline" className="w-fit" onClick={cerrar}>{t('Cerrar')}</Button>
        </>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(evento) => {
            evento.preventDefault()
            solicitud.mutate({ ...cambio, motivo: motivo.trim() })
          }}
        >
          <Label htmlFor="terceros-motivo">{t('Motivo')}</Label>
          <Input id="terceros-motivo" required maxLength={300} autoComplete="off" value={motivo} onChange={(evento) => setMotivo(evento.target.value)} />
          {solicitud.isError && <ErrorApi error={solicitud.error} />}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={!motivo.trim() || solicitud.isPending}>{t('Solicitar aprobación')}</Button>
            <Button type="button" variant="outline" onClick={cerrar}>{t('Cancelar')}</Button>
          </div>
        </form>
      )}
    </section>
  )
}
