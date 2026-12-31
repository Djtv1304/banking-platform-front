import { useMutation } from '@tanstack/react-query'
import type { FormEvent } from 'react'

import { verificarDocumento, type DocumentoVerificado } from '@/features/verificacion/api/verificacion.api'
import { toApiError } from '@/shared/api'
import { formatDate } from '@/shared/i18n/formats'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { InstitucionDocumentTitle } from '@/shared/institucion'
import { Aviso, Button, ErrorApi, InsigniaEstado, Input, Label, ThemeToggle } from '@/shared/ui'
import { LanguageMenu } from '@/shared/ui/language-menu'

const ESTADOS: Record<string, string> = { VIGENTE: 'Vigente', ANULADO: 'Anulado', REDIMIDO: 'Redimido' }

/** GOB-I02 · Pantalla pública: quien recibe un documento comprueba que la cooperativa lo emitió. Sin sesión. */
export function VerificarDocumentoPage() {
  const t = useTranslate()
  const verificar = useMutation({ mutationFn: verificarDocumento })

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const codigo = String(new FormData(evento.currentTarget).get('codigo') ?? '').trim()
    if (codigo && !verificar.isPending) verificar.mutate(codigo)
  }

  return (
    <div className="flex min-h-svh bg-shell p-4 sm:p-6">
      <InstitucionDocumentTitle pagina={t('Verificar un documento')} />
      <main className="flex flex-1 flex-col rounded-[28px] bg-panel p-6">
        <div className="flex flex-wrap justify-end gap-2">
          <LanguageMenu />
          <ThemeToggle />
        </div>
        <div className="mx-auto grid w-full max-w-xl flex-1 content-center gap-5 py-10">
          <section className="grid gap-5 rounded-3xl border border-border bg-card p-6 sm:p-8">
            <div className="grid gap-2">
              <h1 className="text-2xl font-bold text-heading">{t('Verificar un documento')}</h1>
              <p id="codigo-ayuda" className="text-muted-foreground">{t('Escribe el código impreso en el documento. No importan los espacios ni las mayúsculas.')}</p>
            </div>
            <form className="grid gap-3" onSubmit={enviar}>
              <Label htmlFor="codigo">{t('Código de verificación')}</Label>
              <Input id="codigo" name="codigo" required maxLength={200} autoComplete="off" autoCapitalize="characters" spellCheck={false}
                aria-describedby="codigo-ayuda" className="font-mono" onChange={() => { if (!verificar.isIdle && !verificar.isPending) verificar.reset() }} />
              <Button type="submit" disabled={verificar.isPending}>{verificar.isPending ? t('Verificando…') : t('Verificar')}</Button>
            </form>
            {verificar.isError && <Rechazo error={verificar.error} />}
          </section>
          {verificar.data && <Resultado documento={verificar.data} />}
        </div>
      </main>
    </div>
  )
}

function Rechazo({ error }: { error: unknown }) {
  const t = useTranslate()
  const { status, code } = toApiError(error)
  if (code === 'CODIGO_NO_VALIDO') return <Aviso tono="error">{t('El código no es válido. Revisa que esté completo.')}</Aviso>
  if (status === 429) return <Aviso tono="error">{t('Hiciste demasiadas consultas. Espera un minuto e inténtalo de nuevo.')}</Aviso>
  return <ErrorApi error={error} mensaje={t('No se pudo verificar el documento. Inténtalo más tarde.')} />
}

function Resultado({ documento }: { documento: DocumentoVerificado }) {
  const t = useTranslate()
  const conocido = useTranslateKnown()
  const language = useLanguage()
  const datos = [
    [t('Emitido por'), documento.entidad],
    [t('Fecha de emisión'), formatDate(language, documento.fecha)],
    ...documento.campos.map(({ etiqueta, valor }) => [conocido(etiqueta), valor]),
  ]
  return (
    <section role="status" className="grid gap-4 rounded-3xl border border-border bg-card p-6 sm:p-8">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold text-heading">{conocido(documento.nombre)}</h2>
        <InsigniaEstado tono={documento.valido ? 'exito' : 'peligro'}>{conocido(ESTADOS[documento.estado] ?? documento.estado)}</InsigniaEstado>
      </div>
      <p>{documento.valido ? t('El documento es auténtico y está vigente.') : t('El documento es auténtico, pero ya no tiene validez.')}</p>
      <dl className="grid gap-4 sm:grid-cols-2">
        {datos.map(([nombre, valor]) => (
          <div key={nombre}><dt className="text-sm text-muted-foreground">{nombre}</dt><dd className="break-words font-semibold text-heading">{valor}</dd></div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">{t('Compara estos datos con los del documento que recibiste.')}</p>
    </section>
  )
}
