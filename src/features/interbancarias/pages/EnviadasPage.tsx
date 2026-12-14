import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { FilePlus, Layers } from 'lucide-react'

import { Aviso, Button, TablaPaginada, type ColumnaTabla } from '@/shared/ui'
import type { OrdenResumen } from '@/features/interbancarias/api/interbancarias.contract'
import { hayMas, useAgenciaOperativa, useCursor, useInstituciones, useOrdenes } from '@/features/interbancarias/hooks/useInterbancarias'
import { useAccesoInterbancario } from '@/features/interbancarias/lib/acceso'
import { formatearFechaUtc, formatearMonto } from '@/features/interbancarias/lib/presentacion'
import { BotonActualizar, Encabezado, Estado, TARJETA } from '@/features/interbancarias/components/Comunes'
import { NuevaOrdenDialog } from '@/features/interbancarias/components/NuevaOrdenDialog'
import { GenerarLoteDialog } from '@/features/interbancarias/components/Lotes'

/** E7-14 · Órdenes interbancarias enviadas de la agencia operativa */
export function EnviadasPage() {
  const acceso = useAccesoInterbancario()
  const { agencia, cargando } = useAgenciaOperativa()
  const cursor = useCursor(agencia ?? '')
  const [nueva, setNueva] = useState(false)
  const [lote, setLote] = useState(false)
  const ordenes = useOrdenes(agencia, cursor.desdeId)
  const instituciones = useInstituciones(agencia)
  const nombres = useMemo(() => new Map((instituciones.data ?? []).map((i) => [i.idInstitucion, `${i.codigo} · ${i.nombre}`])), [instituciones.data])

  const filas = ordenes.data ?? []
  const mas = hayMas(ordenes.data)

  const columnas: ColumnaTabla<OrdenResumen>[] = [
    {
      id: 'idOrden',
      titulo: 'Orden',
      celda: (o) => (
        <Link to={`/interbancarias/enviadas/${o.idOrden}`} className="font-medium text-primary underline-offset-4 hover:underline">
          #{o.idOrden}
        </Link>
      ),
      csv: (o) => o.idOrden,
    },
    { id: 'fecha', titulo: 'Fecha', celda: (o) => formatearFechaUtc(o.fechaUtc), csv: (o) => o.fechaUtc },
    { id: 'institucion', titulo: 'Institución', celda: (o) => nombres.get(o.idInstitucion) ?? `ID ${o.idInstitucion}`, csv: (o) => o.idInstitucion },
    { id: 'principal', titulo: 'Monto', derecha: true, celda: (o) => <span className="tabular-nums">{formatearMonto(o.principal)}</span>, csv: (o) => o.principal },
    { id: 'estado', titulo: 'Estado', celda: (o) => <Estado valor={o.estado} />, csv: (o) => o.estado },
  ]

  if (!cargando && !agencia) {
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
        <Encabezado titulo="Interbancarias enviadas" agencia={null} />
        <Aviso tono="error">Selecciona una agencia asignada para consultar las transferencias interbancarias.</Aviso>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <Encabezado titulo="Interbancarias enviadas" agencia={agencia}>
        {acceso.crearOrden && agencia && (
          <Button onClick={() => setNueva(true)}>
            <FilePlus aria-hidden />
            Nueva orden
          </Button>
        )}
        {acceso.operarLote && agencia && (
          <Button variant="outline" onClick={() => setLote(true)}>
            <Layers aria-hidden />
            Generar lote
          </Button>
        )}
      </Encabezado>

      <section aria-label="Órdenes enviadas" className={TARJETA}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-heading">Órdenes</h2>
          <BotonActualizar onClick={() => void ordenes.refetch()} ocupado={ordenes.isFetching} />
        </div>
        <TablaPaginada
          etiqueta="Órdenes interbancarias enviadas"
          columnas={columnas}
          filas={filas}
          claveFila={(o) => o.idOrden}
          paginacion={{
            resumen: filas.length ? `Página ${cursor.pagina} · ${filas.length} órdenes` : `Página ${cursor.pagina}`,
            page: cursor.pagina,
            totalPaginas: mas ? cursor.pagina + 1 : cursor.pagina,
            ocupado: ordenes.isFetching,
            onCambiar: (destino) => cursor.cambiar(destino, filas.at(-1)?.idOrden ?? null),
          }}
          exportar={{ nombreArchivo: `interbancarias-enviadas-${agencia ?? ''}` }}
          estado={{
            cargando: cargando || ordenes.isPending,
            error: ordenes.error,
            reintentar: () => void ordenes.refetch(),
            vacio: { titulo: 'No hay órdenes interbancarias', descripcion: acceso.crearOrden ? 'Registra una con «Nueva orden».' : undefined },
          }}
          anchoMinimo="min-w-[720px]"
        />
      </section>

      {agencia && acceso.crearOrden && <NuevaOrdenDialog agencia={agencia} abierto={nueva} onAbiertoChange={setNueva} />}
      {agencia && acceso.operarLote && <GenerarLoteDialog agencia={agencia} abierto={lote} onAbiertoChange={setLote} />}
    </div>
  )
}
