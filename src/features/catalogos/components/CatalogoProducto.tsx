import { useState } from 'react'

import { toApiError } from '@/shared/api'
import { Aviso, Cargando } from '@/shared/ui'
import { usePuedeFuncion, hasPermission, PERMISOS, usePermisos } from '@/features/auth'
import type { RegistroCatalogo, TipoTasa, ValorCampo } from '@/features/catalogos/api/catalogos.contract'
import { TablaCatalogo } from '@/features/catalogos/components/TablaCatalogo'
import { useCatalogosAdministrables } from '@/features/catalogos/hooks/useCatalogos'
import { mensajeErrorCatalogo } from '@/features/catalogos/lib/mensajes'

export interface CatalogoProductoProps {
  /** Clave del catálogo de productos: comisiones, seguros, tasas-interes, redes, bines… */
  clave: string
  filtrar?: (registro: RegistroCatalogo) => boolean
  fijos?: Readonly<Record<string, ValorCampo>>
  ocultos?: readonly string[]
  tiposTasa?: readonly TipoTasa[]
}

/**
 * Un catálogo de productos dentro de la pestaña de su producto: las filas de ese producto y
 * el alta ya asociada a él. ADMIN crea y edita; ASESOR consulta.
 */
export function CatalogoProducto({ clave, filtrar, fijos, ocultos, tiposTasa }: CatalogoProductoProps) {
  const anterior = hasPermission(usePermisos(), PERMISOS.catalogosEditar)
  const editar = usePuedeFuncion('catalogos.editar', anterior)
  const crear = usePuedeFuncion('catalogos.crear', anterior)
  const eliminar = usePuedeFuncion('catalogos.eliminar', anterior)
  const catalogos = useCatalogosAdministrables()
  const [confirmacion, setConfirmacion] = useState<string | null>(null)

  if (catalogos.isError) return <Aviso tono="error">{mensajeErrorCatalogo(toApiError(catalogos.error))}</Aviso>
  if (catalogos.isPending) return <Cargando texto="Cargando…" />
  const catalogo = catalogos.data.find((c) => c.clave === clave)
  if (!catalogo) return <Aviso tono="error">Este catálogo no está disponible.</Aviso>
  return (
    <div className="flex flex-col gap-4">
      {confirmacion && <Aviso>{confirmacion}</Aviso>}
      <TablaCatalogo
        catalogo={catalogo}
        esAdmin={editar || crear || eliminar}
        onConfirmar={setConfirmacion}
        filtrar={filtrar}
        fijos={fijos}
        ocultos={ocultos}
        tiposTasa={tiposTasa}
        embebido
      />
    </div>
  )
}
