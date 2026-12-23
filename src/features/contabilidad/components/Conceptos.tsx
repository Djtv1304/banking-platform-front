import { useTranslate } from '@/shared/i18n/use-translate'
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
import { estadoContrario, filtrarPorTexto } from '@/features/contabilidad/lib/tipos-conceptos'

function columnas(t: ReturnType<typeof useTranslate>): readonly ColumnaTabla<ConceptoContable>[] {
  return [
  { id: 'codigo', titulo: t('Código'), celda: (concepto) => <span className="font-mono">{concepto.codigo}</span> },
  { id: 'detalle', titulo: t('Detalle'), celda: (concepto) => concepto.detalle },
  { id: 'asientos', titulo: t('Con asientos'), celda: (concepto) => (concepto.tieneAsientos ? t('Sí') : t('No')) },
  { id: 'estado', titulo: t('Estado'), celda: (concepto) => <EstadoCatalogoBadge estado={concepto.estado} /> },
  ]
}

/** E2-04 · Catálogo libre: se crean, se editan y se desactivan; no se eliminan */
export function Conceptos({ puedeEditar }: { puedeEditar: boolean }) {
  const t = useTranslate()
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
        onSuccess: () => setAviso({ mensaje: { clave: estado === 'Activo' ? 'Activamos el concepto {codigo}.' : 'Desactivamos el concepto {codigo}.', valores: { codigo: concepto.codigo } } }),
        onError: (error) => setAviso({ tono: 'error', error: toApiError(error) }),
        onSettled: () => setPorDesactivar(null),
      },
    )
  }

  const acciones: ColumnaTabla<ConceptoContable> = {
    id: 'acciones',
    titulo: t('Acciones'),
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
      titulo={t("Conceptos contables")}
      aviso={aviso}
      accion={
        puedeEditar && (
          <Button onClick={() => setEnEdicion(null)} className="font-semibold">
            <Plus />{t("Nuevo concepto")}
          </Button>
        )
      }
    >
      <TablaPaginada
        etiqueta={t('Conceptos contables')}
        columnas={puedeEditar ? [...columnas(t), acciones] : columnas(t)}
        filas={filtrarPorTexto(conceptos.data ?? [], busqueda, (c) => [c.codigo, c.detalle])}
        claveFila={(concepto) => concepto.idConceptoContable}
        filtros={<BuscadorCatalogo etiqueta={t('Buscar concepto')} valor={busqueda} onCambiar={setBusqueda} />}
        estado={{
          cargando: conceptos.isPending,
          error: conceptos.error,
          reintentar: () => void conceptos.refetch(),
          vacio: { titulo: busqueda ? t('Ningún concepto coincide con la búsqueda') : t('No hay conceptos registrados'), descripcion: '' },
        }}
      />

      <ConceptoDialog
        concepto={enEdicion}
        onCerrar={() => setEnEdicion(undefined)}
        onHecho={(mensaje) => {
          setEnEdicion(undefined)
          setAviso({ mensaje })
        }}
      />
      <DialogoConfirmacion
        abierto={porDesactivar !== null}
        onAbiertoChange={(abierto) => !abierto && setPorDesactivar(null)}
        titulo={t('Desactivar {nombre}', { nombre: porDesactivar?.codigo ?? '' })}
        descripcion={t("No se podrá usar en plantillas nuevas. Las plantillas que ya lo usan no cambian.")}
        textoConfirmar={t('Desactivar')}
        procesando={editar.isPending}
        onConfirmar={() => {
          if (porDesactivar) cambiarEstado(porDesactivar)
        }}
      />
    </SeccionCatalogo>
  )
}
