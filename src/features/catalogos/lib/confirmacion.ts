import { translate, isMessage } from '@/shared/i18n/catalog'
import type { Language } from '@/shared/i18n/language-store'
import { descriptorCatalogo } from '@/features/catalogos/lib/descriptor'
import { ETIQUETA_TIPO_TASA } from '@/features/catalogos/api/catalogos.contract'
import type { ConfirmacionCatalogo } from '@/features/catalogos/components/TablaCatalogo'

export function presentarConfirmacion(confirmacion: ConfirmacionCatalogo, language: Language) {
  const t = (key: Parameters<typeof translate>[1], values?: Parameters<typeof translate>[2]) => translate(language, key, values)
  const tKnown = (value: string) => isMessage(value) ? t(value) : value
  return typeof confirmacion === 'string' ? tKnown(confirmacion) : confirmacion.tipo === 'solicitud' ? t('Enviamos la solicitud {id} a aprobación: el cambio rige cuando otra persona la apruebe.', { id: confirmacion.id }) : confirmacion.tipo === 'registro' ? t(confirmacion.accion === 'alta' ? 'Agregamos el registro en {nombre}.' : 'Guardamos los cambios en {nombre}.', { nombre: descriptorCatalogo(language, confirmacion.clave, 'nombre', confirmacion.nombre) }) : t('Creamos la tasa de {porcentaje} ({tipo}).', { porcentaje: `${(confirmacion.tasa.tasaNominalAnual * 100).toLocaleString(language === 'es' ? 'es-EC' : 'en-US', { maximumFractionDigits: 2 })} %`, tipo: confirmacion.tasa.nombreTipoCredito ?? tKnown(ETIQUETA_TIPO_TASA[confirmacion.tasa.tipoTasa]) })
}
