import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import type { ReactNode } from 'react'

const ETIQUETAS: Record<string, string> = { montoAperturaMinimo: 'Monto mínimo de apertura (USD)', saldoMinimo: 'Saldo mínimo (USD)', tasaInteresAnual: 'Tasa anual (%)', costoMantenimiento: 'Mantenimiento (USD)', periodicidadInteres: 'Periodicidad de interés', periodicidadCosto: 'Periodicidad de mantenimiento', mesesInactividad: 'Meses de inactividad', aplicaACuentasExistentes: 'Aplicar a cuentas existentes', vigenciaDesde: 'Fecha de inicio', vigenciaHasta: 'Fecha final', cupoDiarioMaximo: 'Cupo diario (USD)', cupoMensualMaximo: 'Cupo mensual (USD)', montoMaxTransaccion: 'Máximo por transacción (USD)', maxTransaccionesDia: 'Transacciones por día', tipoRestriccion: 'Tipo de restricción', descripcion: 'Descripción', cantidad: 'Cantidad', monto: 'Monto (USD)', dias: 'Días' }
export function nombreCampo(clave: string): string {
  return ETIQUETAS[clave] ?? clave.replaceAll('_', ' ').replace(/([a-z])([A-Z])/g, '$1 $2')
}
const NUMERICOS = new Set(['montoAperturaMinimo', 'saldoMinimo', 'tasaInteresAnual', 'costoMantenimiento', 'mesesInactividad', 'cupoDiarioMaximo', 'cupoMensualMaximo', 'montoMaxTransaccion', 'maxTransaccionesDia', 'dias', 'monto', 'cantidad'])
function decimal(valor: unknown): string | null {
  if (typeof valor !== 'string' && typeof valor !== 'number') return null
  const texto = String(valor)
  if (!/^-?\d+(\.\d+)?$/.test(texto)) return null
  const negativo = texto.startsWith('-'), [entero, fraccion = ''] = texto.replace(/^-/, '').split('.')
  const normalizado = `${entero.replace(/^0+(?=\d)/, '')}.${fraccion.replace(/0+$/, '')}`
  return negativo && normalizado !== '0.' ? `-${normalizado}` : normalizado
}
function comparable(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(comparable)
  if (valor && typeof valor === 'object') return Object.fromEntries(Object.entries(valor).filter(([k]) => !k.startsWith('_')).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, comparable(v)]))
  return valor
}
export function valoresIguales(antes: unknown, despues: unknown, campo: string): boolean {
  const ultimo = campo.split('.').at(-1) ?? campo, nombre = ultimo ? ultimo[0].toLowerCase()+ultimo.slice(1) : ultimo
  if (NUMERICOS.has(nombre)) {
    const a = decimal(antes), b = decimal(despues)
    if (a !== null && b !== null) return a === b
  }
  return JSON.stringify(comparable(antes)) === JSON.stringify(comparable(despues))
}
function filas(valor: Record<string, unknown>, prefijo = ''): Record<string, unknown> {
  return Object.fromEntries(Object.entries(valor).flatMap(([clave, dato]) => {
    if (clave.startsWith('_')) return []
    const nombre = prefijo ? `${prefijo}.${clave}` : clave
    return dato && typeof dato === 'object' && !Array.isArray(dato) ? Object.entries(filas(dato as Record<string, unknown>, nombre)) : [[nombre, dato]]
  }))
}
interface PresentacionCambios {
  campo?: (clave: string) => string
  valor?: (clave: string, valor: string, datos: Record<string, unknown>) => ReactNode
}

export function mostrarValor(valor: unknown, presentacion?: PresentacionCambios, localize: (value: string) => string = value => value, locale = 'es-EC'): ReactNode {
  if (valor === undefined) return localize('Sin valor')
  if (valor === null) return localize('No aplica')
  if (typeof valor === 'boolean') return valor ? localize('Si') : localize('No')
  if (Array.isArray(valor)) return valor.length ? <ul className="space-y-2">{valor.map((item, i) => <li key={i} className="rounded border border-border p-2">{mostrarValor(item, presentacion, localize, locale)}</li>)}</ul> : localize('Ninguno')
  if (typeof valor === 'object') return <dl className="space-y-1">{Object.entries(valor).filter(([clave]) => !clave.startsWith('_')).map(([clave, dato]) => <div key={clave}><dt className="inline font-medium">{(presentacion?.campo ?? nombreCampo)(clave)}: </dt><dd className="inline">{presentarValor(dato, clave, valor as Record<string, unknown>, presentacion, localize, locale)}</dd></div>)}</dl>
  if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)) return new Date(`${valor}T12:00:00Z`).toLocaleDateString(locale, { timeZone: 'UTC' })
  return String(valor)
}

function presentarValor(valor: unknown, clave: string, datos: Record<string, unknown>, presentacion?: PresentacionCambios, localize: (value: string) => string = value => value, locale = 'es-EC') {
  return (typeof valor === 'string' ? presentacion?.valor?.(clave, valor, datos) : undefined) ?? mostrarValor(valor, presentacion, localize, locale)
}

/** Comparacion de datos suministrados por el backend; no reconstruye un resultado local. */
export function ComparadorCambios({ antes, despues, presentacion }: { antes: Record<string, unknown>; despues: Record<string, unknown>; presentacion?: PresentacionCambios }) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const language = useLanguage()
  const locale = language === 'en' ? 'en-US' : 'es-EC'
  const a = filas(antes), b = filas(despues)
  const claves = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(clave => !valoresIguales(a[clave], b[clave], clave)).sort((a, b) => a.localeCompare(b, 'es'))
  if (!claves.length) return <p className="text-sm text-muted-foreground">{t("No hay valores modificados en este conjunto.")}</p>
  return <TablaCambios>{claves.map((clave) => <tr key={clave} className="border-t border-border"><th scope="row" className="p-3 font-medium">{clave.split('.').map(segmento => presentacion?.campo?.(segmento) ?? (Object.hasOwn(ETIQUETAS, segmento) ? localize(nombreCampo(segmento)) : nombreCampo(segmento))).join(' / ')}<span className="ml-2 rounded bg-amber-100 px-1 text-xs text-amber-950">{t("Cambio")}</span></th><td className="max-w-md break-words whitespace-pre-wrap p-3">{presentarValor(a[clave], clave.split('.').at(-1) ?? clave, a, presentacion, localize, locale)}</td><td className="max-w-md break-words whitespace-pre-wrap p-3">{presentarValor(b[clave], clave.split('.').at(-1) ?? clave, b, presentacion, localize, locale)}</td></tr>)}</TablaCambios>
}

export function TablaCambios({ children }: { children: ReactNode }) {
  const t = useTranslate()
  return <div className="overflow-x-auto rounded-xl border border-border"><table className="w-full text-left text-sm"><caption className="sr-only">{t("Comparación del estado anterior y el cambio propuesto")}</caption>
    <thead className="bg-muted/50"><tr><th scope="col" className="p-3">{t("Campo")}</th><th scope="col" className="p-3">{t("Antes")}</th><th scope="col" className="p-3">{t("Después")}</th></tr></thead>
    <tbody>{children}</tbody>
  </table></div>
}
