import { useAuthStore } from '@/features/auth'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError } from '@/shared/api'
import { Badge, Button } from '@/shared/ui'
import { consultarBuro, obtenerBuroVigente, type ReporteBuro } from '@/features/clientes/api/buro-credito'
import { formatearFecha } from '@/features/clientes/lib/consulta'

const DOLARES = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
const HORA_ECUADOR = new Intl.DateTimeFormat('es-EC', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'America/Guayaquil',
})

export function BuroCredito({ idCliente }: { idCliente: number }) {
  const cache = useQueryClient()
  const usuario = useAuthStore(estado => estado.user)
  const key = ['creditos', 'buro-vigente', idCliente, usuario?.idUsuario, usuario?.idAgencia] as const
  const vigente = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => obtenerBuroVigente(idCliente, signal),
    gcTime: 0,
    staleTime: 0,
    retry: false,
  })
  const consulta = useMutation({
    mutationFn: () => consultarBuro(idCliente),
    gcTime: 0,
    retry: false,
    onSuccess: (reporte) => cache.setQueryData(key, reporte),
  })

  if (vigente.isPending) return <p role="status">Verificando si hay un reporte vigente…</p>
  const error = vigente.error instanceof ApiError ? vigente.error : null
  const errorConsulta = consulta.error instanceof ApiError ? consulta.error : null
  if ([error?.code, errorConsulta?.code].includes('CONSENTIMIENTO_REQUERIDO')) {
    return <p role="status">El cliente debe registrar su consentimiento antes de consultar el buró.</p>
  }

  if (vigente.isSuccess) return <Resumen reporte={vigente.data} />

  if (error?.code !== 'BURO_SIN_REPORTE_VIGENTE') {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3">
        <p>{vigente.error.message}</p>
        <Button type="button" variant="outline" onClick={() => void vigente.refetch()}>Reintentar</Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-sm text-muted-foreground">El cliente tiene consentimiento registrado. Aún no hay un reporte vigente.</p>
      <Button type="button" disabled={consulta.isPending} onClick={() => consulta.mutate()}>
        {consulta.isPending ? 'Consultando…' : 'Consultar buró'}
      </Button>
      {consulta.isError && <p role="alert" className="text-sm text-destructive">{consulta.error.message}</p>}
    </div>
  )
}

function Resumen({ reporte }: { reporte: ReporteBuro }) {
  const datos = [
    ['Puntaje', reporte.score],
    ['Peor mora (días)', reporte.diasMoraMaxima],
    ['Operaciones castigadas', reporte.operacionesCastigadas],
    ['Deuda total en el sistema', DOLARES.format(reporte.deudaSistema)],
    ['Historial positivo', reporte.historialPositivo],
    ['Alerta de fraude', reporte.historialFraude ? 'Sí' : 'No'],
    ['Fecha del reporte', formatearFecha(reporte.fechaReporte)],
    ['Fecha de consulta', HORA_ECUADOR.format(new Date(reporte.fechaConsulta))],
    ['Vigente hasta', formatearFecha(reporte.vigenteHasta)],
  ] as const

  return (
    <>
      <div><Badge variant="secondary">{reporte.origen}</Badge></div>
      <dl className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {datos.map(([etiqueta, valor]) => (
          <div key={etiqueta}>
            <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
            <dd className="font-medium text-heading">{valor}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}
