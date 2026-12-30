import { ErrorInterfazCredito, errorCredito } from '@/features/credito/presentacion'
import { useTranslate } from '@/shared/i18n/use-translate'
import { useMutation } from '@tanstack/react-query'
import { apiClient } from '@/shared/api'
import { Button } from '@/shared/ui'

type Tipo = 'PAGARE' | 'CONTRATO'
function GenerarBorrador({ raiz, tipo }: { raiz: string; tipo: Tipo }) {
  const t = useTranslate()
  const url = raiz + '/instrumentos-demo/' + tipo
  const generar = useMutation({
    mutationFn: async () => { await apiClient.post(url) },
  })
  const descargar = useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.get<Blob>(url, { responseType: 'blob' })
      if (data.type !== 'application/pdf') throw new ErrorInterfazCredito('El servidor no devolvió un PDF.')
      const archivo = URL.createObjectURL(data)
      const enlace = document.createElement('a')
      enlace.href = archivo
      enlace.download = 'borrador-qa-' + tipo.toLowerCase() + '.pdf'
      enlace.click()
      setTimeout(() => URL.revokeObjectURL(archivo), 0)
    },
  })
  const nombre = tipo === 'PAGARE' ? 'pagaré' : 'contrato'
  return <div>
    {generar.isSuccess
      ? <Button type="button" disabled={descargar.isPending} onClick={() => descargar.mutate()}>
          {t("Descargar borrador de")} {nombre}
        </Button>
      : <Button type="button" disabled={generar.isPending} onClick={() => generar.mutate()}>
          {t("Generar borrador de")} {nombre}
        </Button>}
    {generar.isError && <p role="alert">{errorCredito(t, generar.error)}</p>}
    {descargar.isError && <p role="alert">{errorCredito(t, descargar.error)}</p>}
  </div>
}

export function InstrumentosDemo({ raiz }: { raiz: string }) {
  const t = useTranslate()
  return <fieldset className="grid gap-2" data-funcion-desarrollo="instrumentos-demo">
    <legend>{t("Instrumentos de prueba · sin validez institucional")}</legend>
    <GenerarBorrador raiz={raiz} tipo="PAGARE" />
    <GenerarBorrador raiz={raiz} tipo="CONTRATO" />
  </fieldset>
}
