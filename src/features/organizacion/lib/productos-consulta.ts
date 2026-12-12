import { translate } from '@/shared/i18n/catalog'
import { formatCurrency } from '@/shared/i18n/formats'
import type { Language } from '@/shared/i18n/language-store'
import type { ProductoAdmin } from '@/features/organizacion/api/productos.contract'
import { condicionesDe } from '@/features/organizacion/lib/producto-form'

/** Presentación del listado; los nombres del catálogo y el detalle conservan su contenido. */
export function condicionesConsulta(producto: ProductoAdmin, language: Language) {
  if (language === 'es') return condicionesDe(producto)
  const t = (source: Parameters<typeof translate>[1]) => translate(language, source)
  if (producto.tipoProducto === 'Cuenta') {
    const tipos = {
      Ahorro: t('Cuenta de ahorro'),
      Corriente: t('Cuenta corriente'),
      CERTIFICADO_APORTACION: t('Certificado de aportación'),
    }
    const cuenta = producto.tipoCuenta ? tipos[producto.tipoCuenta] : t('Cuenta')
    return translate(language, '{cuenta} · apertura mínima {monto}', {
      cuenta,
      monto: formatCurrency(language, producto.montoAperturaMinimo ?? 0, 'USD'),
    })
  }
  if (producto.tipoProducto === 'Credito') {
    if (!producto.segmentoCredito) return t('Crédito')
    return `${t('Crédito')} · ${producto.segmentoCredito} – ${producto.nombreSegmento ?? t('segmento')}`
  }
  if (producto.tipoProducto === 'Inversion') return t('Depósito a plazo')
  const tarjeta = producto.tipoTarjeta === 'Debito' ? t('Tarjeta de débito')
    : producto.tipoTarjeta === 'Credito' ? t('Tarjeta de crédito') : t('Tarjeta')
  return [tarjeta, producto.nombreRed ?? ''].filter(Boolean).join(' ')
}
