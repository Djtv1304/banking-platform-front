import { useId } from 'react'
import { useQuery } from '@tanstack/react-query'
import { archivosClienteKey, listarArchivos, type ArchivoCliente } from '@/features/clientes/api/archivos'
import { Aviso, Cargando } from '@/features/cuenta/components/Aviso'
import { Label } from '@/shared/ui'
import { toApiError } from '@/shared/api'

export function EvidenciaJudicial({ idCliente, clase, seleccion, elegir }: {
  idCliente: number
  clase: 'ORDEN_PAGO_JUDICIAL' | 'LEVANTAMIENTO_JUDICIAL'
  seleccion: ArchivoCliente | null
  elegir: (archivo: ArchivoCliente | null) => void
}) {
  const id = useId()
  const resultado = useQuery({
    queryKey: archivosClienteKey(idCliente),
    queryFn: ({ signal }) => listarArchivos(idCliente, signal),
  })
  if (resultado.isPending) return <Cargando texto="Consultando evidencia del titular…" />
  if (resultado.isError) return <Aviso tono="error">{toApiError(resultado.error).message}</Aviso>
  if (!resultado.data.clases.some(c => c.codigo === clase)) {
    return <Aviso>Esta clase documental todavía no está habilitada.</Aviso>
  }
  const archivos = resultado.data.archivos.filter(a =>
    a.claseDocumento === clase && a.estadoAnalisis === 'Limpio' && !a.reemplazado && a.modoDescarga !== 'NO_DISPONIBLE',
  )
  if (!archivos.length) return <Aviso>No hay evidencia vigente y limpia de esta clase en los archivos del titular.</Aviso>
  return <div>
    <Label htmlFor={id}>{clase === 'ORDEN_PAGO_JUDICIAL' ? 'Instrucción de pago judicial' : 'Levantamiento judicial'}</Label>
    <select id={id} className="w-full rounded-md border border-border bg-background p-2" required
      value={seleccion?.idArchivo ?? ''} onChange={e => elegir(archivos.find(a => a.idArchivo === Number(e.target.value)) ?? null)}>
      <option value="">Selecciona un documento del titular</option>
      {archivos.map(a => <option key={a.idArchivo} value={a.idArchivo}>{a.nombreOriginal} · versión {a.version} · #{a.idArchivo}</option>)}
    </select>
  </div>
}
