import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient, toApiError } from '@/shared/api'
import { Button } from '@/shared/ui'
import { CLIENTES_ENDPOINTS } from '@/features/clientes/api/clientes.contract'
import { formatearFecha } from '@/features/clientes/lib/consulta'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { ConsentimientoEmpresa, type AltaEmpresa } from '@/features/clientes/components/ConsentimientoEmpresa'
import { DialogoFicha } from '@/features/clientes/components/DialogoFicha'
import { useArchivosCliente } from '@/features/clientes/hooks/useConsultaClientes'

type Version = AltaEmpresa['representacion'] & {
  idVersion: number; fechaInicio: string; fechaFin: string | null; registradoPor: number; fechaRegistro: string;
  nombres: Record<string, string>; consentimiento: AltaEmpresa['consentimientoEmpresarial'] | null;
  admiteArchivos?: boolean;
}

export function RepresentacionCliente({ id, editable, verArchivos }: { id: number; editable: boolean; verArchivos: boolean }) {
  const t = useTranslate()
  const locale = LOCALES[useLanguage()]
  const fechaVisible = (valor: string) => formatearFecha(valor, locale)
  const [editar, setEditar] = useState(false)
  const disparador = useRef<HTMLButtonElement>(null)
  const queryClient = useQueryClient()
  const queryKey = ['clientes', id, 'representacion'] as const
  const ruta = `${CLIENTES_ENDPOINTS.detalle(id)}/relaciones/representacion`
  const historial = useQuery({
    queryKey,
    queryFn: async ({ signal }) => (await apiClient.get<Version[]>(ruta, { signal })).data,
  })
  const cambiar = useMutation({
    mutationFn: async (datos: AltaEmpresa['representacion'] & { idVersionAnterior: number }) => apiClient.post(ruta, datos),
    onSuccess: async () => { setEditar(false); await queryClient.invalidateQueries({ queryKey }) },
  })
  const vigente = historial.data?.find(v => v.fechaFin === null)
  const puedeVincular = verArchivos && vigente?.admiteArchivos === true
  const archivos = useArchivosCliente(id, editar && puedeVincular)
  const respaldos = archivos.data?.archivos.filter(a =>
    a.claseDocumento === 'NOMBRAMIENTO' && a.estadoAnalisis === 'Limpio',
  )
  return <section className="grid gap-4">
    <h3 className="text-lg font-semibold">{t('Representación legal')}</h3>
    {historial.isPending && <p role="status">{t('Consultando representación.')}</p>}
    {historial.isError && <p role="alert">{t('No se pudo consultar la representación.')} <Button type="button" onClick={() => void historial.refetch()}>{t('Reintentar')}</Button><CodigoSoporte error={historial.error} /></p>}
    {historial.isSuccess && !historial.data.length && <p>{t('Sin representación empresarial registrada.')}</p>}
    {historial.data?.map(v => <article key={v.idVersion} className="grid gap-2 rounded-xl border p-4">
      <h4 className="font-semibold">{v.fechaFin ? t('Versión anterior') : t('Vigente')} · {v.fechaFin
        ? t('Desde {start} hasta {end}', { start: fechaVisible(v.fechaInicio), end: fechaVisible(v.fechaFin) })
        : t('Desde el {date}', { date: fechaVisible(v.fechaInicio) })}</h4>
      <p>{t('Mínimo de firmas: {minimum}. Registrada por usuario {id} el {date}.', { minimum: v.minimoFirmantes, id: v.registradoPor, date: fechaVisible(v.fechaRegistro) })}</p>
      <ul>{v.representantes.map(p => <li key={p.idCliente}>
        {v.nombres[p.idCliente] || t('Ficha {id}', { id: p.idCliente })} · {p.cargo}{v.obligatorios.includes(p.idCliente) && <> · {t('Firma obligatoria')}</>}
        {' · '}{p.respaldo.tipo}: {p.respaldo.referencia}
        {verArchivos && p.idArchivoSoporte && <> · {t('Archivo #{id}', { id: p.idArchivoSoporte })}</>}
        {p.respaldoContinuidad && <> · {t('Continuidad: {reference}', { reference: p.respaldoContinuidad.referencia })}</>}
        {verArchivos && p.idArchivoContinuidad && <> · {t('Archivo de continuidad #{id}', { id: p.idArchivoContinuidad })}</>}
      </li>)}</ul>
      {v.consentimiento && <div>
        <p>{t('Consentimiento {version}', { version: v.consentimiento.versionTexto })}</p>
        <ul>{v.consentimiento.firmas.map(f => <li key={f.idFirmante}>
          {v.nombres[f.idFirmante]} · {fechaVisible(f.fechaFirma)} · {f.respaldo.referencia}
        </li>)}</ul>
      </div>}
    </article>)}
    {editable && vigente && <Button ref={disparador} type="button" variant="outline" onClick={() => { cambiar.reset(); setEditar(true) }}>{t('Cambiar representación')}</Button>}
    {editar && vigente && <DialogoFicha titulo={t('Cambiar representación')} descripcion={t('Registra la nueva regla y sus representantes; la versión anterior se conserva en el historial.')} disparador={disparador} cerrar={() => setEditar(false)} ocupado={cambiar.isPending}>
      <fieldset disabled={cambiar.isPending}>
        {puedeVincular && archivos.isError && <p role="alert">{t('No se pudieron consultar los archivos de respaldo.')}<CodigoSoporte error={archivos.error} /></p>}
        <ConsentimientoEmpresa cambio respaldos={puedeVincular ? respaldos : undefined} volver={() => setEditar(false)} guardar={async ({ representacion }) => {
        try {
          await cambiar.mutateAsync({ ...representacion, idVersionAnterior: vigente.idVersion })
          return true
        } catch { return false }
      }} />
      {cambiar.isError && <p role="alert">{toApiError(cambiar.error).message}<CodigoSoporte error={cambiar.error} /></p>}
      </fieldset>
    </DialogoFicha>}
  </section>
}
