import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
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
  motivoNoDesactivable,
} from '@/features/contabilidad/lib/tipos-conceptos'

const requiereAprobacion = (tipo: TipoAsiento, t: ReturnType<typeof useTranslate>) => {
  if (!tipo.esManual) return '—'
  return tipo.requiereAprobacion ? t('Sí') : t('No')
}

function columnas(t: ReturnType<typeof useTranslate>, traducir: ReturnType<typeof useTranslateKnown>): readonly ColumnaTabla<TipoAsiento>[] {
  return [
  {
    id: 'nombre',
    titulo: t('Tipo de asiento'),
    celda: (tipo) => (
      <div className="max-w-md">
        <p className="font-medium">{tipo.nombre}</p>
        <p className="text-muted-foreground">{tipo.descripcion}</p>
        <p className="font-mono text-xs break-all text-muted-foreground">{tipo.codigo}</p>
      </div>
    ),
  },
  { id: 'clase', titulo: t('Clase'), celda: (tipo) => (tipo.esManual ? t('Manual') : t('Automático')) },
  { id: 'modulo', titulo: t('Módulo'), celda: (tipo) => etiquetaModulo(tipo.modulo, traducir) },
  { id: 'aprobacion', titulo: t('Requiere aprobación'), celda: tipo => requiereAprobacion(tipo, t) },
  { id: 'estado', titulo: t('Estado'), celda: (tipo) => <EstadoCatalogoBadge estado={tipo.estado} /> },
  ]
}

/** E2-04 · Los tipos los entrega el software: se renombran y se activan o desactivan, no se crean */
export function TiposAsiento({ puedeEditar }: { puedeEditar: boolean }) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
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
        onSuccess: () => setAviso({ mensaje: { clave: estado === 'Activo' ? 'Activamos el tipo de asiento {nombre}.' : 'Desactivamos el tipo de asiento {nombre}.', valores: { nombre: tipo.nombre } } }),
        onError: (error) => setAviso({ tono: 'error', error: toApiError(error) }),
        onSettled: () => setPorDesactivar(null),
      },
    )
  }

  const acciones: ColumnaTabla<TipoAsiento> = {
    id: 'acciones',
    titulo: t('Acciones'),
    derecha: true,
    celda: (tipo) => (
      <AccionesCatalogo
        nombre={tipo.nombre}
        estado={tipo.estado}
        bloqueo={motivoNoDesactivable(tipo) ? traducir(motivoNoDesactivable(tipo)!) : null}
        ocupado={editar.isPending}
        onEditar={() => setEnEdicion(tipo)}
        onCambiarEstado={() => (tipo.estado === 'Activo' ? setPorDesactivar(tipo) : cambiarEstado(tipo))}
      />
    ),
  }

  return (
    <SeccionCatalogo titulo={t("Tipos de asiento")} aviso={aviso}>
      <TablaPaginada
        etiqueta={t('Tipos de asiento')}
        columnas={puedeEditar ? [...columnas(t, traducir), acciones] : columnas(t, traducir)}
        filas={filtrarPorTexto(tipos.data ?? [], busqueda, (t) => [t.nombre, t.descripcion, t.codigo, etiquetaModulo(t.modulo)])}
        claveFila={(tipo) => tipo.idTipoAsiento}
        anchoMinimo="min-w-[960px]"
        filtros={<BuscadorCatalogo etiqueta={t('Buscar tipo de asiento')} valor={busqueda} onCambiar={setBusqueda} />}
        estado={{
          cargando: tipos.isPending,
          error: tipos.error,
          reintentar: () => void tipos.refetch(),
          vacio: { titulo: busqueda ? t('Ningún tipo coincide con la búsqueda') : t('No hay tipos de asiento'), descripcion: '' },
        }}
      />

      <EditarTipoAsientoDialog
        tipo={enEdicion}
        onCerrar={() => setEnEdicion(null)}
        onHecho={(mensaje) => {
          setEnEdicion(null)
          setAviso({ mensaje })
        }}
      />
      <DialogoConfirmacion
        abierto={porDesactivar !== null}
        onAbiertoChange={(abierto) => !abierto && setPorDesactivar(null)}
        titulo={t('Desactivar {nombre}', { nombre: porDesactivar?.nombre ?? '' })}
        descripcion={t("El tipo de asiento queda inactivo hasta que se vuelva a activar.")}
        textoConfirmar={t('Desactivar')}
        procesando={editar.isPending}
        onConfirmar={() => {
          if (porDesactivar) cambiarEstado(porDesactivar)
        }}
      />
    </SeccionCatalogo>
  )
}
