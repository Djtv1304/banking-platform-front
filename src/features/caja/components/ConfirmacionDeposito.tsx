import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useEffect, useRef, useState } from 'react'

import {
  mensajeErrorAporte, mensajeErrorDeposito, mensajeSolicitudFallida, registrarAporte, registrarDeposito, seriesRechazadas,
} from '@/features/caja/api/caja.api'
import type { ComprobanteDeposito, Deposito, PrevalidacionDeposito } from '@/features/caja/api/deposito.contract'
import { SeccionSeries } from '@/features/caja/components/CampoSeriesBilletes'
import { CierreEnvio } from '@/features/caja/components/CierreEnvio'
import { DatoTipoPropio } from '@/features/caja/components/SelectorTipoPropio'
import { useEnvioVentanilla } from '@/features/caja/hooks/useOperacionVentanilla'
import { esDeCertificados, MOTIVOS_APORTE } from '@/features/caja/lib/certificados'
import { revisarSeries } from '@/features/caja/lib/deposito'
import { formatearMonto } from '@/features/caja/lib/formato'
import type { Cuenta } from '@/features/cuenta'
import { Aviso } from '@/shared/ui'

interface Props {
  idJornada: number
  cuenta: Cuenta
  deposito: Deposito
  /** Nombre de quien entrega el efectivo: titular, autorizado o tercero */
  quien: string
  /** Prevalidación del depósito o del aporte (E7-10): comisión, autorización, activación y series */
  previsto: PrevalidacionDeposito
  alEditar: () => void
  alNuevo: () => void
  /** Con lo enviado, series incluidas */
  alCompletar: (comprobante: ComprobanteDeposito, enviado: Deposito) => void
}

export function ConfirmacionDeposito({ idJornada, cuenta, deposito, quien, previsto, alEditar, alNuevo, alCompletar }: Props) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const language = useLanguage()
  const titulo = useRef<HTMLHeadingElement>(null)
  useEffect(() => titulo.current?.focus(), [])
  const aporte = esDeCertificados(cuenta)
  const operacion = aporte ? 'aporte' : 'depósito'
  const registrar = aporte ? registrarAporte : registrarDeposito
  const { activaCuenta } = previsto
  const [textos, setTextos] = useState<Record<number, string>>({})
  const series = revisarSeries(deposito.desglose, previsto.denominacionesConSerie, textos)
  // CAJ-10: las series van en el mismo envío. Cada reintento y la consulta de la aprobación repiten este
  // cuerpo con su registroUnico, así que las series solo se editan antes del primer envío o tras un 400
  // que las rechaza (no queda registrado nada).
  const enviado: Deposito = series.piezas.length > 0 ? { ...deposito, piezas: series.piezas } : deposito
  const envio = useEnvioVentanilla(() => registrar(idJornada, enviado), (comprobante) => alCompletar(comprobante, enviado))
  const mensajeError = (error: unknown, que: string, sinConfirmar: string) =>
    (aporte ? mensajeErrorAporte : mensajeErrorDeposito)(error, que, sinConfirmar, enviado.piezas, language)
  const rechazadas = seriesRechazadas(envio.envio.error, enviado.piezas)
  const editable = !envio.solicitud && !envio.envioIncierto && (envio.envio.isIdle || (envio.envio.isError && rechazadas.size > 0))
  const fallida = mensajeSolicitudFallida(envio.solicitud, operacion)
  const { depositante, declaracionOrigenFondos } = deposito

  return (
    <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6" aria-labelledby="deposito-confirmacion">
      <h2 ref={titulo} tabIndex={-1} id="deposito-confirmacion" className="text-xl font-semibold text-heading">
        {envio.solicitud ? (aporte ? t("Solicitud de aporte") : t("Solicitud de depósito")) : (aporte ? t("Confirmar aporte") : t("Confirmar depósito"))}
      </h2>
      <dl className="grid gap-4 sm:grid-cols-2">
        <DatoTipoPropio idCuenta={cuenta.idCuenta} codigo={deposito.codigoTipoPropio} />
        <div>
          <dt className="text-sm text-muted-foreground">{t("Cuenta")}</dt>
          <dd className="font-semibold text-heading">{cuenta.numeroCuenta}</dd>
          {cuenta.nombreTitular && <dd className="text-sm text-muted-foreground">{cuenta.nombreTitular}</dd>}
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{aporte ? t("Quién entrega el efectivo") : t("Depositante")}</dt>
          <dd className="font-semibold text-heading">{quien}</dd>
          <dd className="text-sm text-muted-foreground">
            {traducir(depositante.rol)}
            {depositante.tipoDocumento ? t(" · Documento revisado") : t(" · Sin documento revisado")}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-muted-foreground">{aporte ? t("Monto del aporte") : t("Monto del depósito")}</dt>
          <dd className="font-semibold text-heading tabular-nums">{formatearMonto(previsto.total, language)}</dd>
        </div>
        {deposito.motivo && (
          <div>
            <dt className="text-sm text-muted-foreground">{t("Motivo")}</dt>
            <dd className="font-semibold text-heading">{t(MOTIVOS_APORTE[deposito.motivo])}</dd>
          </div>
        )}
        {(!aporte || previsto.comision > 0) && (
          <div>
            <dt className="text-sm text-muted-foreground">{t("Comisión")}</dt>
            <dd className="font-semibold text-heading tabular-nums">{formatearMonto(previsto.comision, language)}</dd>
          </div>
        )}
        {declaracionOrigenFondos && (
          <div className="sm:col-span-2">
            <dt className="text-sm text-muted-foreground">{t("Declaración de origen de fondos")}</dt>
            <dd className="whitespace-pre-wrap break-words text-heading">{declaracionOrigenFondos}</dd>
          </div>
        )}
      </dl>
      {activaCuenta && !envio.solicitud && <Aviso>{aporte ? t("Este aporte activa la cuenta.") : t("Este depósito activa la cuenta.")}</Aviso>}
      {previsto.requiereAutorizacion && !envio.solicitud && <Aviso>{t('El monto requiere aprobación de un supervisor.')}</Aviso>}
      <SeccionSeries
        id="deposito-series"
        revision={series}
        deshabilitado={!editable}
        marcadas={rechazadas}
        alCambiar={(idDenominacion, texto) => {
          setTextos((actuales) => ({ ...actuales, [idDenominacion]: texto }))
          if (envio.envio.isError) envio.envio.reset()
        }}
      />
      {fallida && <Aviso tono="error">{fallida}</Aviso>}
      <CierreEnvio
        {...envio}
        operacion={operacion}
        mensajeError={mensajeError}
        incompleto={!series.completas || series.repetidas}
        alEditar={alEditar}
        alNuevo={alNuevo}
      />
    </section>
  )
}
