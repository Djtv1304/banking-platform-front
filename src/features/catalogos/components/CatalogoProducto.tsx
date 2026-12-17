import { useState } from 'react'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { LanguageMenu } from '@/shared/ui/language-menu'

import { toApiError } from '@/shared/api'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Cargando } from '@/shared/ui'
import { usePuedeFuncion, hasPermission, PERMISOS, usePermisos } from '@/features/auth'
import type { RegistroCatalogo, TipoTasa, ValorCampo } from '@/features/catalogos/api/catalogos.contract'
import { TablaCatalogo, type ConfirmacionCatalogo } from '@/features/catalogos/components/TablaCatalogo'
import { presentarConfirmacion } from '@/features/catalogos/lib/confirmacion'
import { useCatalogosAdministrables } from '@/features/catalogos/hooks/useCatalogos'
import { mensajeErrorCatalogoLocalizado } from '@/features/catalogos/lib/mensajes'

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
export function CatalogoProducto(props: CatalogoProductoProps) {
  return <TranslationScope.Provider value={null}><ContenidoCatalogoProducto {...props} /></TranslationScope.Provider>
}

function ContenidoCatalogoProducto({ clave, filtrar, fijos, ocultos, tiposTasa }: CatalogoProductoProps) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const language = useLanguage()
  const anterior = hasPermission(usePermisos(), PERMISOS.catalogosEditar)
  const editar = usePuedeFuncion('catalogos.editar', anterior)
  const crear = usePuedeFuncion('catalogos.crear', anterior)
  const eliminar = usePuedeFuncion('catalogos.eliminar', anterior)
  const catalogos = useCatalogosAdministrables()
  const [confirmacion, setConfirmacion] = useState<ConfirmacionCatalogo | null>(null)

  if (catalogos.isError) return <div lang={language}><Aviso tono="error">{mensajeErrorCatalogoLocalizado(toApiError(catalogos.error), tKnown)}</Aviso></div>
  if (catalogos.isPending) return <div lang={language}><Cargando texto={t('Cargando…')} /></div>
  const catalogo = catalogos.data.find((c) => c.clave === clave)
  if (!catalogo) return <div lang={language}><Aviso tono="error">{t('Este catálogo no está disponible.')}</Aviso></div>
  return (
    <div lang={language} className="flex flex-col gap-4">
      <div className="flex justify-end"><LanguageMenu /></div>
      {confirmacion && <Aviso>{presentarConfirmacion(confirmacion, language)}</Aviso>}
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
