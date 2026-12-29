import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { SubmitEvent } from 'react'

import { useTextosFichaCliente } from '@/features/parametros/hooks/useTextosFichaCliente'
import { apiClient, toApiError } from '@/shared/api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, Input, Textarea } from '@/shared/ui'

export function EditarTextosFichaCliente() {
  const t = useTranslate()
  const cliente = useQueryClient()
  const textos = useTextosFichaCliente()
  const guardar = useMutation({
    mutationFn: async ({ destino, texto }: { destino: 'etiqueta' | 'ayuda'; texto: string }) => {
      if (destino === 'etiqueta') await apiClient.put(textos.rutaEtiqueta, { texto })
      else await apiClient.put(textos.rutaAyuda, {
        texto, manualClave: textos.consultaAyuda.data?.manualClave ?? null,
      })
    },
    onSuccess: (_, { destino }) => cliente.invalidateQueries({
      queryKey: destino === 'etiqueta' ? textos.claveEtiqueta : textos.claveAyuda, exact: true,
    }),
  })
  function enviar(evento: SubmitEvent<HTMLFormElement>, destino: 'etiqueta' | 'ayuda') {
    evento.preventDefault()
    const texto = String(new FormData(evento.currentTarget).get('texto') ?? '').trim()
    if (texto && !guardar.isPending) guardar.mutate({ destino, texto })
  }
  const error = guardar.error ?? textos.consultaEtiqueta.error ?? textos.consultaAyuda.error
  return <details className="rounded-lg border border-border p-3 text-sm">
    <summary className="cursor-pointer font-medium">{t('Personalizar la ficha del cliente')}</summary>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <form className="grid gap-2" onSubmit={evento => enviar(evento, 'etiqueta')}>
        <label className="grid gap-1">{t('Etiqueta del cliente')}
          <Input key={textos.rotulo} name="texto" defaultValue={textos.rotulo ?? t('Cliente')} maxLength={200} required />
        </label>
        <Button type="submit" className="w-fit" disabled={guardar.isPending || !textos.consultaEtiqueta.isSuccess}>{t('Guardar etiqueta')}</Button>
      </form>
      <form className="grid gap-2" onSubmit={evento => enviar(evento, 'ayuda')}>
        <label className="grid gap-1">{t('Ayuda de la ficha')}
          <Textarea key={textos.textoAyuda} name="texto" defaultValue={textos.textoAyuda} maxLength={2000} required />
        </label>
        <Button type="submit" className="w-fit" disabled={guardar.isPending || !textos.consultaAyuda.isSuccess}>{t('Guardar ayuda')}</Button>
      </form>
    </div>
    {error && <Aviso tono="error">{toApiError(error).message}</Aviso>}
    {guardar.isSuccess && <Aviso>{t('Cambios guardados.')}</Aviso>}
  </details>
}
