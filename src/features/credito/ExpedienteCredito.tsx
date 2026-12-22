import { estadoCredito, ErrorInterfazCredito } from '@/features/credito/presentacion'
import { useTranslate } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { apiClient, toApiError } from '@/shared/api'
import { useAuthStore } from '@/features/auth'
import { Button } from '@/shared/ui'

type Expediente = {
  planes: { version: number; fecha: string; vigente: boolean }[]
  garantes: { idGarante: number; nombre: string; estado: string }[]
  retencion: { monto: string; estado: string; fechaInicio: string; fechaFin: string | null } | null
  firmas: { tipo: string; version: number; soporte: string }[]
}

export function ExpedienteCredito({ id, seccion }: Readonly<{ id: string; seccion: 'planes' | 'garantias' | 'documentos' }>) {
  const t = useTranslate()
  const [descargando, setDescargando] = useState(false)
  const [error, setError] = useState(false)
  const raiz = `/api/v1/creditos/${encodeURIComponent(id)}`
  const usuario = useAuthStore(estado => estado.user)
  const expediente = useQuery({
    queryKey: ['creditos', 'expediente', id, usuario?.idUsuario, usuario?.idAgencia],
    queryFn: async ({ signal }) => (await apiClient.get<Expediente>(`${raiz}/expediente`, { signal })).data,
  })

  async function descargar(version: number) {
    setDescargando(true)
    setError(false)
    try {
      const { data } = await apiClient.get<Blob>(`${raiz}/planes/${version}`, { responseType: 'blob' })
      if (data.type !== 'application/pdf') throw new ErrorInterfazCredito('El archivo no es un PDF')
      const url = URL.createObjectURL(data)
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = `plan-credito-${id}-v${version}.pdf`
      enlace.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      setError(true)
    } finally {
      setDescargando(false)
    }
  }

  if (expediente.isPending) return <p role="status">{t("Cargando expediente…")}</p>
  if (expediente.isError) return <p role="alert">{toApiError(expediente.error).message}</p>

  const { planes, garantes, retencion, firmas } = expediente.data
  return <section aria-label={t("Expediente del crédito")} className="grid gap-4 rounded-lg border p-4">
    {seccion === 'planes' && <div>
      <h3 className="font-semibold">{t("Planes de amortización")}</h3>
      {planes.length === 0 ? <p>{t("No hay planes archivados.")}</p> : <ul>{planes.map(plan =>
        <li key={plan.version} className="flex flex-wrap items-center gap-2">
          <span>{t("Versión")} {plan.version} · {plan.fecha} · {plan.vigente ? t("Vigente") : t("Histórica")}</span>
          <Button type="button" disabled={descargando} onClick={() => { void descargar(plan.version) }}>
            {t("Descargar versión")} {plan.version}
          </Button>
        </li>
      )}</ul>}
      {error && <p role="alert">{t("No se pudo descargar el plan.")}</p>}
    </div>}
    {seccion === 'garantias' && <div>
      <h3 className="font-semibold">{t("Garantes y retención")}</h3>
      {garantes.length === 0 ? <p>{t("No hay garantes registrados.")}</p> : <ul>{garantes.map(garante =>
        <li key={garante.idGarante}>{garante.nombre} · {estadoCredito(t, garante.estado)}</li>
      )}</ul>}
      {retencion ? <p>{t("Retención de USD")} {retencion.monto} · {estadoCredito(t, retencion.estado)} · {retencion.fechaInicio}</p>
        : <p>{t("Sin retención vinculada.")}</p>}
    </div>}
    {seccion === 'documentos' && <div>
      <h3 className="font-semibold">{t("Documentos firmados")}</h3>
      {firmas.length === 0 ? <p>{t("No hay firmas registradas.")}</p> : <ul>{firmas.map(firma =>
        <li key={`${firma.version}-${estadoCredito(t, firma.tipo)}`}>{estadoCredito(t, firma.tipo)} {t("· Versión")} {firma.version} · {estadoCredito(t, firma.soporte)}</li>
      )}</ul>}
    </div>}
  </section>
}
