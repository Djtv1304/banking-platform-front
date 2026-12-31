import { useState } from 'react'

import { nombreVisible, useBuscarClientes } from '@/features/clientes'
import { CampoBusqueda } from '@/features/credito/CampoBusqueda'
import { useCarteraCliente, useResumenCredito } from '@/features/credito/cartera.api'
import { ETIQUETA } from '@/features/credito/configuracion.campos'
import { DatoCredito } from '@/features/credito/FilaRevision'
import { useFechaCorta } from '@/features/credito/fechas'
import { errorCredito } from '@/features/credito/presentacion'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando } from '@/shared/ui'

export type ClienteElegido = { id: number; nombre: string }

/** La búsqueda por documento es exacta; por nombre exige tres letras (CLI-03) */
function filtroCliente(q: string | null) {
  if (!q) return null
  if (/^\d+$/.test(q)) return q.length >= 10 && q.length <= 13 ? { identificacion: q } : null
  return q.length >= 3 ? { nombre: q } : null
}

/** Llega al crédito por su cliente, sin que nadie tenga que saber el número interno. */
export function SeleccionCredito({ cliente, credito, elegirCliente, elegirCredito }: {
  cliente?: ClienteElegido
  credito: string
  elegirCliente: (cliente: ClienteElegido) => void
  elegirCredito: (credito: string) => void
}) {
  const t = useTranslate()
  const [q, consultar] = useState<string | null>(null)
  const filtro = filtroCliente(q)
  const lista = useBuscarClientes(filtro)
  const clientes = (lista.data?.items ?? []).map(c => ({ valor: String(c.idCliente), nombre: nombreVisible(c), detalle: c.identificacion }))
  return <div className="grid min-w-0 grid-cols-1 gap-4">
    <CampoBusqueda etiqueta={t('Cliente')} marcador={t('Buscar por nombre, cédula o RUC')} textoBuscando={t('Buscando clientes…')}
      ayuda={t('Escribe al menos tres letras del nombre o el número completo del documento.')}
      valor={cliente ? String(cliente.id) : ''} elegida={cliente?.nombre ?? ''} q={q} consultar={consultar} opciones={clientes}
      cargando={filtro !== null && (lista.isPending || lista.isPlaceholderData)} error={lista.error} incompleta={filtro === null}
      aviso={!!lista.data && lista.data.total > clientes.length && t('Hay más clientes: escribe el nombre completo.')}
      elegir={c => elegirCliente({ id: Number(c.valor), nombre: c.nombre })} />
    {cliente && <CreditosDelCliente key={cliente.id} idCliente={cliente.id} credito={credito} elegir={elegirCredito} />}
    {credito && <ResumenDelCredito key={credito} credito={credito} />}
  </div>
}

function CreditosDelCliente({ idCliente, credito, elegir }: { idCliente: number; credito: string; elegir: (credito: string) => void }) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const moneda = new Intl.NumberFormat(LOCALES[useLanguage()], { style: 'currency', currency: 'USD' })
  const cartera = useCarteraCliente(idCliente)
  if (cartera.isPending) return <Cargando texto={t('Cargando créditos…')} />
  if (cartera.isError) return <Aviso tono="error" error={cartera.error}>{errorCredito(t, cartera.error)}
    <Button type="button" variant="outline" className="w-fit" onClick={() => void cartera.refetch()}>{t('Reintentar')}</Button></Aviso>
  const propios = cartera.data.filter(c => c.titular)
  if (!propios.length) return <Aviso>{t('Este cliente no tiene créditos a su nombre en esta agencia.')}</Aviso>
  return <fieldset className="grid min-w-0 gap-2">
    <legend className={`mb-2 ${ETIQUETA}`}>{t('Crédito que se revisa')}</legend>
    {propios.map(c => <label key={c.idCredito} htmlFor={`credito-${c.idCredito}`} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border bg-field px-4 py-3 has-checked:border-primary has-checked:bg-primary/10 has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
      <input id={`credito-${c.idCredito}`} type="radio" name="credito" className="size-4 shrink-0 accent-primary outline-none" value={c.idCredito}
        checked={credito === String(c.idCredito)} onChange={() => elegir(String(c.idCredito))} />
      <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="font-semibold break-words text-heading">{c.numeroCredito}</span>
        <span className="text-sm text-muted-foreground tabular-nums">{localize(c.estado)} · {t('Capital pendiente')} {moneda.format(Number(c.capitalPendiente))}</span>
      </span>
    </label>)}
  </fieldset>
}

function ResumenDelCredito({ credito }: { credito: string }) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const locale = LOCALES[useLanguage()]
  const fecha = useFechaCorta()
  const moneda = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' })
  const porcentaje = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 4 })
  const resumen = useResumenCredito(credito)
  if (resumen.isPending) return <Cargando texto={t('Cargando el resumen del crédito…')} />
  if (resumen.isError) return <Aviso tono="error" error={resumen.error}>{errorCredito(t, resumen.error)}
    <Button type="button" variant="outline" className="w-fit" onClick={() => void resumen.refetch()}>{t('Reintentar')}</Button></Aviso>
  const datos = resumen.data
  const sinPagar = datos.cuotas.filter(c => !['PAGADA', 'CANCELADA'].includes(c.estado.toUpperCase()))
  const primera = sinPagar.map(c => c.vencimiento).sort()[0]
  return <section aria-labelledby="resumen-credito" className="grid gap-3 rounded-xl border border-border bg-background p-4">
    <h3 id="resumen-credito" className="font-semibold text-heading">{t('Resumen del crédito')} {datos.numeroCredito}</h3>
    <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <DatoCredito titulo={t('Estado')}>{localize(datos.estado)}</DatoCredito>
      <DatoCredito titulo={t('Condición')}>{localize(datos.condicion)}</DatoCredito>
      <DatoCredito titulo={t('Capital pendiente')}>{moneda.format(Number(datos.capitalPendiente))}</DatoCredito>
      <DatoCredito titulo={t('Monto original')}>{moneda.format(Number(datos.montoOriginal))}</DatoCredito>
      <DatoCredito titulo={t('Tasa nominal anual')}>{porcentaje.format(Number(datos.tasaNominalAnual))}</DatoCredito>
      <DatoCredito titulo={t('Desembolso')}>{fecha(datos.fechaDesembolso.slice(0, 10))}</DatoCredito>
      <DatoCredito titulo={t('Cuotas sin pagar')}>{sinPagar.length} {t('de')} {datos.cuotas.length}</DatoCredito>
      {primera && <DatoCredito titulo={t('Primer vencimiento sin pagar')}>{fecha(primera.slice(0, 10))}</DatoCredito>}
    </dl>
  </section>
}
