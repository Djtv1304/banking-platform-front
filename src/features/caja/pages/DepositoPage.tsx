import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { useAuthStore } from '@/features/auth'

import type { MotivoAporte } from '@/features/caja/api/certificados.contract'
import type { ComprobanteDeposito, DatosDeposito, Deposito, PrevalidacionDeposito } from '@/features/caja/api/deposito.contract'
import { ConfirmacionDeposito } from '@/features/caja/components/ConfirmacionDeposito'
import { ConsultaCertificados } from '@/features/caja/components/ConsultaCertificados'
import { FormularioDeposito } from '@/features/caja/components/FormularioDeposito'
import { BusquedaCuenta, PaginaVentanilla } from '@/features/caja/components/OperacionVentanilla'
import { ResultadoDeposito } from '@/features/caja/components/ResultadoDeposito'
import { CAJA_KEY, CERTIFICADOS_KEY, useDotaciones } from '@/features/caja/hooks/useCaja'
import { esDeCertificados, impedimentoAporte, limitesAporte, MOTIVOS_APORTE } from '@/features/caja/lib/certificados'
import { nuevoRegistroUnico } from '@/features/caja/lib/efectivo'
import type { Cuenta } from '@/features/cuenta'
import { formatearMonto } from '@/features/caja/lib/formato'
import { Aviso, Cargando } from '@/shared/ui'

interface Revision {
  cuenta: Cuenta
  deposito: Deposito
  quien: string
  previsto: PrevalidacionDeposito
}

function impedimentoCuenta(t: ReturnType<typeof useTranslate>, cuenta: Cuenta, aporte: boolean, agencia?: string | null) {
  if (aporte) {
    if (!esDeCertificados(cuenta)) return t('Elige una cuenta de certificados de aportación.')
    if (cuenta.idAgencia !== agencia) return t('Solo puedes registrar aportes en cuentas de tu agencia.')
    if (cuenta.estado !== 'ACTIVA' && cuenta.estado !== 'PendienteDeposito') return t('El estado de esta cuenta impide recibir aportes.')
  } else {
    if (esDeCertificados(cuenta)) return <>{t('Para esta cuenta usa')} <Link className="underline" to="/caja/aportes">{t('Registrar aporte')}</Link>.</>
    if (cuenta.estado === 'CERRADA' || cuenta.estado === 'Anulada') return t('El estado de esta cuenta impide recibir depósitos.')
  }
  return null
}

/** E7-10 · El aporte no pasa del tope individual y el primero cubre el mínimo */
function DatosDelAporte({ idJornada, cuenta, alRevisar }: {
  idJornada: number
  cuenta: Cuenta
  alRevisar: (datos: DatosDeposito, previsto: PrevalidacionDeposito, quien: string, motivo?: MotivoAporte) => void
}) {
  const language = useLanguage()
  const t = useTranslate()
  return (
    <ConsultaCertificados idCuenta={cuenta.idCuenta}>
      {(certificados) => {
        const impedimento = impedimentoAporte(certificados, language)
        if (impedimento) return <Aviso tono="error">{impedimento}</Aviso>
        const limites = limitesAporte(certificados)
        const motivo = certificados.motivo?.codigo
        return (
          <>
            <dl className="grid gap-4 rounded-2xl border border-border bg-card p-5 sm:grid-cols-2 sm:p-6">
              <div>
                <dt className="text-sm text-muted-foreground">{t("Puede aportar hasta")}</dt>
                <dd className="text-lg font-semibold text-heading tabular-nums">{formatearMonto(limites.maximo, language)}</dd>
              </div>
              {limites.minimo !== null && (
                <div>
                  <dt className="text-sm text-muted-foreground">{t("Mínimo del primer aporte")}</dt>
                  <dd className="text-lg font-semibold text-heading tabular-nums">{formatearMonto(limites.minimo, language)}</dd>
                </div>
              )}
              {motivo && (
                <div>
                  <dt className="text-sm text-muted-foreground">{t("Motivo")}</dt>
                  <dd className="text-lg font-semibold text-heading">{t(MOTIVOS_APORTE[motivo])}</dd>
                </div>
              )}
            </dl>
            <FormularioDeposito idJornada={idJornada} cuenta={cuenta} aporte={limites} alRevisar={(datos, previsto, quien) => alRevisar(datos, previsto, quien, motivo)} />
          </>
        )
      }}
    </ConsultaCertificados>
  )
}

function FlujoDeposito({ idJornada, aporte }: { idJornada: number; aporte: boolean }) {
  const t = useTranslate()
  const agencia = useAuthStore(s => s.user?.idAgencia)
  const dotaciones = useDotaciones(aporte ? idJornada : null)
  const cache = useQueryClient()
  const [busqueda, setBusqueda] = useState(0)
  const [revision, setRevision] = useState<Revision>()
  const [comprobante, setComprobante] = useState<ComprobanteDeposito>()

  function nuevoDeposito() {
    setComprobante(undefined)
    setRevision(undefined)
    setBusqueda((actual) => actual + 1)
  }

  function revisar(cuenta: Cuenta, datos: DatosDeposito, previsto: PrevalidacionDeposito, quien: string, motivo?: MotivoAporte) {
    setRevision({ cuenta, deposito: { ...datos, registroUnico: nuevoRegistroUnico(), ...(motivo && { motivo }) }, quien, previsto })
  }

  function editar() {
    setRevision(undefined)
    void cache.invalidateQueries({ queryKey: CERTIFICADOS_KEY })
  }

  function completar(resultado: ComprobanteDeposito, enviado: Deposito) {
    setRevision((actual) => actual && { ...actual, deposito: enviado })
    setComprobante(resultado)
    void cache.invalidateQueries({ queryKey: CAJA_KEY })
    void cache.invalidateQueries({ queryKey: ['cuentas'] })
  }

  if (aporte && !revision) {
    if (dotaciones.isPending) return <Cargando texto={t("Verificando la dotación inicial…")} />
    if (dotaciones.isError) return <Aviso tono="error">{t("No se pudo verificar la dotación inicial.")} <button className="underline" onClick={() => void dotaciones.refetch()}>{t("Reintentar")}</button></Aviso>
    if (!dotaciones.data.some(d => d.tipoDotacion === 'INICIAL' && (d.idJornadaCaja == null || d.idJornadaCaja === idJornada))) return <Aviso>{t("Para registrar aportes necesitas recibir la dotación inicial de la jornada.")}</Aviso>
  }

  return (
    <>
      <div hidden={!!revision}>
        <BusquedaCuenta
          key={busqueda}
          id="deposito"
          titulo={aporte ? t("Cuenta de certificados de aportación") : t("Cuenta de destino")}
          avisos={(cuenta) => {
            const motivo = impedimentoCuenta(t, cuenta, aporte, agencia)
            if (motivo) return <Aviso tono="error">{motivo}</Aviso>
            return !aporte && cuenta.estado === 'PendienteDeposito' && <Aviso>{t("El depósito activará la cuenta si alcanza el mínimo de apertura.")}</Aviso>
          }}
        >
          {(cuenta) => !impedimentoCuenta(t, cuenta, aporte, agencia) && (aporte ? (
            <DatosDelAporte key={cuenta.idCuenta} idJornada={idJornada} cuenta={cuenta} alRevisar={(datos, previsto, quien, motivo) => revisar(cuenta, datos, previsto, quien, motivo)} />
          ) : (
            <FormularioDeposito
              key={cuenta.idCuenta}
              idJornada={idJornada}
              cuenta={cuenta}
              conTipoPropio
              alRevisar={(datos, previsto, quien) => revisar(cuenta, datos, previsto, quien)}
            />
          ))}
        </BusquedaCuenta>
      </div>
      {revision && !comprobante && (
        <ConfirmacionDeposito
          idJornada={idJornada}
          cuenta={revision.cuenta}
          deposito={revision.deposito}
          quien={revision.quien}
          previsto={revision.previsto}
          alEditar={editar}
          alNuevo={nuevoDeposito}
          alCompletar={completar}
        />
      )}
      {revision && comprobante && (
        <ResultadoDeposito
          comprobante={comprobante}
          numeroCuenta={revision.cuenta.numeroCuenta}
          idCuenta={revision.cuenta.idCuenta}
          datos={revision.deposito}
          aporte={esDeCertificados(revision.cuenta)}
          alNuevo={nuevoDeposito}
        />
      )}
    </>
  )
}

export function DepositoPage({ aporte = false }: { aporte?: boolean }) {
  const t = useTranslate()
  return (
    <PaginaVentanilla titulo={aporte ? t("Registrar aporte") : t("Registrar depósito")} sinJornada={aporte ? t("Abre una jornada en Mi ventanilla para registrar aportes.") : t("Abre una jornada en Mi ventanilla para registrar depósitos.")}>
      {(idJornada) => <FlujoDeposito key={aporte ? 'aporte' : 'deposito'} aporte={aporte} idJornada={idJornada} />}
    </PaginaVentanilla>
  )
}
