import { useState } from 'react'
import { Link } from 'react-router'

import { Button, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, TablaPaginada, type ColumnaTabla } from '@/shared/ui'
import { ESTADOS_RECIBIDA, type EstadoRecibida, type RecibidaResumen } from '@/features/interbancarias/api/interbancarias.contract'
import { hayMas, useCursor, useRecibidas } from '@/features/interbancarias/hooks/useInterbancarias'
import { etiquetaEstado, formatearMonto } from '@/features/interbancarias/lib/presentacion'
import { BotonActualizar, Estado } from '@/features/interbancarias/components/Comunes'
import { TransitoDialog, type AccionTransito } from '@/features/interbancarias/components/Transito'

const TODOS = 'todos'

/** Partidas recibidas con filtros del servidor (lote y estado), cursor por ID y acciones para las que están en tránsito */
export function PartidasRecibidas({ agencia, idLote, puedeResolver }: { agencia: string; idLote?: number; puedeResolver: boolean }) {
  const [estado, setEstado] = useState<EstadoRecibida | undefined>()
  const [accion, setAccion] = useState<{ partida: RecibidaResumen; tipo: AccionTransito } | null>(null)
  const cursor = useCursor(`${agencia}|${idLote ?? ''}|${estado ?? ''}`)
  const consulta = useRecibidas(agencia, cursor.desdeId, { idLote, estado })
  const filas = consulta.data ?? []
  const mas = hayMas(consulta.data)

  const columnas: ColumnaTabla<RecibidaResumen>[] = [
    ...(idLote
      ? []
      : [{
          id: 'lote',
          titulo: 'Lote',
          celda: (p: RecibidaResumen) => (
            <Link to={`/interbancarias/recibidas/lotes/${p.idLote}`} className="font-medium text-primary underline-offset-4 hover:underline">#{p.idLote}</Link>
          ),
          csv: (p: RecibidaResumen) => p.idLote,
        }]),
    { id: 'linea', titulo: 'Línea', celda: (p) => p.numeroLinea, csv: (p) => p.numeroLinea },
    { id: 'monto', titulo: 'Monto', derecha: true, celda: (p) => <span className="tabular-nums">{formatearMonto(p.monto)}</span>, csv: (p) => p.monto },
    { id: 'estado', titulo: 'Estado', celda: (p) => <Estado valor={p.estado} />, csv: (p) => p.estado },
    { id: 'validacion', titulo: 'Validación', celda: (p) => p.validacion, csv: (p) => p.validacion },
    { id: 'motivo', titulo: 'Motivo', celda: (p) => p.motivo ?? '—', csv: (p) => p.motivo },
    ...(puedeResolver
      ? [{
          id: 'acciones',
          titulo: 'Acciones',
          celda: (p: RecibidaResumen) =>
            p.estado === 'EnTransito' ? (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setAccion({ partida: p, tipo: 'asignar' })}>Asignar</Button>
                <Button size="sm" variant="outline" onClick={() => setAccion({ partida: p, tipo: 'devolver' })}>Devolver</Button>
              </div>
            ) : null,
        }]
      : []),
  ]

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid w-full gap-1.5 sm:w-60">
          <Label htmlFor="tib-filtro-estado">Estado</Label>
          <Select value={estado ?? TODOS} onValueChange={(v) => setEstado(v === TODOS ? undefined : (v as EstadoRecibida))}>
            <SelectTrigger id="tib-filtro-estado" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todos</SelectItem>
              {ESTADOS_RECIBIDA.map((e) => <SelectItem key={e} value={e}>{etiquetaEstado(e)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <BotonActualizar onClick={() => void consulta.refetch()} ocupado={consulta.isFetching} />
      </div>
      <TablaPaginada
        etiqueta={idLote ? `Partidas del lote ${idLote}` : 'Partidas recibidas'}
        columnas={columnas}
        filas={filas}
        claveFila={(p) => p.idRecibida}
        paginacion={{
          resumen: filas.length ? `Página ${cursor.pagina} · ${filas.length} partidas` : `Página ${cursor.pagina}`,
          page: cursor.pagina,
          totalPaginas: mas ? cursor.pagina + 1 : cursor.pagina,
          ocupado: consulta.isFetching,
          onCambiar: (destino) => cursor.cambiar(destino, filas.at(-1)?.idRecibida ?? null),
        }}
        exportar={{ nombreArchivo: idLote ? `interbancarias-lote-${idLote}` : `interbancarias-recibidas-${agencia}` }}
        estado={{
          cargando: consulta.isPending,
          error: consulta.error,
          reintentar: () => void consulta.refetch(),
          vacio: { titulo: 'No hay partidas con esos filtros' },
        }}
        anchoMinimo="min-w-[760px]"
      />
      {accion && <TransitoDialog agencia={agencia} partida={accion.partida} accion={accion.tipo} onCerrar={() => setAccion(null)} />}
    </div>
  )
}
