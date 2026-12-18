import { useState } from 'react'
import { Download } from 'lucide-react'

import { useAuthStore } from '@/features/auth'
import { apiClient } from '@/shared/api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, ErrorApi } from '@/shared/ui'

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
  const [pendiente, setPendiente] = useState(false)
  const [error, setError] = useState<{ tipo: 'formato' } | { tipo: 'api'; fallo: unknown } | null>(null)
  if (!autorizado) return null

  const exportar = async () => {
    setPendiente(true)
    setError(null)
    try {
      const filtros = { ...parametros, formato: 'csv' }
      const { data, headers } = metodo === 'POST'
        ? await apiClient.post<unknown>(ruta, filtros)
        : await apiClient.get<unknown>(ruta, { params: filtros })
      if (typeof data !== 'string' || !String(headers['content-type']).startsWith('text/csv')) {
        setError({ tipo: 'formato' })
        return
      }
      const url = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' }))
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = archivo
      enlace.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
    } catch (fallo) {
      setError({ tipo: 'api', fallo })
    } finally {
      setPendiente(false)
    }
  }

  return <div className="flex flex-col gap-2">
    <Button type="button" variant="outline" disabled={pendiente} onClick={() => void exportar()}>
      <Download aria-hidden />
      {pendiente ? t('Preparando CSV…') : etiqueta ?? t('Exportar CSV')}
    </Button>
    {error?.tipo === 'formato' && <Aviso tono="error">{t('El servidor no devolvió un archivo CSV.')}</Aviso>}
    {error?.tipo === 'api' && <ErrorApi error={error.fallo} />}
  </div>
}
