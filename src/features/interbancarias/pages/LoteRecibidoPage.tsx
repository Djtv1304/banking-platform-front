import { Link, useParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'

import { Aviso, Button, Cargando, ErrorApi } from '@/shared/ui'
import { useAgenciaOperativa, useLoteRecibido } from '@/features/interbancarias/hooks/useInterbancarias'
import { useAccesoInterbancario } from '@/features/interbancarias/lib/acceso'
import { Estado, TARJETA } from '@/features/interbancarias/components/Comunes'
import { PartidasRecibidas } from '@/features/interbancarias/components/PartidasRecibidas'
import { ResumenLoteRecibido } from '@/features/interbancarias/components/Recepcion'

/** E7-15 · Lote recibido: totales, validación, aprobación TIB-LOTE y partidas con su resultado */
export function LoteRecibidoPage() {
  const { idLote: parametro } = useParams()
  const idLote = /^\d{1,18}$/.test(parametro ?? '') && Number(parametro) > 0 ? Number(parametro) : null
  const { agencia, cargando } = useAgenciaOperativa()
  const acceso = useAccesoInterbancario()
  const consulta = useLoteRecibido(agencia, idLote)

  const volver = (
    <Button asChild variant="ghost" className="w-fit">
      <Link to="/interbancarias/recibidas"><ArrowLeft aria-hidden />Volver a recibidas</Link>
    </Button>
  )

  if (idLote === null) return <div className="mx-auto grid max-w-7xl gap-4">{volver}<Aviso tono="error">El número de lote no es válido.</Aviso></div>
  if (!cargando && !agencia) return <div className="mx-auto grid max-w-7xl gap-4">{volver}<Aviso tono="error">Selecciona una agencia asignada para consultar las transferencias interbancarias.</Aviso></div>
  if (!agencia || consulta.isPending) return <div className="mx-auto grid max-w-7xl gap-4">{volver}<Cargando texto="Consultando el lote…" /></div>
  if (consulta.isError) return <div className="mx-auto grid max-w-7xl gap-4">{volver}<ErrorApi error={consulta.error} reintentar={() => void consulta.refetch()} /></div>

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      {volver}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">Lote recibido #{idLote}</h1>
          <p className="mt-2 text-base text-muted-foreground">Agencia {agencia}</p>
        </div>
        <Estado valor={consulta.data.estado} />
      </header>
      <section aria-label="Resumen del lote" className={TARJETA}>
        <ResumenLoteRecibido agencia={agencia} inicial={consulta.data} />
        <p className="text-xs break-all text-muted-foreground">SHA-256 {consulta.data.sha256}</p>
      </section>
      <section aria-label="Partidas del lote" className={TARJETA}>
        <h2 className="text-lg font-semibold text-heading">Partidas</h2>
        <PartidasRecibidas agencia={agencia} idLote={idLote} puedeResolver={acceso.prepararRecibidas} />
      </section>
    </div>
  )
}
