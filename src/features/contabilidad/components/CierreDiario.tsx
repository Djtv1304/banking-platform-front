import { useState } from 'react'
import { Lock } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, DialogoConfirmacion, InsigniaEstado } from '@/shared/ui'
import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import type { CierreDiario as ResultadoCierre } from '@/features/contabilidad/api/cierre-diario.contract'
import { useCerrarDia, useCierrePendiente } from '@/features/contabilidad/hooks/useCierreDiario'
import {
  ESTADO_PASO,
  FUNCION_CERRAR_DIA,
  FUNCION_CONSULTAR_CIERRE,
  mensajeErrorCierre,
  tieneRolCierre,
} from '@/features/contabilidad/lib/cierre-diario'
import { formatearSaldo } from '@/features/contabilidad/lib/cuenta-contable'
import { formatearFechaLarga } from '@/features/contabilidad/lib/fecha-contable'

/** E4-06 · Cierre diario: lo consultan y lo ejecutan CONTADOR, ADMIN y SUPERVISOR (desde la Matriz) */
export function CierreDiario() {
  const rolPermitido = tieneRolCierre(useAuthStore((state) => state.user?.roles))
  const puedeConsultar = usePuedeFuncion(FUNCION_CONSULTAR_CIERRE, rolPermitido)
  const puedeCerrar = usePuedeFuncion(FUNCION_CERRAR_DIA, rolPermitido)
  if (!puedeConsultar) return null
  return <Cierre puedeCerrar={puedeCerrar} />
}

const textoResultado = (cierre: ResultadoCierre) =>
  `Cerramos el ${formatearFechaLarga(cierre.fecha)}: ${cierre.numeroAsientos} ${cierre.numeroAsientos === 1 ? 'asiento' : 'asientos'}, ` +
  `débitos ${formatearSaldo(cierre.totalDebitos)} y créditos ${formatearSaldo(cierre.totalCreditos)}.`

function Cierre({ puedeCerrar }: { puedeCerrar: boolean }) {
  const pendiente = useCierrePendiente(true)
  const cerrar = useCerrarDia()
  const [confirmando, setConfirmando] = useState(false)
  const [resultado, setResultado] = useState<string | null>(null)
  const [error, setError] = useState<{ mensaje: string; bloqueos: readonly string[] } | null>(null)

  const confirmar = (fecha: string) => {
    setError(null)
    setResultado(null)
    cerrar.mutate(fecha, {
      onSuccess: (cierre) => {
        setConfirmando(false)
        setResultado(textoResultado(cierre))
      },
      onError: (falla) => {
        setConfirmando(false)
        const apiError = toApiError(falla)
        setError({ mensaje: mensajeErrorCierre(apiError, 'cierre'), bloqueos: apiError.bloqueos })
      },
    })
  }

  const contenido = (() => {
    if (pendiente.isError) {
      return (
        <Aviso tono="error">
          {mensajeErrorCierre(toApiError(pendiente.error), 'consulta')}
          <Button variant="outline" size="sm" onClick={() => pendiente.refetch()} className="w-fit">
            Reintentar
          </Button>
        </Aviso>
      )
    }
    if (pendiente.isPending) return <Cargando texto="Revisando el día por cerrar…" />
    const { fecha, primerCierre, ultimoCerrado, pasos } = pendiente.data
    const ultimo = ultimoCerrado && <p className="text-sm text-muted-foreground">Último día cerrado: {formatearFechaLarga(ultimoCerrado)}.</p>
    if (!fecha) {
      return (
        <div className="flex flex-col gap-1">
          <p className="font-medium text-heading">No hay días por cerrar.</p>
          {ultimo}
        </div>
      )
    }
    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">Día por cerrar</p>
          <p className="text-xl font-semibold text-heading first-letter:uppercase">{formatearFechaLarga(fecha)}</p>
          {primerCierre && <p className="text-sm text-muted-foreground">Es el primer cierre: se propone el último día contable antes del vigente.</p>}
          {ultimo}
        </div>

        <ul aria-label="Verificaciones del cierre" className="divide-y divide-border rounded-xl border border-border">
          {pasos.map((paso) => (
            <li key={paso.codigo} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-48 flex-1">
                <p className="font-medium text-heading">{paso.nombre}</p>
                <p className="text-sm text-muted-foreground">{paso.detalle}</p>
              </div>
              <InsigniaEstado tono={ESTADO_PASO[paso.estado].tono}>{ESTADO_PASO[paso.estado].texto}</InsigniaEstado>
            </li>
          ))}
        </ul>

        {!pendiente.data.puedeCerrar && <Aviso tono="error">Resuelve las verificaciones que bloquean antes de cerrar el día.</Aviso>}

        {puedeCerrar && (
          <Button onClick={() => setConfirmando(true)} disabled={!pendiente.data.puedeCerrar} className="w-fit font-semibold">
            <Lock /> Cerrar día
          </Button>
        )}

        <DialogoConfirmacion
          abierto={confirmando}
          onAbiertoChange={setConfirmando}
          titulo={`Cerrar el ${formatearFechaLarga(fecha)}`}
          descripcion="Desde ese momento no se podrán registrar, cambiar ni anular asientos con esa fecha. El cierre no se deshace desde aquí."
          textoConfirmar="Cerrar día"
          destructiva
          procesando={cerrar.isPending}
          onConfirmar={() => confirmar(fecha)}
        />
      </div>
    )
  })()

  return (
    <section aria-labelledby="cierre-diario-titulo" className="rounded-3xl border border-border bg-card p-6 sm:p-8">
      <div className="mb-4">
        <h2 id="cierre-diario-titulo" className="text-lg font-semibold text-heading">Cierre diario</h2>
        <p className="mt-1 text-sm text-muted-foreground">Un día cerrado ya no admite asientos con su fecha.</p>
      </div>
      <div className="flex flex-col gap-3">
        {resultado && <Aviso>{resultado}</Aviso>}
        {error && (
          <Aviso tono="error">
            {error.mensaje}
            {error.bloqueos.length > 0 && (
              <ul className="list-disc pl-5">
                {error.bloqueos.map((bloqueo) => (
                  <li key={bloqueo}>{bloqueo}</li>
                ))}
              </ul>
            )}
          </Aviso>
        )}
        {contenido}
      </div>
    </section>
  )
}
