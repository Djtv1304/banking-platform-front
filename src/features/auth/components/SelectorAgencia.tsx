import { publicar } from '@/features/auth/lib/canal-sesion'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { obtenerContextoAgencias, seleccionarAgencia } from '@/features/auth/api/auth.api'
import { useAuthStore } from '@/features/auth/store/auth.store'
import { useEstadoAccesos } from '@/features/auth/store/estado-accesos.store'
import { toApiError } from '@/shared/api'
import { Button } from '@/shared/ui'
import { useTranslate } from '@/shared/i18n/use-translate'

/**
 * La selección sólo cambia después de la confirmación del BFF. Recarga la página actual con la caché
 * limpia: no vuelve a Inicio. Las demás pestañas no se recargan solas (ver AvisoCambioAgencia).
 */
export function SelectorAgencia() {
  const t = useTranslate()
  const [elegida, setElegida] = useState<string | null>(null)
  const cache = useQueryClient()
  const agenciaSesion = useAuthStore((s) => s.user?.idAgencia)
  const inicial = useRef(agenciaSesion)
  // Con la misma persona la agencia de la página no cambia: aquí sólo llega si entró otra
  useEffect(() => {
    if (inicial.current !== agenciaSesion && inicial.current !== undefined) {
      void cache.cancelQueries().then(() => { cache.clear(); window.location.reload() })
    }
  }, [agenciaSesion, cache])
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false })
  const cambio = useMutation({ mutationFn: (id: string | null) => seleccionarAgencia(id), retry: false, onSuccess: async ({ idAgencia }) => {
    publicar({ tipo: 'agencia-cambiada', idAgencia })
    await cache.cancelQueries()
    cache.clear()
    window.location.reload()
  } })
  useEffect(() => {
    if (!contexto.data) return
    const { user } = useAuthStore.getState()
    if (user && user.idAgencia !== contexto.data.idAgencia) useEstadoAccesos.setState({ agenciaCambiada: true })
  }, [contexto.data])
  if (contexto.isPending) return <span role="status" className="text-xs">{t('Verificando agencia...')}</span>
  if (contexto.isError) return <span role="alert" className="max-w-48 text-xs text-destructive">{toApiError(contexto.error).message}</span>
  const data = contexto.data
  if (!data) return null
  const actual = data.agenciasPermitidas.find((a) => a.idAgencia === data.idAgencia)
  const accesoTotal = data.alcanceGlobal || (data.accesoTodasAgencias && data.agenciasPermitidas.length > 1)
  const mostrarSelector = data.agenciasPermitidas.length > 1 || (!actual && data.agenciasPermitidas.length === 1)
  return <div className="flex flex-wrap items-center gap-2 text-xs">
    {accesoTotal && <span>{t('Acceso a todas las agencias')}</span>}
    <span>{t('Agencia operativa:') + ' '}{actual?.codigo ?? t('Ninguna elegida')}</span>
    {mostrarSelector && <>
      <select aria-label={t('Seleccionar agencia operativa')} className="max-w-48 rounded-lg border border-border bg-card p-2" value={elegida ?? data.idAgencia ?? ''} disabled={cambio.isPending} onChange={(e) => setElegida(e.target.value)}>
        <option value="" disabled>{t('Elige una agencia')}</option>
        {data.agenciasPermitidas.map((a) => <option key={a.idAgencia} value={a.idAgencia}>{a.idAgencia} - {a.codigo}</option>)}
      </select>
      <Button size="sm" disabled={!elegida || elegida === data.idAgencia || cambio.isPending} onClick={() => { if (elegida) cambio.mutate(elegida) }}>{t(cambio.isPending ? 'Cambiando...' : 'Cambiar')}</Button>
    </>}
    {data.agenciasPermitidas.length === 0 && <span role="alert">{t('No hay agencias operativas autorizadas.')}</span>}
    {cambio.isError && <span role="alert" className="text-destructive">{toApiError(cambio.error).message}</span>}
  </div>
}
