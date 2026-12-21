import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Palette } from 'lucide-react'

import { guardarColorTema, obtenerTemaInstitucional, TEMA_INSTITUCIONAL_KEY } from '@/features/parametros/api/parametros.api'
import { ErrorParametro } from '@/features/parametros/components/ErrorParametro'
import { COLOR_TEMA_DEFECTO, esHexColor, hoyYYYYMMDD, normalizarHexColor } from '@/features/parametros/lib/tema-color'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Badge, Button } from '@/shared/ui'

export function SelectorColorTema() {
  const t = useTranslate()
  const queryClient = useQueryClient()
  const [borrador, setBorrador] = useState<string | null>(null)
  const [guardado, setGuardado] = useState(false)

  const tema = useQuery({
    queryKey: TEMA_INSTITUCIONAL_KEY,
    queryFn: ({ signal }) => obtenerTemaInstitucional(signal),
    retry: false,
  })

  const colorVigente = tema.data?.colorTema ? normalizarHexColor(tema.data.colorTema) : COLOR_TEMA_DEFECTO
  const colorSeleccionado = borrador ?? colorVigente
  const sinCambios = Boolean(tema.data) && colorSeleccionado === colorVigente

  const mutacion = useMutation({
    mutationFn: (color: string) => guardarColorTema(color, hoyYYYYMMDD()),
    onSuccess: async () => {
      setBorrador(null)
      setGuardado(true)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: TEMA_INSTITUCIONAL_KEY }),
        queryClient.invalidateQueries({ queryKey: ['parametros'] }),
      ])
    },
  })

  function alEnviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!esHexColor(colorSeleccionado)) return
    setGuardado(false)
    mutacion.mutate(normalizarHexColor(colorSeleccionado))
  }

  return (
    <section aria-labelledby="color-tema-titulo" className="rounded-3xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="color-tema-titulo" className="flex items-center gap-2 text-lg font-semibold text-heading">
            <Palette className="size-5 text-link" aria-hidden="true" />
            {t('Color institucional')}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t('Personaliza el color principal del sistema para toda la institución.')}
          </p>
        </div>
        {tema.data && (
          <Badge variant="secondary">
            {tema.data.origen === 'DEFECTO' ? t('Predeterminado') : t('Color personalizado')}
          </Badge>
        )}
      </div>

      <form onSubmit={alEnviar} className="mt-4 flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-3 text-sm font-medium text-heading">
          <input
            type="color"
            value={colorSeleccionado}
            onChange={(event) => {
              setGuardado(false)
              setBorrador(event.target.value.toUpperCase())
            }}
            aria-label={t('Color institucional')}
            className="h-10 w-14 cursor-pointer rounded-lg border border-border bg-field p-1"
          />
          <code className="rounded-md bg-muted px-2.5 py-1 font-mono text-sm font-semibold">
            {colorSeleccionado}
          </code>
        </label>

        <Button type="submit" disabled={mutacion.isPending || sinCambios || !esHexColor(colorSeleccionado)}>
          {mutacion.isPending ? t('Guardando…') : t('Guardar color')}
        </Button>
      </form>

      {guardado && (
        <Aviso className="mt-4">{t('Color institucional actualizado.')}</Aviso>
      )}
      {mutacion.isError && (
        <div className="mt-4">
          <ErrorParametro error={mutacion.error} />
        </div>
      )}
    </section>
  )
}
