import type { AvisoUsuario } from '@/features/usuarios/lib/avisoUsuario'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, ErrorApi } from '@/shared/ui'
import { useConsultarCambio, useRecuperacionUsuario } from '@/features/usuarios/hooks/useUsuarios'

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
