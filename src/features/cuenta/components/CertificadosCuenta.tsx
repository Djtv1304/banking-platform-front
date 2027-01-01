import { formatCurrency } from '@/shared/i18n/formats'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { Aviso, Button, Cargando, ErrorApi, Label } from '@/shared/ui'
import { AporteAutomatico } from '@/features/cuenta/components/AporteAutomatico'
import { LibroCertificados } from '@/features/cuenta/components/LibroCertificados'
import { buscarCuentas } from '@/features/cuenta/api/cuentas.api'
import type { Cuenta } from '@/features/cuenta/api/cuentas.contract'
import {
  CAUSAS_LIQUIDACION, consultarCertificados, pagarRedencionEnAhorro, solicitarLiquidacion,
  type CausaLiquidacion,
} from '@/features/cuenta/api/certificados.api'

const selectClass = 'w-full rounded-md border border-border bg-background p-2'

export function CertificadosCuenta({ cuenta, puedeSolicitar }: {
  cuenta: Cuenta
  puedeSolicitar: boolean
}) {
  const t = useTranslate()
  const language = useLanguage()
  const usd = (importe: string | null) => importe === null ? t("No disponible") : formatCurrency(language, Number(importe), "USD")
  const consulta = useQueryClient()
  const { idCuenta, idCliente, idAgencia } = cuenta
  const clave = ['cuentas', 'certificados', idCuenta]
  const [enviada, setEnviada] = useState<number | null>(null)
  const [destino, setDestino] = useState('')
  const intento = useRef<{ destino: number; clave: string } | null>(null)
  const resumen = useQuery({ queryKey: clave, queryFn: () => consultarCertificados(idCuenta) })
  const liquidacion = resumen.data?.liquidacion
  const puedePagar = Boolean(puedeSolicitar && liquidacion && Number(liquidacion.montoAutorizado) > 0)
  const ahorros = useQuery({
    queryKey: ['cuentas', 'ahorros-redencion', idCliente, idAgencia],
    queryFn: () => buscarCuentas({ idCliente: String(idCliente), idAgencia, estado: 'ACTIVA', page: '1', pageSize: '100' }),
    enabled: puedePagar,
    select: ({ items }) => items.filter(item => item.tipoCuenta === 'Ahorro'),
  })
  const solicitar = useMutation({
    mutationFn: (causa: CausaLiquidacion) => solicitarLiquidacion(idCuenta, causa),
    onSuccess: ({ idSolicitud }) => setEnviada(idSolicitud),
  })
  const pagar = useMutation({
    mutationFn: (datos: { destino: number; clave: string }) =>
      pagarRedencionEnAhorro(idCuenta, datos.destino, datos.clave),
    onSuccess: async () => {
      intento.current = null
      await consulta.invalidateQueries({ queryKey: ['cuentas'] })
    },
  })

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const valor = new FormData(evento.currentTarget).get('causa')
    if (typeof valor === 'string' && Object.hasOwn(CAUSAS_LIQUIDACION, valor)) {
      solicitar.mutate(valor as CausaLiquidacion)
    }
  }

  function abonar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const cuentaDestino = ahorros.data?.length === 1 ? ahorros.data[0].idCuenta : Number(destino)
    if (!ahorros.data?.some(ahorro => ahorro.idCuenta === cuentaDestino)) return
    if (intento.current?.destino !== cuentaDestino) {
      intento.current = { destino: cuentaDestino, clave: crypto.randomUUID() }
    }
    pagar.mutate(intento.current)
  }

  if (resumen.isPending) return <Cargando texto={t("Consultando certificados…")} />
  if (resumen.isError) return <ErrorApi error={resumen.error} />

  const datos = resumen.data
  const solicitarDisponible = puedeSolicitar && !liquidacion && !enviada && Number(datos.saldoAportes) > 0
  return (
    <section className="space-y-5 rounded-xl border border-border bg-card p-5">
      <dl className="grid gap-4 sm:grid-cols-2">
        <Dato nombre={t("Saldo del certificado")} valor={usd(datos.saldoAportes)} />
        <Dato nombre={t("Mínimo del primer aporte")} valor={usd(datos.minimoPrimerAporte)} />
        <Dato nombre={t("Tope individual")} valor={usd(datos.topeIndividual)} />
        <Dato nombre={t("Aporte adicional permitido")} valor={usd(datos.montoAdicionalPermitido)} />
        <Dato nombre={t("Tope anual consumido")} valor={usd(datos.topeAnualConsumido)} />
      </dl>
      {datos.bloqueosRedencion.length > 0 && <Aviso><ul className="list-disc pl-5">
        {datos.bloqueosRedencion.map(b => <li key={b.codigo}>{b.detalle}</li>)}
      </ul></Aviso>}
      <LibroCertificados idCuenta={idCuenta} />
      <AporteAutomatico idCuenta={idCuenta} idCliente={idCliente} />
      {enviada && !liquidacion && <p role="status">{t("Solicitud #")}{enviada} {t("enviada a aprobación.")}</p>}
      {solicitarDisponible && (
        <form className="space-y-3" onSubmit={enviar}>
          <Label htmlFor="causa-liquidacion">{t("Causa de liquidación")}</Label>
          <select id="causa-liquidacion" name="causa" defaultValue="" required className={selectClass}>
            <option value="" disabled>{t("Selecciona una causa")}</option>
            {Object.entries(CAUSAS_LIQUIDACION).map(([codigo, nombre]) => (
              <option key={codigo} value={codigo}>{t(nombre)}</option>
            ))}
          </select>
          {solicitar.isError && <ErrorApi error={solicitar.error} />}
          <Button type="submit" disabled={solicitar.isPending}>{t("Solicitar liquidación")}</Button>
        </form>
      )}
      {liquidacion && (
        <section className="space-y-4" aria-label={t("Liquidación aprobada")}>
          <h2 className="font-semibold text-heading">{t("Liquidación aprobada")}</h2>
          <dl className="grid gap-4 sm:grid-cols-2">
            <Dato nombre={t("Causa")} valor={t(CAUSAS_LIQUIDACION[liquidacion.causa])} />
            <Dato nombre={t("Importe de deudas")} valor={usd(liquidacion.montoDeudas)} />
            <Dato nombre={t("Importe neto")} valor={usd(liquidacion.montoNeto)} />
            <Dato nombre={t("Pagado")} valor={usd(liquidacion.montoPagado)} />
            <Dato nombre={t("Autorizado para pagar")} valor={usd(liquidacion.montoAutorizado)} />
            <Dato nombre={t("Pendiente")} valor={usd(liquidacion.montoEnCola)} />
          </dl>
          {liquidacion.requiereCompensacion && <Aviso>{t("El pago requiere compensar las deudas de la liquidación.")}</Aviso>}
        </section>
      )}
      {pagar.data && <p role="status">{t("Abono realizado. Comprobante")} {pagar.data.numeroComprobante}.</p>}
      {puedePagar && (
        <form className="space-y-3" onSubmit={abonar}>
          {ahorros.data?.length !== 1 && <Label htmlFor="ahorro-redencion">{t("Cuenta de ahorro para el abono")}</Label>}
          {ahorros.isError && <ErrorApi error={ahorros.error} />}
          {ahorros.data?.length === 1 ? <p>{t("Cuenta de destino")} {ahorros.data[0].numeroCuenta}</p> : <select id="ahorro-redencion" value={destino} required className={selectClass}
            disabled={ahorros.isPending || pagar.isPending} onChange={evento => setDestino(evento.target.value)}>
            <option value="" disabled>{t("Selecciona una cuenta")}</option>
            {ahorros.data?.map(ahorro => <option key={ahorro.idCuenta} value={ahorro.idCuenta}>{ahorro.numeroCuenta}</option>)}
          </select>}
          {ahorros.data?.length === 0 && <Aviso>{t("El cliente no tiene ahorros activos en esta agencia.")}</Aviso>}
          {pagar.isError && <ErrorApi error={pagar.error} />}
          <Button type="submit" disabled={(ahorros.data?.length !== 1 && !destino) || pagar.isPending}>{t("Abonar a ahorro")}</Button>
        </form>
      )}
    </section>
  )
}

function Dato({ nombre, valor }: { nombre: string; valor: string }) {
  return <div><dt className="text-sm text-muted-foreground">{nombre}</dt><dd>{valor}</dd></div>
}
