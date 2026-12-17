import type { AvisoUsuario } from '@/features/usuarios/lib/avisoUsuario'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Link } from 'react-router'
import { useDetalleAprobacion } from '@/features/aprobaciones/hooks/useAprobaciones'
import { Aviso, Button, ErrorApi } from '@/shared/ui'
import {
  useConsultarCambio,
  useFinalizarSolicitudRoles,
  useRecuperacionUsuario,
  useSolicitudRoles,
} from '@/features/usuarios/hooks/useUsuarios'

export function RecuperacionUsuario({ idUsuario, onConfirmado }: {
  idUsuario: number
  onConfirmado?: (mensaje: AvisoUsuario) => void
}) {
  const t = useTranslate()
  const pendiente = useRecuperacionUsuario(idUsuario)
  const consulta = useConsultarCambio(idUsuario)
  if (!pendiente) return null

  return <Aviso tono="error">
    {t('Consulta el cambio pendiente antes de guardar.')}
    {consulta.data === false && <p>{t("La ficha aún no confirma el cambio. Si persiste, solicita una revisión operativa.")}</p>}
    {consulta.isError && <ErrorApi error={consulta.error} />}
    <Button variant="outline" size="sm" className="w-fit" disabled={consulta.isPending} onClick={async () => {
      try {
        if (await consulta.mutateAsync()) onConfirmado?.({ mensaje: 'Consultamos el estado confirmado del usuario.' })
      } catch { /* La consulta conserva el bloqueo y muestra su error. */ }
    }}>{t("Consultar estado del cambio")}</Button>
  </Aviso>
}

export function SeguimientoCambioUsuario({ idUsuario, onConfirmado }: {
  idUsuario: number
  onConfirmado: (mensaje: AvisoUsuario) => void
}) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const solicitud = useSolicitudRoles(idUsuario)
  const consulta = useDetalleAprobacion(solicitud?.idSolicitud ?? 0)
  const finalizar = useFinalizarSolicitudRoles(idUsuario)
  const estado = consulta.data?.estado ?? solicitud?.estado

  const actualizar = async () => {
    const resultado = await consulta.refetch()
    if (resultado.isError || !resultado.data) return
    const { estado } = resultado.data
    if (estado === 'Pendiente' || estado === 'Aprobada') return
    try {
      await finalizar.mutateAsync(estado === 'Ejecutada')
      onConfirmado(estado === 'Ejecutada'
        ? { mensaje: 'La solicitud se ejecutó. La ficha muestra los roles confirmados.' }
        : { mensaje: 'La solicitud quedó {estado}.', estadoSolicitud: estado })
    } catch { /* Se conserva la solicitud para volver a consultar. */ }
  }

  return <>
    <RecuperacionUsuario idUsuario={idUsuario} onConfirmado={onConfirmado} />
    {solicitud && <Aviso>
      <p>{t('Solicitud de roles #{id} · {estado}', { id: solicitud.idSolicitud, estado: localize(estado ?? '') })}</p>
      <Link className="w-fit font-medium text-link underline" to={'/aprobaciones/' + solicitud.idSolicitud}>{t("Consultar solicitud")}</Link>
      {consulta.isError && <ErrorApi error={consulta.error} />}
      {finalizar.isError && <ErrorApi error={finalizar.error} />}
      <Button variant="outline" size="sm" className="w-fit" disabled={consulta.isFetching || finalizar.isPending} onClick={() => void actualizar()}>
        {t("Actualizar estado de la solicitud")}
      </Button>
    </Aviso>}
  </>
}
