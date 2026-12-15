import { useSearchParams } from 'react-router'

import { cn } from '@/shared/lib'
import { usePermisos } from '@/features/auth'
import { Cuadres } from '@/features/atm/components/Cuadres'
import { Movimientos } from '@/features/atm/components/Movimientos'
import { SolicitudesEfectivo } from '@/features/atm/components/SolicitudesEfectivo'
import { Terminales } from '@/features/atm/components/Terminales'
import { accesoAtm } from '@/features/atm/lib/acceso'

type Vista = 'terminales' | 'solicitudes' | 'cuadres' | 'movimientos'

/** Administración de ATM: terminales y gavetas, abastecimiento con doble custodia, cuadre y arqueo */
export function AtmPage() {
  const acceso = accesoAtm(usePermisos())
  const [busqueda, setBusqueda] = useSearchParams()
  const disponibles: { id: Vista; texto: string }[] = [
    ...(acceso.consultar ? [{ id: 'terminales' as const, texto: 'ATM y gavetas' }] : []),
    ...(acceso.consultar ? [{ id: 'solicitudes' as const, texto: 'Solicitudes de efectivo' }] : []),
    ...(acceso.consultar ? [{ id: 'cuadres' as const, texto: 'Cuadres y arqueos' }] : []),
    ...(acceso.consultar ? [{ id: 'movimientos' as const, texto: 'Movimientos' }] : []),
  ]
  const pedida = busqueda.get('vista')
  const vista = disponibles.find((d) => d.id === pedida)?.id ?? disponibles[0]?.id
  return (
    <section className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold text-heading">ATM</h1>
      <div role="tablist" aria-label="Secciones de ATM" className="inline-flex w-fit gap-1 rounded-2xl border border-border bg-field p-1">
        {disponibles.map((d) => (
          <button
            key={d.id}
            type="button"
            role="tab"
            aria-selected={d.id === vista}
            onClick={() => setBusqueda({ vista: d.id }, { replace: true })}
            className={cn('h-10 rounded-xl px-4 text-sm font-semibold', d.id === vista ? 'bg-card text-heading shadow-sm' : 'text-muted-foreground hover:text-foreground')}
          >
            {d.texto}
          </button>
        ))}
      </div>
      {vista === 'terminales' && <Terminales puedeCambiar={acceso.operar} administrar={acceso.administrar} />}
      {vista === 'solicitudes' && <SolicitudesEfectivo puedeOperar={acceso.operar} />}
      {vista === 'cuadres' && <Cuadres puedeOperar={acceso.operar} />}
      {vista === 'movimientos' && <Movimientos />}
    </section>
  )
}
