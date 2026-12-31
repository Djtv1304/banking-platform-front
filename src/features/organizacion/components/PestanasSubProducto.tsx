import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Link } from 'react-router'
import { Button } from '@/shared/ui'
import type { ClaseConjunto } from '@/features/organizacion/api/programacion.contract'

type Pestana = ClaseConjunto | 'numeracion' | 'configuracion' | 'calendario'
const NOMBRES: Record<Pestana, string> = { condiciones: 'Condiciones', cupos: 'Cupos por canal', restricciones: 'Restricciones', numeracion: 'Numeración', configuracion: 'Tasas y cargos', calendario: 'Calendario' }
export function PestanasSubProducto({ id, tipo, activa, onSeleccionar }: { id: number; tipo: string; activa: Pestana; onSeleccionar?: (clase: ClaseConjunto) => void }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const clases: Pestana[] = tipo === 'Cuenta' ? ['condiciones', 'cupos', 'restricciones', 'numeracion', 'configuracion', 'calendario'] : tipo === 'Inversion' ? ['condiciones', 'restricciones', 'numeracion', 'configuracion'] : tipo === 'Tarjeta' ? ['condiciones', 'cupos', 'configuracion'] : tipo === 'Credito' ? ['condiciones', 'restricciones', 'configuracion', 'calendario'] : ['condiciones', 'configuracion']
  return <div role="tablist" aria-label={t('Configuración del subproducto')} className="flex flex-wrap gap-2">{clases.map(t => t !== 'numeracion' && t !== 'configuracion' && t !== 'calendario' && onSeleccionar ? <Button key={t} role="tab" aria-selected={activa === t} variant={activa === t ? 'default' : 'outline'} onClick={() => onSeleccionar(t)}>{tKnown(NOMBRES[t])}</Button> : <Button key={t} asChild variant={activa === t ? 'default' : 'outline'}><Link role="tab" aria-selected={activa === t} to={t === 'numeracion' ? `/productos/subproductos/${id}/numeracion` : `/productos/subproductos/${id}/condiciones?tab=${t}`}>{tKnown(NOMBRES[t])}</Link></Button>)}</div>
}
