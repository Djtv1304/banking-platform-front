import { detalleCampos } from '@/features/organizacion/lib/errores-campo'
import { useState } from 'react'

import { toApiError } from '@/shared/api'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { formatCurrency } from '@/shared/i18n/formats'
import { centavosDeTexto } from '@/shared/lib/monto'
import { fechaEcuador } from '@/shared/lib'
import { Aviso, Button, Cargando, DialogoConfirmacion, ErrorApi, FechaInput, Input, Label, MontoInput } from '@/shared/ui'
import type { SegmentoRegistro } from '@/features/organizacion/api/entidad'
import { useRegistrarSegmento, useSegmentos } from '@/features/organizacion/hooks/useSegmentos'
import { fechaEntidad } from '@/features/organizacion/lib/entidad-form'

const MENSAJES = {
  SEGMENTO_YA_REGISTRADO: 'Ya existe el segmento de ese año o de uno posterior.',
  SEGMENTO_ANIO_FUTURO: 'Ese año todavía no tiene activos de corte.',
  LIMITES_SEGMENTO_NO_CONFIGURADOS: 'Faltan los límites de segmento del año.',
} as const

/** PAR-003 · Historial del segmento por activos. Información interna: no va en comprobantes ni a clientes */
export function SegmentosEntidad({ puedeRegistrar }: { puedeRegistrar: boolean }) {
  const t = useTranslate()
  const language = useLanguage()
  const historial = useSegmentos(true)
  return (
    <section aria-label={t('Segmento por activos')} className="rounded-2xl border border-border bg-card p-5 sm:p-6">
      <h2 className="mb-5 border-b border-border pb-3 text-lg font-semibold text-heading">{t('Segmento por activos')}</h2>
      {historial.isPending ? <Cargando texto={t('Cargando historial de segmento…')} />
        : historial.isError ? <ErrorApi error={historial.error} reintentar={() => void historial.refetch()} />
          : historial.data.length === 0 ? <Aviso>{t('Todavía no hay historial: rige el segmento de la ficha.')}</Aviso> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <caption className="sr-only">{t('Historial de segmento')}</caption>
                <thead className="text-muted-foreground">
                  <tr>{[t('Año'), t('Fecha de corte'), t('Activos al corte'), t('Segmento'), t('Vigente desde'), t('Vigente hasta')].map((c) => <th key={c} scope="col" className="p-2 font-medium">{c}</th>)}</tr>
                </thead>
                <tbody>
                  {historial.data.map((v) => (
                    <tr key={v.anio} className="border-t border-border">
                      <td className="p-2">{v.anio}</td>
                      <td className="p-2">{fechaEntidad(v.fechaCorte, language)}</td>
                      <td className="p-2 tabular-nums">{formatCurrency(language, Number(v.activosCorte), 'USD')}</td>
                      <td className="p-2">{v.segmento}</td>
                      <td className="p-2">{fechaEntidad(v.vigenteDesde, language)}</td>
                      <td className="p-2">{v.vigenteHasta ? fechaEntidad(v.vigenteHasta, language) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      {puedeRegistrar && <Registro />}
    </section>
  )
}

function Registro() {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const registrar = useRegistrarSegmento()
  const anioActual = Number(fechaEcuador().slice(0, 4))
  const [anio, setAnio] = useState(String(anioActual))
  const [fechaCorte, setFechaCorte] = useState(`${anioActual - 1}-12-31`)
  const [activos, setActivos] = useState('')
  const [confirmar, setConfirmar] = useState<SegmentoRegistro | null>(null)
  const [invalido, setInvalido] = useState(false)
  const codigo = registrar.isError ? toApiError(registrar.error).code : ''

  return (
    <form
      className="mt-6 flex flex-col gap-4"
      noValidate
      aria-label={t('Registrar segmento')}
      onSubmit={(event) => {
        event.preventDefault()
        registrar.reset()
        const centavos = centavosDeTexto(activos)
        const numero = Number(anio)
        const valido = centavos !== null && Number.isInteger(numero) && numero >= 2020 && numero <= anioActual &&
          /^\d{4}-\d{2}-\d{2}$/.test(fechaCorte) && fechaCorte <= `${numero - 1}-12-31`
        setInvalido(!valido)
        if (valido) setConfirmar({ anio: numero, fechaCorte, activosCorte: (centavos / 100).toFixed(2) })
      }}
    >
      <h3 className="font-semibold text-heading">{t('Registrar segmento')}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="segmento-anio">{t('Año')}</Label>
          <Input id="segmento-anio" type="number" min={2020} max={anioActual} value={anio} onChange={(e) => setAnio(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="segmento-activos">{t('Activos al corte (USD)')}</Label>
          <MontoInput id="segmento-activos" value={activos} onChange={setActivos} />
        </div>
      </div>
      <FechaInput id="segmento-corte" label={t('Fecha de corte')} value={fechaCorte} onChange={setFechaCorte} onBlur={() => undefined} />
      {invalido && <Aviso tono="error">{t('Revisa el año, los activos y la fecha de corte: no puede pasar del 31 de diciembre anterior.')}</Aviso>}
      {registrar.isError && <ErrorApi error={registrar.error} mensaje={detalleCampos(toApiError(registrar.error), tKnown) ?? (Object.hasOwn(MENSAJES, codigo) ? t(MENSAJES[codigo as keyof typeof MENSAJES]) : undefined)} />}
      {registrar.isSuccess && <Aviso>{t('Registramos el segmento {segmento}.', { segmento: registrar.data.segmento })}</Aviso>}
      <Button type="submit" variant="outline" className="w-fit" disabled={registrar.isPending}>{t('Registrar segmento')}</Button>
      <DialogoConfirmacion
        abierto={confirmar !== null}
        onAbiertoChange={(abierto) => !abierto && setConfirmar(null)}
        titulo={t('Registrar segmento')}
        descripcion={t('El registro queda en el historial y no se puede modificar.')}
        textoConfirmar={t('Registrar')}
        procesando={registrar.isPending}
        onConfirmar={() => { if (confirmar) registrar.mutate(confirmar, { onSettled: () => setConfirmar(null) }) }}
      />
    </form>
  )
}
