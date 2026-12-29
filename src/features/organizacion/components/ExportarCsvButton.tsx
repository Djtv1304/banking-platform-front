import { descargarArchivo } from '@/shared/lib/descarga'
import { useExportacion } from '@/features/aprobaciones/useExportacion'
import { recibirArchivo } from '@/shared/api/exportacion'
import { Download } from 'lucide-react'

import { useAuthStore } from '@/features/auth'
import { apiClient, ApiError } from '@/shared/api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Button } from '@/shared/ui'

interface ExportarCsvButtonProps {
  ruta: string
  parametros: Record<string, string | number | boolean>
  metodo?: 'GET' | 'POST'
  archivo: string
  etiqueta?: string
}

export function ExportarCsvButton({ ruta, parametros, metodo = 'GET', archivo, etiqueta }: ExportarCsvButtonProps) {
  const t = useTranslate()
  const autorizado = useAuthStore((state) => state.user?.permisos.includes('org-exportar') ?? false)
  const exportacion = useExportacion<void>({
    mensajeInvalido: t('El servidor no devolvió un archivo CSV.'),
    recurso: autorizado ? archivo.replace(/\.csv$/, '') : undefined,
    mutationFn: async (_, signal) => {
      const filtros = { ...parametros, formato: 'csv' }
      const { data, headers } = await recibirArchivo(metodo === 'POST'
        ? apiClient.post<unknown>(ruta, filtros, { signal })
        : apiClient.get<unknown>(ruta, { params: filtros, signal }), signal)
      if (typeof data !== 'string' || !String(headers['content-type']).startsWith('text/csv')) {
        throw new ApiError(t('El servidor no devolvió un archivo CSV.'), 200, 'respuesta_invalida')
      }
      descargarArchivo(archivo, new Blob([data], { type: 'text/csv;charset=utf-8' }))
    },
  })
  if (!autorizado) return null
  const pendiente = exportacion.isPending
  return <div className="flex flex-col gap-2">
    <Button type="button" variant="outline" disabled={pendiente} onClick={() => exportacion.mutate()}>
      <Download aria-hidden />
      {exportacion.ocupado ? t('Preparando CSV…') : etiqueta ?? t('Exportar CSV')}
    </Button>
    {exportacion.aviso}
  </div>
}
