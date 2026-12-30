import { useLayoutEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, RefreshCw } from 'lucide-react'
import { useAuthStore } from '@/features/auth'
import { consultarArchivo, descargarCorte } from '@/features/aprobaciones/api/archivoAutorizado'
import { type ApiError, toApiError } from '@/shared/api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Badge, Button, ErrorApi } from '@/shared/ui'

type Props = { id: number; formato: string; filas?: number; ocupado: boolean }

function reconsultar(error: ApiError) {
  const { status, code } = error
  return code !== 'CONTENIDO_ALTERADO' && (!status || status === 409 || status === 429 || status >= 500)
}

export function ArchivoAutorizado({ id, formato, filas, ocupado }: Props) {
  const t = useTranslate()
  const usuario = useAuthStore(s => s.user)
  const [error, informar] = useState<ApiError>()
  const [entregada, confirmar] = useState(false)
  const [enCurso, bloquear] = useState(false)
  const control = useRef<AbortController | null>(null)
  const consulta = useQuery({
    queryKey: ['archivo-autorizado', usuario?.idOrganizacion, usuario?.idUsuario, usuario?.idAgencia, usuario?.autorizacion?.version, id],
    queryFn: ({ signal }) => consultarArchivo(id, signal),
    retry: false, gcTime: 0, refetchOnWindowFocus: false,
  })
  useLayoutEffect(() => {
    const cancelar = () => control.current?.abort()
    const salir = useAuthStore.subscribe((s, anterior) => {
      if (s.user !== anterior.user) cancelar()
    })
    return () => { salir(); cancelar() }
  }, [])
  const vence = consulta.data?.vence ?? 0
  const [ahora, reloj] = useState(Date.now)
  useLayoutEffect(() => {
    if (!vence) return
    const timer = setTimeout(() => reloj(Date.now()), Math.max(0, vence - Date.now()))
    return () => clearTimeout(timer)
  }, [vence])
  const recibido = consulta.data?.estado
  const vencida = recibido === 'disponible' && vence <= ahora
  const estado = entregada ? 'consumida' : vencida ? 'vencida' : recibido
  const etiquetas = {
    disponible: t('Disponible'), consumida: t('Consumida'), vencida: t('Vencida'),
    incompatible: t('Incompatible'), contenido_no_reproducible: t('Contenido no reproducible'),
  }
  const pendiente = ocupado || enCurso || consulta.isFetching
  async function descargar() {
    if (control.current || pendiente || estado !== 'disponible' || consulta.isError) return
    if (vence <= Date.now()) { reloj(Date.now()); return }
    const peticion = new AbortController()
    control.current = peticion
    bloquear(true)
    informar(undefined)
    try {
      await descargarCorte(id, formato, peticion.signal)
      confirmar(true)
    } catch (fallo) {
      if (peticion.signal.aborted) return
      const api = toApiError(fallo)
      informar(api)
      if (api.status === 429) await new Promise(resolve => setTimeout(resolve, 1000))
      if (!peticion.signal.aborted && reconsultar(api)) {
        await consulta.refetch()
      }
    } finally {
      control.current = null
      bloquear(false)
    }
  }
  const fallo = consulta.error ? toApiError(consulta.error) : error
  const bloqueada = fallo && !reconsultar(fallo)
  return <>
    {filas !== undefined && <span>{t('{filas} filas', { filas })}</span>}
    {estado && !consulta.isError && !bloqueada && <Badge role="status">{etiquetas[estado]}</Badge>}
    {fallo && <ErrorApi error={fallo} mensaje={fallo.code === 'CONTENIDO_ALTERADO' ? t('No se pudo verificar la integridad. Contacta con soporte.') : undefined} />}
    {estado === 'contenido_no_reproducible' && <p>{t('Falta el contenido original o cambió. Puedes preparar otra exportación.')}</p>}
    {estado === 'incompatible' && <p>{t('Revisa la entidad, la agencia y la resolución de la solicitud.')}</p>}
    {!bloqueada && !entregada && <Button type="button" variant="outline" size="sm" disabled={pendiente}
      onClick={() => { informar(undefined); void consulta.refetch() }}><RefreshCw aria-hidden />{t('Actualizar archivo')}</Button>}
    {estado === 'disponible' && !consulta.isError && !bloqueada && <Button type="button" size="sm" disabled={pendiente}
      onClick={() => void descargar()}><Download aria-hidden />{t('Descargar archivo autorizado')}</Button>}
  </>
}
