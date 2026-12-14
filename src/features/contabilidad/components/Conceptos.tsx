import { useState } from 'react'
import { Plus } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Button, DialogoConfirmacion, TablaPaginada, type ColumnaTabla } from '@/shared/ui'
import type { ConceptoContable } from '@/features/contabilidad/api/tipos-conceptos.contract'
import {
  AccionesCatalogo,
  BuscadorCatalogo,
  EstadoCatalogoBadge,
  SeccionCatalogo,
  type AvisoCatalogo,
} from '@/features/contabilidad/components/CatalogoContable'
import { ConceptoDialog, type ConceptoEnEdicion } from '@/features/contabilidad/components/ConceptoDialog'
import { useConceptos, useEditarConcepto } from '@/features/contabilidad/hooks/useTiposConceptos'
import { estadoContrario, filtrarPorTexto, mensajeErrorTiposConceptos } from '@/features/contabilidad/lib/tipos-conceptos'

const COLUMNAS: readonly ColumnaTabla<ConceptoContable>[] = [
  { id: 'codigo', titulo: 'Código', celda: (concepto) => <span className="font-mono">{concepto.codigo}</span> },
  { id: 'detalle', titulo: 'Detalle', celda: (concepto) => concepto.detalle },
  { id: 'asientos', titulo: 'Con asientos', celda: (concepto) => (concepto.tieneAsientos ? 'Sí' : 'No') },
  { id: 'estado', titulo: 'Estado', celda: (concepto) => <EstadoCatalogoBadge estado={concepto.estado} /> },
]

/** E2-04 · Catálogo libre: se crean, se editan y se desactivan; no se eliminan */
export function Conceptos({ puedeEditar }: { puedeEditar: boolean }) {
  const conceptos = useConceptos()
  const editar = useEditarConcepto()
  const [busqueda, setBusqueda] = useState('')
  const [enEdicion, setEnEdicion] = useState<ConceptoEnEdicion>(undefined)
  const [porDesactivar, setPorDesactivar] = useState<ConceptoContable | null>(null)
  const [aviso, setAviso] = useState<AvisoCatalogo | null>(null)

  const cambiarEstado = (concepto: ConceptoContable) => {
    setAviso(null)
    const estado = estadoContrario(concepto.estado)
    editar.mutate(
      { id: concepto.idConceptoContable, cambios: { estado } },
      {
        onSuccess: () => setAviso({ texto: `${estado === 'Activo' ? 'Activamos' : 'Desactivamos'} el concepto ${concepto.codigo}.` }),
        onError: (error) => setAviso({ tono: 'error', texto: mensajeErrorTiposConceptos(toApiError(error)) }),
        onSettled: () => setPorDesactivar(null),
      },
    )
  }

  const acciones: ColumnaTabla<ConceptoContable> = {
    id: 'acciones',
    titulo: 'Acciones',
    derecha: true,
    celda: (concepto) => (
      <AccionesCatalogo
        nombre={concepto.codigo}
        estado={concepto.estado}
        ocupado={editar.isPending}
        onEditar={() => setEnEdicion(concepto)}
        onCambiarEstado={() => (concepto.estado === 'Activo' ? setPorDesactivar(concepto) : cambiarEstado(concepto))}
      />
    ),
  }

  return (
    <SeccionCatalogo
      titulo="Conceptos contables"
      aviso={aviso}
      accion={
        puedeEditar && (
          <Button onClick={() => setEnEdicion(null)} className="font-semibold">
            <Plus /> Nuevo concepto
          </Button>
        )
      }
    >
      <TablaPaginada
        etiqueta="Conceptos contables"
        columnas={puedeEditar ? [...COLUMNAS, acciones] : COLUMNAS}
        filas={filtrarPorTexto(conceptos.data ?? [], busqueda, (c) => [c.codigo, c.detalle])}
        claveFila={(concepto) => concepto.idConceptoContable}
        filtros={<BuscadorCatalogo etiqueta="Buscar concepto" valor={busqueda} onCambiar={setBusqueda} />}
        estado={{
          cargando: conceptos.isPending,
          error: conceptos.error,
          reintentar: () => void conceptos.refetch(),
          vacio: { titulo: busqueda ? 'Ningún concepto coincide con la búsqueda' : 'No hay conceptos registrados', descripcion: '' },
        }}
      />

      <ConceptoDialog
        concepto={enEdicion}
        onCerrar={() => setEnEdicion(undefined)}
        onHecho={(texto) => {
          setEnEdicion(undefined)
          setAviso({ texto })
        }}
      />
      <DialogoConfirmacion
        abierto={porDesactivar !== null}
        onAbiertoChange={(abierto) => !abierto && setPorDesactivar(null)}
        titulo={`Desactivar ${porDesactivar?.codigo ?? ''}`}
        descripcion="No se podrá usar en plantillas nuevas. Las plantillas que ya lo usan no cambian."
        textoConfirmar="Desactivar"
        procesando={editar.isPending}
        onConfirmar={() => {
          if (porDesactivar) cambiarEstado(porDesactivar)
        }}
      />
    </SeccionCatalogo>
  )
}
