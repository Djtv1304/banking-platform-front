import { type SubmitEvent, useState } from 'react'

import { comprobarIntegridad } from '@/features/caja/lib/verificacion-comprobante'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, ErrorApi, Input } from '@/shared/ui'

export function VerificarComprobante() {
  const t = useTranslate()
  const [estado, setEstado] = useState<'espera' | 'validando' | 'valido' | 'invalido' | 'error'>('espera')
  const [error, setError] = useState<{ causa: unknown }>()
  async function verificar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (estado === 'validando') return
    const datos = new FormData(evento.currentTarget)
    setError(undefined)
    const pdf = datos.get('pdf')
    const codigo = String(datos.get('codigo') ?? '').trim()
    if (!(pdf instanceof File) || pdf.size === 0 || pdf.size > 5 * 1024 * 1024) {
      setEstado('error')
      return
    }
    setEstado('validando')
    try {
      setEstado(await comprobarIntegridad(codigo, pdf) ? 'valido' : 'invalido')
    } catch (causa) {
      setError({ causa })
      setEstado('error')
    }
  }
  return (
    <details className="rounded-lg border border-border p-3 text-sm">
      <summary className="cursor-pointer font-medium">{t('Verificar comprobante')}</summary>
      <p className="my-2 text-muted-foreground">{t('Usa el código impreso y el PDF original. El documento se comprueba en este navegador.')}</p>
      <form onSubmit={evento => void verificar(evento)} onChange={() => setEstado('espera')}>
        <fieldset className="grid gap-3 sm:grid-cols-2" disabled={estado === 'validando'}>
          <label className="grid gap-1">{t('Código de verificación')}
            <Input name="codigo" required pattern="[0-9a-fA-F]{32}" minLength={32} maxLength={32} autoComplete="off" />
          </label>
          <label className="grid gap-1">{t('Comprobante PDF')}
            <Input name="pdf" type="file" accept="application/pdf,.pdf" required />
          </label>
          <Button type="submit" variant="outline" className="w-fit">{estado === 'validando' ? t('Verificando…') : t('Verificar comprobante')}</Button>
        </fieldset>
      </form>
      {estado === 'valido' && <Aviso className="mt-3">{t('El PDF coincide con el comprobante emitido.')}</Aviso>}
      {estado === 'invalido' && <Aviso className="mt-3" tono="error">{t('El PDF o el código no coinciden con un comprobante verificable de tu agencia.')}</Aviso>}
      {estado === 'error' && (error
        ? <ErrorApi className="mt-3" error={error.causa} mensaje={t('No se pudo verificar el comprobante. Comprueba el archivo y vuelve a intentarlo. Máximo 5 MB.')} />
        : <Aviso className="mt-3" tono="error">{t('No se pudo verificar el comprobante. Comprueba el archivo y vuelve a intentarlo. Máximo 5 MB.')}</Aviso>)}
    </details>
  )
}
