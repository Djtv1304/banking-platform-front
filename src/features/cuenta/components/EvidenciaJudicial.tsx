import { useTranslate } from '@/shared/i18n/use-translate'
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
  const t = useTranslate()
  const id = useId()
  const resultado = useQuery({
    queryKey: archivosClienteKey(idCliente),
    queryFn: ({ signal }) => listarArchivos(idCliente, signal),
  })
  if (resultado.isPending) return <Cargando texto={t("Consultando evidencia del titular…")} />
  if (resultado.isError) return <Aviso tono="error">{toApiError(resultado.error).message}</Aviso>
  if (!resultado.data.clases.some(c => c.codigo === clase)) {
    return <Aviso>{t("Esta clase documental todavía no está habilitada.")}</Aviso>
  }
  const archivos = resultado.data.archivos.filter(a =>
    a.claseDocumento === clase && a.estadoAnalisis === 'Limpio' && !a.reemplazado && a.modoDescarga !== 'NO_DISPONIBLE',
  )
  if (!archivos.length) return <Aviso>{t("No hay evidencia vigente y limpia de esta clase en los archivos del titular.")}</Aviso>
  return <div>
    <Label htmlFor={id}>{clase === 'ORDEN_PAGO_JUDICIAL' ? t("Instrucción de pago judicial") : t("Levantamiento judicial")}</Label>
    <select id={id} className="w-full rounded-md border border-border bg-background p-2" required
      value={seleccion?.idArchivo ?? ''} onChange={e => elegir(archivos.find(a => a.idArchivo === Number(e.target.value)) ?? null)}>
      <option value="">{t("Selecciona un documento del titular")}</option>
      {archivos.map(a => <option key={a.idArchivo} value={a.idArchivo}>{a.nombreOriginal} {t("· versión")} {a.version} · #{a.idArchivo}</option>)}
    </select>
  </div>
}
