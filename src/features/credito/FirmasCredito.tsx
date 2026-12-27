import { estadoCredito, ErrorInterfazCredito, errorCredito } from '@/features/credito/presentacion'
import { useTranslate } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/shared/api'
import { Button, Input } from '@/shared/ui'

type Firma = { tipo: string; versionPlan: number; soporte: 'PDF' | 'FISICO'; fechaUtc: string }

export function FirmasCredito({ id, version }: { id: number; version: number }) {
  const t = useTranslate()
  const url = '/api/v1/creditos/solicitudes/' + id + '/firmas'
  const [fisico, setFisico] = useState(false)
  const [tipoEvidencia, setTipoEvidencia] = useState('GARANTIA_CONSTITUIDA')
  const cache = useQueryClient()
  const clave = ['creditos', 'firmas', id] as const
  const firmas = useQuery({
    queryKey: clave,
    queryFn: async ({ signal }) => (await apiClient.get<Firma[]>(url, { signal })).data,
    gcTime: 0,
  })
  const requisitos = useQuery({
    queryKey: ['creditos', 'requisitos-desembolso', id],
    queryFn: async ({ signal }) => (await apiClient.get<{ codigo: string; estado: string }[]>(
      '/api/v1/creditos/solicitudes/' + id + '/requisitos-desembolso', { signal },
    )).data,
    gcTime: 0,
  })
  const registrar = useMutation({
    mutationFn: async (formulario: FormData) => {
      const tipo = formulario.get('tipo') === 'CONTRATO' ? 'CONTRATO' : 'PAGARE'
      const destino = url + '/' + version + '/' + tipo
      if (fisico) {
        await apiClient.post(destino + '/archivo-fisico', { referencia: formulario.get('referencia') })
      } else {
        const archivo = formulario.get('archivo')
        if (!(archivo instanceof File) || archivo.size <= 0 || archivo.size > 5 * 1024 * 1024) {
          throw new ErrorInterfazCredito('Seleccione un PDF de hasta 5 MB.')
        }
        await apiClient.post(destino + '/pdf', archivo, { headers: { 'Content-Type': 'application/pdf' } })
      }
    },
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: clave }),
        cache.invalidateQueries({ queryKey: ['creditos', 'requisitos-desembolso', id] }),
      ])
    },
  })
  const evidencia = useMutation({
    mutationFn: async (formulario: FormData) => {
      await apiClient.post(
        `/api/v1/creditos/solicitudes/${id}/planes/${version}/evidencias-desembolso/${tipoEvidencia}`,
        {
          referencia: formulario.get('referencia'),
          ...(tipoEvidencia === 'SEGURO_ACEPTADO'
            ? { versionCondiciones: Number(formulario.get('versionCondiciones')) }
            : {}),
        },
      )
    },
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ['creditos', 'requisitos-desembolso', id] })
    },
  })
  return <section className="grid gap-2">
    <h4 className="font-semibold">{t("Documentos firmados")}</h4>
    {firmas.isError && <p role="alert">{t("No se pudieron consultar las firmas.")}</p>}
    <ul className="list-disc pl-5">{firmas.data?.map(firma =>
      <li key={firma.versionPlan + '-' + firma.tipo}>
        {firma.tipo} {t("· Versión")} {firma.versionPlan} · {firma.soporte === 'PDF' ? t("Copia PDF") : t("Archivo físico")}
      </li>,
    )}</ul>
    <form className="grid gap-2" onSubmit={event => {
      event.preventDefault()
      registrar.mutate(new FormData(event.currentTarget))
    }}>
      <label>{t("Documento")} <select name="tipo" className="block rounded border p-2">
        <option value="PAGARE">{t("Pagaré")}</option><option value="CONTRATO">{t("Contrato")}</option>
      </select></label>
      <label><input type="checkbox" checked={fisico} onChange={e => setFisico(e.target.checked)} /> {t("Firmado y archivado en físico")}</label>
      {fisico
        ? <label>{t("UUID del archivo físico")} <Input name="referencia" required /></label>
        : <label>{t("Copia firmada en PDF")} <Input type="file" name="archivo" accept="application/pdf" required /></label>}
      <label><input type="checkbox" required /> {t("Confirmo que el documento corresponde a la versión")} {version} {t("y está firmado.")}</label>
      <Button type="submit" disabled={registrar.isPending}>{t("Registrar firma")}</Button>
    </form>
    {registrar.isError && <p role="alert">{errorCredito(t, registrar.error)}</p>}
    {registrar.isSuccess && <p role="status">{t("Firma registrada.")}</p>}
    <h4 className="font-semibold">{t("Requisitos de desembolso")}</h4>
    <form className="grid gap-2" onSubmit={event => {
      event.preventDefault()
      evidencia.mutate(new FormData(event.currentTarget))
    }}>
      <label>{t("Tipo de evidencia")} <select value={tipoEvidencia} onChange={event => setTipoEvidencia(event.target.value)} className="block rounded border p-2">
        <option value="GARANTIA_CONSTITUIDA">{t("Garantía constituida")}</option>
        <option value="SEGURO_ACEPTADO">{t("Aceptación de seguro")}</option>
      </select></label>
      <label>{t("UUID del respaldo")} <Input name="referencia" required /></label>
      {tipoEvidencia === 'SEGURO_ACEPTADO' &&
        <label>{t("Versión de las condiciones")} <Input name="versionCondiciones" type="number" min={1} max={2147483647} step={1} required /></label>}
      <Button type="submit" disabled={evidencia.isPending}>{t("Registrar evidencia")}</Button>
    </form>
    {evidencia.isError && <p role="alert">{t("No se pudo registrar la evidencia.")}</p>}
    {evidencia.isSuccess && <p role="status">{t("Evidencia registrada. Pendiente de validación.")}</p>}
    {requisitos.isError && <p role="alert">{t("No se pudieron verificar los requisitos.")}</p>}
    <ul className="list-disc pl-5">{requisitos.data?.map(requisito =>
      <li key={requisito.codigo}>{estadoCredito(t, requisito.codigo)} · {estadoCredito(t, requisito.estado)}</li>,
    )}</ul>
  </section>
}
