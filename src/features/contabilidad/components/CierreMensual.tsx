import { useState } from 'react'
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Aviso, AvisoRequiereAprobacion, Button, Cargando, DialogoConfirmacion, InsigniaEstado } from '@/shared/ui'
import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import { SeguroDepositos } from '@/features/contabilidad/components/SeguroDepositos'
import { VerificacionesCierre } from '@/features/contabilidad/components/VerificacionesCierre'
import { useCierreMensual, useSolicitarCierreMensual } from '@/features/contabilidad/hooks/useCierreMensual'
import { FUNCION_CONSULTAR_SEGURO } from '@/features/contabilidad/lib/seguro-depositos'
import { tieneRolCierre } from '@/features/contabilidad/lib/cierre-diario'
import {
  FUNCION_CONSULTAR_CIERRE_MENSUAL,
  FUNCION_SOLICITAR_CIERRE_MENSUAL,
  mensajeErrorCierreMensual,
} from '@/features/contabilidad/lib/cierre-mensual'
import { formatearFechaLarga } from '@/features/contabilidad/lib/fecha-contable'
import { esMismoMes, formatearMes, mesDeFecha, sumarMeses, type Mes } from '@/features/contabilidad/lib/mes-contable'

/** E4-07 · Cierre mensual: lo consultan y lo piden CONTADOR, ADMIN y SUPERVISOR (desde la Matriz); lo aprueba otra persona */
export function CierreMensual({ fechaContable, seguro = false }: { fechaContable: string; seguro?: boolean }) {
  const rolPermitido = tieneRolCierre(useAuthStore((state) => state.user?.roles))
  const puedeConsultar = usePuedeFuncion(seguro ? FUNCION_CONSULTAR_SEGURO : FUNCION_CONSULTAR_CIERRE_MENSUAL, rolPermitido)
  const puedeSolicitar = usePuedeFuncion(FUNCION_SOLICITAR_CIERRE_MENSUAL, rolPermitido)
  if (!puedeConsultar) return <Aviso>No tienes permiso para consultar {seguro ? 'el seguro de depósitos' : 'el cierre mensual'}.</Aviso>
  return <Meses fechaContable={fechaContable} puedeSolicitar={puedeSolicitar} seguro={seguro} />
}

/** Empieza en el mes anterior al vigente, que es el que toca cerrar, y llega hasta el vigente */
function Meses({ fechaContable, puedeSolicitar, seguro }: { fechaContable: string; puedeSolicitar: boolean; seguro: boolean }) {
  const vigente = mesDeFecha(fechaContable)
  const [mes, setMes] = useState(() => sumarMeses(vigente, -1))

  return (
    <section aria-labelledby="cierre-mensual-titulo" className="min-w-0 rounded-3xl border border-border bg-card p-4 sm:p-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="cierre-mensual-titulo" className="text-lg font-semibold text-heading">{seguro ? "Período del seguro" : "Cierre mensual"}</h2>
          {!seguro && <p className="mt-1 text-sm text-muted-foreground">Un mes cerrado no se vuelve a abrir.</p>}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => setMes(sumarMeses(mes, -1))} aria-label="Mes anterior">
            <ChevronLeft />
          </Button>
          <span className="sm:min-w-40 text-center font-semibold text-heading first-letter:uppercase" aria-live="polite">{formatearMes(mes)}</span>
          <Button variant="outline" size="icon" onClick={() => setMes(sumarMeses(mes, 1))} disabled={esMismoMes(mes, vigente)} aria-label="Mes siguiente">
            <ChevronRight />
          </Button>
        </div>
      </div>
      {/* Con `key`, el error de un mes no se queda a la vista en otro */}
      {seguro ? <SeguroDepositos mes={mes} /> : <CierreDelMes key={`${mes.anio}-${mes.mes}`} mes={mes} puedeSolicitar={puedeSolicitar} />}
    </section>
  )
}

function CierreDelMes({ mes, puedeSolicitar }: { mes: Mes; puedeSolicitar: boolean }) {
  const cierre = useCierreMensual(mes)
  const solicitar = useSolicitarCierreMensual()
  const [confirmando, setConfirmando] = useState(false)

  if (cierre.isError) {
    const error = toApiError(cierre.error)
    const mensaje = mensajeErrorCierreMensual(error, 'consulta')
    if (error.code === 'PERIODO_NO_ENCONTRADO') return <p className="text-sm text-muted-foreground">{mensaje}</p>
    return (
      <Aviso tono="error">
        {mensaje}
        <Button variant="outline" size="sm" onClick={() => cierre.refetch()} className="w-fit">
          Reintentar
        </Button>
      </Aviso>
    )
  }
  if (cierre.isPending) return <Cargando texto="Revisando el mes…" />

  const { estado, fechaCierre, pasos, solicitud } = cierre.data
  if (estado === 'CERRADO') {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <InsigniaEstado tono="exito">Cerrado</InsigniaEstado>
        {fechaCierre && <p className="text-sm text-muted-foreground">Se cerró el {formatearFechaLarga(fechaCierre.slice(0, 10))}.</p>}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {solicitar.isError && <Aviso tono="error">{mensajeErrorCierreMensual(toApiError(solicitar.error), 'solicitud')}</Aviso>}
      {solicitud && <AvisoRequiereAprobacion idSolicitud={solicitud.idSolicitud} />}

      <VerificacionesCierre pasos={pasos} />

      {!solicitud && !cierre.data.puedeSolicitar && <Aviso tono="error">Resuelve las verificaciones que bloquean antes de pedir el cierre.</Aviso>}

      {puedeSolicitar && !solicitud && (
        <Button onClick={() => setConfirmando(true)} disabled={!cierre.data.puedeSolicitar} className="w-fit font-semibold">
          <Lock /> Solicitar cierre
        </Button>
      )}

      <DialogoConfirmacion
        abierto={confirmando}
        onAbiertoChange={setConfirmando}
        titulo={`Solicitar el cierre de ${formatearMes(mes)}`}
        descripcion="Cuando otra persona lo apruebe, el mes quedará cerrado y no se podrá volver a abrir."
        textoConfirmar="Solicitar cierre"
        procesando={solicitar.isPending}
        onConfirmar={() => solicitar.mutate(mes, { onSettled: () => setConfirmando(false) })}
      />
    </div>
  )
}
