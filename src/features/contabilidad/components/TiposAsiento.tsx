import { useState } from 'react'

import { toApiError } from '@/shared/api'
import { DialogoConfirmacion, TablaPaginada, type ColumnaTabla } from '@/shared/ui'
import type { TipoAsiento } from '@/features/contabilidad/api/tipos-conceptos.contract'
import {
  AccionesCatalogo,
  BuscadorCatalogo,
  EstadoCatalogoBadge,
  SeccionCatalogo,
  type AvisoCatalogo,
} from '@/features/contabilidad/components/CatalogoContable'
import { EditarTipoAsientoDialog } from '@/features/contabilidad/components/EditarTipoAsientoDialog'
import { useEditarTipoAsiento, useTiposAsiento } from '@/features/contabilidad/hooks/useTiposConceptos'
import {
  estadoContrario,
  etiquetaModulo,
  filtrarPorTexto,
  mensajeErrorTiposConceptos,
  motivoNoDesactivable,
} from '@/features/contabilidad/lib/tipos-conceptos'

const requiereAprobacion = (tipo: TipoAsiento) => {
  if (!tipo.esManual) return '—'
  return tipo.requiereAprobacion ? 'Sí' : 'No'
}

const COLUMNAS: readonly ColumnaTabla<TipoAsiento>[] = [
  {
    id: 'nombre',
    titulo: 'Tipo de asiento',
    celda: (tipo) => (
      <div className="max-w-md">
        <p className="font-medium">{tipo.nombre}</p>
        <p className="text-muted-foreground">{tipo.descripcion}</p>
        <p className="font-mono text-xs break-all text-muted-foreground">{tipo.codigo}</p>
      </div>
    ),
  },
  { id: 'clase', titulo: 'Clase', celda: (tipo) => (tipo.esManual ? 'Manual' : 'Automático') },
  { id: 'modulo', titulo: 'Módulo', celda: (tipo) => etiquetaModulo(tipo.modulo) },
  { id: 'aprobacion', titulo: 'Requiere aprobación', celda: requiereAprobacion },
  { id: 'estado', titulo: 'Estado', celda: (tipo) => <EstadoCatalogoBadge estado={tipo.estado} /> },
]

/** E2-04 · Los tipos los entrega el software: se renombran y se activan o desactivan, no se crean */
export function TiposAsiento({ puedeEditar }: { puedeEditar: boolean }) {
  const tipos = useTiposAsiento()
  const editar = useEditarTipoAsiento()
  const [busqueda, setBusqueda] = useState('')
  const [enEdicion, setEnEdicion] = useState<TipoAsiento | null>(null)
  const [porDesactivar, setPorDesactivar] = useState<TipoAsiento | null>(null)
  const [aviso, setAviso] = useState<AvisoCatalogo | null>(null)

  const cambiarEstado = (tipo: TipoAsiento) => {
    setAviso(null)
    const estado = estadoContrario(tipo.estado)
    editar.mutate(
      { id: tipo.idTipoAsiento, cambios: { estado } },
      {
        onSuccess: () => setAviso({ texto: `${estado === 'Activo' ? 'Activamos' : 'Desactivamos'} el tipo de asiento ${tipo.nombre}.` }),
        onError: (error) => setAviso({ tono: 'error', texto: mensajeErrorTiposConceptos(toApiError(error)) }),
        onSettled: () => setPorDesactivar(null),
      },
    )
  }

  const acciones: ColumnaTabla<TipoAsiento> = {
    id: 'acciones',
    titulo: 'Acciones',
    derecha: true,
    celda: (tipo) => (
      <AccionesCatalogo
        nombre={tipo.nombre}
        estado={tipo.estado}
        bloqueo={motivoNoDesactivable(tipo)}
        ocupado={editar.isPending}
        onEditar={() => setEnEdicion(tipo)}
        onCambiarEstado={() => (tipo.estado === 'Activo' ? setPorDesactivar(tipo) : cambiarEstado(tipo))}
      />
    ),
  }

  return (
    <SeccionCatalogo titulo="Tipos de asiento" aviso={aviso}>
      <TablaPaginada
        etiqueta="Tipos de asiento"
        columnas={puedeEditar ? [...COLUMNAS, acciones] : COLUMNAS}
        filas={filtrarPorTexto(tipos.data ?? [], busqueda, (t) => [t.nombre, t.descripcion, t.codigo, etiquetaModulo(t.modulo)])}
        claveFila={(tipo) => tipo.idTipoAsiento}
        anchoMinimo="min-w-[960px]"
        filtros={<BuscadorCatalogo etiqueta="Buscar tipo de asiento" valor={busqueda} onCambiar={setBusqueda} />}
        estado={{
          cargando: tipos.isPending,
          error: tipos.error,
          reintentar: () => void tipos.refetch(),
          vacio: { titulo: busqueda ? 'Ningún tipo coincide con la búsqueda' : 'No hay tipos de asiento', descripcion: '' },
        }}
      />

      <EditarTipoAsientoDialog
        tipo={enEdicion}
        onCerrar={() => setEnEdicion(null)}
        onHecho={(texto) => {
          setEnEdicion(null)
          setAviso({ texto })
        }}
      />
      <DialogoConfirmacion
        abierto={porDesactivar !== null}
        onAbiertoChange={(abierto) => !abierto && setPorDesactivar(null)}
        titulo={`Desactivar ${porDesactivar?.nombre ?? ''}`}
        descripcion="El tipo de asiento queda inactivo hasta que se vuelva a activar."
        textoConfirmar="Desactivar"
        procesando={editar.isPending}
        onConfirmar={() => {
          if (porDesactivar) cambiarEstado(porDesactivar)
        }}
      />
    </SeccionCatalogo>
  )
}
