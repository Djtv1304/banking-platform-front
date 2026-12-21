import { useTranslate } from '@/shared/i18n/use-translate'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { useAuthStore } from '@/features/auth'
import type { RedencionPorPagar } from '@/features/caja/api/certificados.contract'
import type { ComprobanteRetiro, DatosRetiro, PrevalidacionRetiro, Retiro } from '@/features/caja/api/retiro.contract'
import { ConsultaCertificados } from '@/features/caja/components/ConsultaCertificados'
import { ConfirmacionRetiro } from '@/features/caja/components/ConfirmacionRetiro'
import { FormularioRetiro } from '@/features/caja/components/FormularioRetiro'
import { BusquedaCuenta, PaginaVentanilla } from '@/features/caja/components/OperacionVentanilla'
import { ConPresentantes } from '@/features/caja/components/PresentantesCuenta'
import { ResultadoRetiro } from '@/features/caja/components/ResultadoRetiro'
import { CAJA_KEY, CERTIFICADOS_KEY, useDotaciones } from '@/features/caja/hooks/useCaja'
import { esDeCertificados } from '@/features/caja/lib/certificados'
import { nuevoRegistroUnico } from '@/features/caja/lib/efectivo'
import type { Cuenta } from '@/features/cuenta'
import { Aviso, Button, Cargando } from '@/shared/ui'

interface Revision {
  cuenta: Cuenta
  retiro: Retiro
  presentante: string
  previsto?: PrevalidacionRetiro
}

interface DatosDelRetiroProps {
  idJornada: number
  cuenta: Cuenta
  redencion?: RedencionPorPagar
  alRevisar: (datos: DatosRetiro, presentante: string, previsto?: PrevalidacionRetiro) => void
}

/** Quién puede retirar sale de los autorizados vigentes; si no se pueden consultar, solo el titular */
function DatosDelRetiro({ idJornada, cuenta, redencion, alRevisar }: DatosDelRetiroProps) {
  const t = useTranslate()
  return (
    <ConPresentantes cuenta={cuenta} sinAutorizados={redencion ? t("No pudimos consultar los autorizados. Por ahora solo puede cobrar el titular.") : t("No pudimos consultar los autorizados de la cuenta. Por ahora solo puede retirar el titular.")}>
      {(presentantes) => (
        <FormularioRetiro
          idJornada={idJornada}
          idCuenta={cuenta.idCuenta}
          presentantes={presentantes}
          redencion={redencion}
          alRevisar={(datos, previsto) => {
            const nombre = presentantes.find(({ idCliente }) => idCliente === datos.idClientePresentante)?.nombre ?? ''
            alRevisar(datos, nombre, previsto)
          }}
        />
      )}
    </ConPresentantes>
  )
}

function DatosDeRedencion({ idJornada, cuenta, alRevisar }: DatosDelRetiroProps) {
  const t = useTranslate()
  const dotaciones = useDotaciones(idJornada)
  if (dotaciones.isPending) return <Cargando texto={t("Verificando la dotación inicial…")} />
  if (dotaciones.isError) return <Aviso tono="error">
    {t("No se pudo verificar la dotación inicial.")}
    <Button variant="outline" onClick={() => void dotaciones.refetch()}>{t("Reintentar")}</Button>
  </Aviso>
  if (!dotaciones.data.some(d => d.tipoDotacion === 'INICIAL' && (d.idJornadaCaja == null || d.idJornadaCaja === idJornada))) {
    return <Aviso>{t("Para pagar la redención necesitas recibir la dotación inicial de la jornada.")}</Aviso>
  }
  return <ConsultaCertificados idCuenta={cuenta.idCuenta} operacion="redencion">
    {({ redencionPorPagar }) => redencionPorPagar
      ? <DatosDelRetiro key={redencionPorPagar.idRedencion} idJornada={idJornada} cuenta={cuenta} redencion={redencionPorPagar} alRevisar={alRevisar} />
      : <Aviso>{t("Esta cuenta no tiene una redención autorizada por pagar.")}</Aviso>}
  </ConsultaCertificados>
}

function impedimentoRetiro(t: ReturnType<typeof useTranslate>, cuenta: Cuenta, agencia: string | null | undefined) {
  if (esDeCertificados(cuenta)) {
    if (cuenta.idAgencia !== agencia) return t('Solo puedes pagar redenciones de certificados de tu agencia.')
    if (cuenta.estado === 'ACTIVA' || cuenta.estado === 'INACTIVA') return null
    return t('El estado de esta cuenta impide pagar la redención.')
  }
  return cuenta.estado === 'ACTIVA' ? null : t('El estado de esta cuenta impide retiros.')
}

function FlujoRetiro({ idJornada }: { idJornada: number }) {
  const t = useTranslate()
  const cache = useQueryClient()
  const agencia = useAuthStore(s => s.user?.idAgencia)
  const [busqueda, setBusqueda] = useState(0)
  const [revision, setRevision] = useState<Revision>()
  const [comprobante, setComprobante] = useState<ComprobanteRetiro>()

  function nuevoRetiro() {
    if (!comprobante && revision?.retiro.idRedencion !== undefined) void cache.invalidateQueries({ queryKey: CERTIFICADOS_KEY })
    setComprobante(undefined)
    setRevision(undefined)
    setBusqueda((actual) => actual + 1)
  }

  function editar() {
    if (revision?.retiro.idRedencion !== undefined) void cache.invalidateQueries({ queryKey: CERTIFICADOS_KEY })
    setRevision(undefined)
  }

  function completar(resultado: ComprobanteRetiro) {
    setComprobante(resultado)
    void cache.invalidateQueries({ queryKey: CAJA_KEY })
    void cache.invalidateQueries({ queryKey: ['cuentas'] })
  }

  return (
    <>
      <div hidden={!!revision}>
        <BusquedaCuenta
          key={busqueda}
          id="retiro"
          titulo={t("Cuenta de origen")}
          avisos={(cuenta) => {
            const impedimento = impedimentoRetiro(t, cuenta, agencia)
            return impedimento && <Aviso tono="error">{impedimento}</Aviso>
          }}
        >
          {(cuenta) => {
            if (impedimentoRetiro(t, cuenta, agencia)) return null
            const Formulario = esDeCertificados(cuenta) ? DatosDeRedencion : DatosDelRetiro
            return (
              <Formulario
                key={cuenta.idCuenta}
                idJornada={idJornada}
                cuenta={cuenta}
                alRevisar={(datos, presentante, previsto) => setRevision({
                  cuenta, presentante, previsto, retiro: { ...datos, registroUnico: nuevoRegistroUnico() },
                })}
              />
            )
          }}
        </BusquedaCuenta>
      </div>
      {revision && !comprobante && (
        <ConfirmacionRetiro
          idJornada={idJornada}
          cuenta={revision.cuenta}
          retiro={revision.retiro}
          presentante={revision.presentante}
          previsto={revision.previsto}
          alEditar={editar}
          alNuevo={nuevoRetiro}
          alCompletar={completar}
        />
      )}
      {revision && comprobante && (
        <ResultadoRetiro comprobante={comprobante} numeroCuenta={revision.cuenta.numeroCuenta} retiro={revision.retiro} alNuevo={nuevoRetiro} />
      )}
    </>
  )
}

export function RetiroPage() {
  const t = useTranslate()
  return (
    <PaginaVentanilla titulo={t("Registrar retiro")} sinJornada={t("Abre una jornada en Mi ventanilla para registrar retiros.")}>
      {(idJornada) => <FlujoRetiro idJornada={idJornada} />}
    </PaginaVentanilla>
  )
}
