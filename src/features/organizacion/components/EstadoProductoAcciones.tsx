import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { z } from 'zod'

import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { apiClient, toApiError } from '@/shared/api'
import { Aviso, Button } from '@/shared/ui'
import { mensajeErrorProducto } from '@/features/organizacion/lib/producto-form'

const solicitudSchema = z.object({ idSolicitud: z.number() })
const historialSchema = z.array(z.object({
  idSolicitud: z.number(),
  antes: z.string(),
  despues: z.string(),
  fechaInicio: z.string(),
  solicitante: z.string(),
  aprobador: z.string(),
}))

type Destino = 'Activo' | 'Suspendido' | 'Retirado'

export function EstadoProductoAcciones({ ruta, estado, puedeSolicitar }: {
  ruta: string
  estado: string
  puedeSolicitar: boolean
}) {
  const t = useTranslate()
  const tConocido = useTranslateKnown()
  const language = useLanguage()
  const estadoVisible = (value: string) => value === 'Activo' ? t('Activo') : value === 'Suspendido' ? t('Suspendido') : value === 'Retirado' ? t('Retirado') : value
  const [mostrarHistorial, setMostrarHistorial] = useState(false)
  const [destino, setDestino] = useState<Destino | null>(null)
  const historial = useQuery({
    queryKey: ['productos', 'historial-estado', ruta],
    enabled: mostrarHistorial,
    queryFn: async ({ signal }) => historialSchema.parse(
      (await apiClient.get(`${ruta}/historial`, { signal })).data,
    ),
  })
  const solicitud = useMutation({
    mutationFn: async (nuevo: Destino) => solicitudSchema.parse(
      (await apiClient.post(`${ruta}/estado`, { estado: nuevo })).data,
    ),
    onSuccess: () => setDestino(null),
  })

  const elegirDestino = (nuevo: Destino | null) => {
    solicitud.reset()
    setDestino(nuevo)
  }

  return <div className="flex flex-col gap-2">
    <div className="flex flex-wrap gap-2">
      {puedeSolicitar && estado !== 'Retirado' && (
        <Button size="sm" variant="outline" disabled={solicitud.isPending}
          onClick={() => elegirDestino(estado === 'Activo' ? 'Suspendido' : 'Activo')}>
          {estado === 'Activo' ? t('Suspender') : t('Activar')}
        </Button>
      )}
      {puedeSolicitar && (estado === 'Activo' || estado === 'Suspendido') && (
        <Button size="sm" variant="outline" disabled={solicitud.isPending}
          onClick={() => elegirDestino('Retirado')}>{t('Retirar')}</Button>
      )}
      <Button size="sm" variant="ghost" aria-expanded={mostrarHistorial}
        onClick={() => setMostrarHistorial(!mostrarHistorial)}>{t('Historial de estado')}</Button>
    </div>
    {destino && <div className="flex flex-wrap items-center gap-2">
      <span>{t('Solicitar cambio a {estado}', { estado: estadoVisible(destino) })}</span>
      <Button size="sm" disabled={solicitud.isPending} onClick={() => solicitud.mutate(destino)}>{t('Solicitar aprobación')}</Button>
      <Button size="sm" variant="ghost" disabled={solicitud.isPending} onClick={() => elegirDestino(null)}>{t('Cancelar')}</Button>
    </div>}
    {solicitud.isSuccess && !destino && <p role="status">{t('Solicitud {id} pendiente de aprobación.', { id: solicitud.data.idSolicitud })}</p>}
    {solicitud.isError && <Aviso tono="error" error={solicitud.error}>{mensajeErrorProducto(toApiError(solicitud.error), tConocido)}</Aviso>}
    {mostrarHistorial && (
      historial.isError ? <Aviso tono="error" error={historial.error}>{mensajeErrorProducto(toApiError(historial.error), tConocido)}</Aviso>
        : historial.isPending ? <p role="status">{t('Cargando historial…')}</p>
          : historial.data.length ? (
            <ul className="space-y-2 text-sm">
              {historial.data.map(cambio => <li key={cambio.idSolicitud}>
                <p>{estadoVisible(cambio.antes)} → {estadoVisible(cambio.despues)} · {new Date(cambio.fechaInicio).toLocaleString(language === 'es' ? 'es-EC' : 'en-US', { timeZone: 'America/Guayaquil' })}</p>
                <p>{t('Solicitó {nombre}', { nombre: cambio.solicitante })} · {t('Aprobó {nombre}', { nombre: cambio.aprobador })}</p>
              </li>)}
            </ul>
          ) : <p>{t('Sin cambios de estado aprobados.')}</p>
    )}
  </div>
}
