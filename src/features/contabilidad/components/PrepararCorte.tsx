import { useTranslate } from '@/shared/i18n/use-translate'
import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'

import { consultarContextoCorte, errorCorte } from '@/features/contabilidad/api/corte.api'
import { auxiliares, preparacionCorteSchema, type ContextoCorte, type PreparacionCorte } from '@/features/contabilidad/api/corte.contract'
import { formatearFechaLarga } from '@/features/contabilidad/lib/fecha-contable'
import { centavosDeTexto, dolaresDeCentavos } from '@/shared/lib/monto'
import { Aviso, Button, Cargando, ErrorApi, Input, MontoInput } from '@/shared/ui'

const nombres = {
  '11010505': 'Bóvedas', '11010510': 'Ventanillas', '11010515': 'Cajeros automáticos',
  '21013505': 'Ahorro de personas naturales', '21013510': 'Ahorro de personas jurídicas',
}
const dinero = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
const usd = (valor?: string | number | null) => valor == null ? '—' : dinero.format(Number(valor))
const campo = 'grid min-w-0 gap-1 text-sm font-medium'
const tarjeta = 'grid min-w-0 gap-4 rounded-2xl border border-border bg-card p-5'
const claveCustodio = (c: Pick<ContextoCorte['custodios'][number], 'codigoAuxiliar' | 'idCustodio'>) => JSON.stringify([c.codigoAuxiliar, c.idCustodio])

export function ContextoReclasificacion({ alcance, revisar, visible = true, borrador }: {
  alcance: string
  revisar?: (datos: PreparacionCorte) => void
  visible?: boolean
  borrador?: PreparacionCorte
}) {
  const t = useTranslate()
  const contexto = useQuery({
    queryKey: ['corte-e201', alcance],
    queryFn: ({ signal }) => consultarContextoCorte(signal),
    refetchOnWindowFocus: false,
    retry: false,
  })
  if (contexto.isPending) return <Cargando texto={t("Consultando los saldos del corte…")} />
  if (contexto.isError) return <ErrorApi error={contexto.error} mensaje={errorCorte(contexto.error, false)}
    reintentar={() => void contexto.refetch()} />
  return <Controles contexto={contexto.data} revisar={revisar} visible={visible} borrador={borrador} />
}

function Controles({ contexto, revisar, visible, borrador }: {
  contexto: ContextoCorte
  revisar?: (datos: PreparacionCorte) => void
  visible: boolean
  borrador?: PreparacionCorte
}) {
  const t = useTranslate()
  const [error, setError] = useState('')
  const [montos, setMontos] = useState<Record<string, string>>({})
  const bloqueos = [
    contexto.lineasSinMapeo > 0 && t('Hay líneas de ahorro sin mapeo.'),
    Number(contexto.diferenciaAhorro) !== 0 && t('El saldo operativo de ahorro difiere del mayor.'),
    contexto.auxiliares.some(a => a.codigoAuxiliar.startsWith('21') && a.diferencia != null && Number(a.diferencia) !== 0)
      && t('Hay saldos de ahorro mapeados que difieren del operativo.'),
  ].filter(Boolean)

  function validar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!revisar || bloqueos.length) return
    const datos = new FormData(evento.currentTarget)
    const controlesFisicos = contexto.custodios.map((c, i) => {
      const monto = centavosDeTexto(montos[claveCustodio(c)] ?? '')
      return {
        codigoAuxiliar: c.codigoAuxiliar, idCustodio: c.idCustodio,
        monto: monto === null ? null : dolaresDeCentavos(monto),
        fuente: String(datos.get('fuente-' + i) ?? '').trim(),
        evidencia: String(datos.get('evidencia-' + i) ?? '').trim(),
      }
    })
    const resultado = preparacionCorteSchema.safeParse({
      controlesFisicos, evidenciaConciliacion: String(datos.get('conciliacion') ?? '').trim(),
    })
    if (!resultado.success) {
      setError('validacion')
      return
    }
    setError('')
    revisar(resultado.data)
  }

  return <div hidden={!visible && !borrador} className="grid min-w-0 gap-5">
    {bloqueos.length > 0 && <Aviso tono="error">
      <p className="font-semibold">{t("Bloqueos del corte")}</p>
      <ul className="list-disc pl-5">{bloqueos.map(b => <li key={String(b)}>{b}</li>)}</ul>
    </Aviso>}
    <section aria-labelledby="saldos-corte" className={tarjeta}>
      <div>
        <h2 id="saldos-corte" className="text-lg font-semibold">{t("Saldos del sistema")}</h2>
        <p className="text-sm text-muted-foreground">{t("Matriz ·")} {formatearFechaLarga(contexto.fechaContable)}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <section className="space-y-2 rounded-xl border border-border p-3">
          <h3 className="font-semibold">{t("Efectivo")}</h3>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <ResumenSaldo etiqueta="Mayor de efectivo" valor={usd(contexto.libro110105)} />
            <ResumenSaldo etiqueta="Diferencia de efectivo" valor={usd(contexto.diferenciaEfectivo)}
              diferencia={Number(contexto.diferenciaEfectivo) !== 0} />
          </dl>
        </section>
        <section className="space-y-2 rounded-xl border border-border p-3">
          <h3 className="font-semibold">{t("Ahorro")}</h3>
          <dl className="grid grid-cols-2 gap-3 text-sm lg:grid-cols-3">
            <ResumenSaldo etiqueta="Mayor de ahorro" valor={usd(contexto.libro210135)} />
            <ResumenSaldo etiqueta="Diferencia de ahorro" valor={usd(contexto.diferenciaAhorro)}
              diferencia={Number(contexto.diferenciaAhorro) !== 0} />
            <ResumenSaldo etiqueta="Líneas sin mapeo" valor={contexto.lineasSinMapeo}
              diferencia={contexto.lineasSinMapeo > 0} />
          </dl>
        </section>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t("Saldos y diferencias por auxiliar")}</caption>
          <thead className="bg-muted/50"><tr>{['Auxiliar', 'Saldo contable', 'Saldo operativo', 'Saldo mapeado', 'Diferencia'].map(t =>
            <th key={t} scope="col" className="px-3 py-2.5 text-right first:text-left">{t}</th>)}</tr></thead>
          <tbody>{auxiliares.map(codigo => {
            const saldo = contexto.auxiliares.find(a => a.codigoAuxiliar === codigo)
            return <tr className="border-t border-border" key={codigo}>
              <th scope="row" className="px-3 py-2.5">
                {nombres[codigo]}
                <span className="block font-normal text-muted-foreground">{codigo}</span>
              </th>
              {[saldo?.saldoContable, saldo?.saldoOperativo, saldo?.saldoOrigenMapeado, saldo?.diferencia].map((monto, i) =>
                <td key={i} className={i === 3 && monto != null && Number(monto) !== 0
                  ? 'whitespace-nowrap px-3 py-2.5 text-right font-semibold text-destructive tabular-nums'
                  : 'whitespace-nowrap px-3 py-2.5 text-right tabular-nums'}>{usd(monto)}</td>)}
            </tr>
          })}</tbody>
        </table>
      </div>
    </section>
    {!revisar && <section aria-labelledby="custodios-corte" className={tarjeta}>
      <h2 id="custodios-corte" className="text-lg font-semibold">{t("Custodios")}</h2>
      {contexto.custodios.length === 0 ? <p>{t("El sistema no informó custodios que requieran control físico.")}</p>
        : <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t("Saldos operativos por custodio")}</caption>
            <thead className="bg-muted/50"><tr>{['Custodio', 'Auxiliar', 'Agencia', 'Saldo operativo'].map(t =>
              <th key={t} scope="col" className="px-3 py-2.5 last:text-right">{t}</th>)}</tr></thead>
            <tbody>{contexto.custodios.map(c => <tr key={claveCustodio(c)} className="border-t border-border">
              <th scope="row" className="px-3 py-2.5">{c.nombre}</th>
              <td className="px-3 py-2.5">{nombres[c.codigoAuxiliar]}
                <span className="block text-muted-foreground">{c.codigoAuxiliar}</span>
              </td>
              <td className="px-3 py-2.5">{c.idAgencia ?? '—'}</td>
              <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums">{usd(c.saldoOperativo)}</td>
            </tr>)}</tbody>
          </table>
        </div>}
    </section>}
    {revisar && <form hidden={!visible} onSubmit={validar}>
      <section className={tarjeta}>
        <h2 className="text-lg font-semibold">{t("Controles físicos y evidencias")}</h2>
        {contexto.custodios.length > 1 && <label className={campo}>{t("Ir al control de un custodio")}
          <select className="rounded-md border border-input bg-card p-2" defaultValue=""
            onChange={event => {
              const destino = event.target.form?.elements.namedItem(event.target.value)
              if (destino instanceof HTMLInputElement) destino.focus()
              event.target.value = ''
            }}>
            <option value="">{t("Selecciona un custodio")}</option>
            {contexto.custodios.map((c, i) => <option key={claveCustodio(c)} value={'monto-' + i}>
              {c.nombre} · {nombres[c.codigoAuxiliar]}{c.idAgencia && ' · Agencia ' + c.idAgencia}
            </option>)}
          </select>
        </label>}
        {contexto.custodios.length === 0 && <p>{t("El sistema no informó custodios que requieran control físico.")}</p>}
        {contexto.custodios.map((c, i) => <fieldset key={claveCustodio(c)} className="grid min-w-0 gap-3 border-t border-border pt-3 sm:grid-cols-3">
          <legend className="font-medium">{c.nombre} · {nombres[c.codigoAuxiliar]}{c.idAgencia && ' · Agencia ' + c.idAgencia}</legend>
          <p className="text-sm text-muted-foreground sm:col-span-3">{t("Saldo operativo")} {usd(c.saldoOperativo)}</p>
          <label className={campo}>{t("Monto contado (USD)")}<MontoInput validacionEstricta name={'monto-' + i} required
            value={montos[claveCustodio(c)] ?? ''}
            onChange={valor => setMontos(actual => ({ ...actual, [claveCustodio(c)]: valor }))} /></label>
          <label className={campo}>{t("Fuente")}<Input name={'fuente-' + i} required maxLength={250} /></label>
          <label className={campo}>{t("Evidencia")}<Input name={'evidencia-' + i} required maxLength={500} /></label>
        </fieldset>)}
        <label className={campo}>{t("Evidencia de conciliación")}<Input name="conciliacion" required maxLength={500} /></label>
        {error === 'validacion' && <Aviso tono="error">{t('Completa las fuentes y evidencias e ingresa montos válidos con hasta dos decimales.')}</Aviso>}
        <Button className="justify-self-end" disabled={bloqueos.length > 0}>{t("Revisar controles")}</Button>
      </section>
    </form>}
    {borrador && <section className={tarjeta}>
      <h2 className="text-lg font-semibold">{t("Controles físicos ingresados")}</h2>
      {borrador.controlesFisicos.map((c, i) => <p key={i} className="break-words">
        {contexto.custodios.find(f => claveCustodio(f) === claveCustodio(c))?.nombre} · {usd(c.monto)} · {c.fuente} · {c.evidencia}
      </p>)}
      <p><strong>{t("Evidencia de conciliación")}</strong> {borrador.evidenciaConciliacion}</p>
    </section>}
  </div>
}

function ResumenSaldo({ etiqueta, valor, diferencia = false }: {
  etiqueta: string
  valor: string | number
  diferencia?: boolean
}) {
  return <div>
    <dt className="text-muted-foreground">{etiqueta}</dt>
    <dd className={diferencia ? 'font-semibold text-destructive tabular-nums' : 'font-semibold tabular-nums'}>{valor}</dd>
  </div>
}
