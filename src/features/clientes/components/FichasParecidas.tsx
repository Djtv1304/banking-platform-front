import { useEffect, useRef } from 'react'
import { Link } from 'react-router'

import type { FichaParecida } from '@/features/clientes/api/fichas-repetidas'
import { esEstadoCliente, varianteEstado } from '@/features/clientes/lib/consulta'
import type { Message } from '@/shared/i18n/catalog'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Badge, Button } from '@/shared/ui'

const COINCIDENCIAS: Partial<Record<string, Message>> = {
  NACIMIENTO: 'fecha de nacimiento',
  TELEFONO: 'celular',
  CORREO: 'correo',
}

/** CLI-I02 · Antes del alta: personas que podrían ser la misma. Avisa, pero no impide registrar */
export function FichasParecidas({ fichas, error, reintentar, seguir }: {
  fichas: readonly FichaParecida[]
  error?: unknown
  reintentar: () => void
  seguir: () => void
}) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const lista = new Intl.ListFormat(LOCALES[useLanguage()])
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => panel.current?.focus(), [fichas, error])

  const coincidencias = (ficha: FichaParecida) => lista.format([
    t('nombre'),
    ...ficha.coincidencias.flatMap((codigo) => {
      const texto = COINCIDENCIAS[codigo]
      return texto ? [t(texto)] : []
    }),
  ])

  return (
    <div ref={panel} tabIndex={-1} className="mt-6 rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <Aviso tono={error ? 'error' : 'info'} error={error ?? undefined}>
        {error ? <p>{t('No pudimos comprobar si ya tiene una ficha.')}</p> : <>
          <p className="font-semibold text-heading">
            {fichas.length === 1 ? t('Ya hay una ficha parecida') : t('Ya hay {total} fichas parecidas', { total: fichas.length })}
          </p>
          <ul className="grid gap-3">
            {fichas.map((ficha) => <li key={ficha.idCliente} className="grid gap-1">
              <p className="flex flex-wrap items-center gap-2 font-medium text-heading">
                {ficha.nombre} · {ficha.identificacion}
                <Badge variant={varianteEstado(ficha.estado)}>{esEstadoCliente(ficha.estado) ? localize(ficha.estado) : ficha.estado}</Badge>
              </p>
              <p>{t('Coincide en: {datos}', { datos: coincidencias(ficha) })}</p>
              {/* En otra pestaña: aquí se perdería lo que ya se escribió */}
              <Link to={`/clientes-busqueda/${ficha.idCliente}`} target="_blank" rel="noopener noreferrer"
                aria-label={t('Abrir la ficha de {nombre} en otra pestaña', { nombre: ficha.nombre })}
                className="w-fit rounded font-medium text-link underline focus-visible:outline-2">{t('Abrir ficha')}</Link>
            </li>)}
          </ul>
        </>}
        <div className="flex flex-wrap gap-2">
          {Boolean(error) && <Button type="button" variant="outline" onClick={reintentar}>{t('Reintentar')}</Button>}
          <Button type="button" variant="outline" onClick={seguir}>{t('Seguir con el registro')}</Button>
        </div>
      </Aviso>
    </div>
  )
}
