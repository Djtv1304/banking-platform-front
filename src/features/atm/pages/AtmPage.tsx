import { useAtmText } from '@/features/atm/lib/use-atm-text'
import { Link, useSearchParams } from 'react-router'

import { cn } from '@/shared/lib'
import { hasPermission, PERMISOS } from '@/shared/lib/permisos'
import { usePermisos } from '@/features/auth'
import { Cuadres } from '@/features/atm/components/Cuadres'
import { Movimientos } from '@/features/atm/components/Movimientos'
import { SolicitudesEfectivo } from '@/features/atm/components/SolicitudesEfectivo'
import { RedesPago } from '@/features/atm/components/RedesPago'
import { Terminales } from '@/features/atm/components/Terminales'
import { accesoAtm } from '@/features/atm/lib/acceso'
import { CON_SIMULADOR_ATM } from '@/shared/config'

type Vista = 'terminales' | 'solicitudes' | 'cuadres' | 'movimientos' | 'redes'

/** Administración de ATM: terminales y gavetas, abastecimiento con doble custodia, cuadre y arqueo */
export function AtmPage() {
  const { t } = useAtmText()
  const acciones = usePermisos()
  const acceso = accesoAtm(acciones)
  /* El backend autoriza importar y aplicar por rol (CONTADOR, ADMIN, SUPERVISOR), igual que contabilidadEditar */
  const puedeSimular = CON_SIMULADOR_ATM && hasPermission(acciones, PERMISOS.atmSimular)
  const puedeLiquidar = hasPermission(acciones, PERMISOS.contabilidadEditar)
  const [busqueda, setBusqueda] = useSearchParams()
  const disponibles: { id: Vista; texto: string }[] = [
    ...(acceso.consultar ? [{ id: 'terminales' as const, texto: t('ATM y gavetas') }] : []),
    ...(acceso.consultar ? [{ id: 'solicitudes' as const, texto: t('Solicitudes de efectivo') }] : []),
    ...(acceso.consultar ? [{ id: 'cuadres' as const, texto: t('Cuadres y arqueos') }] : []),
    ...(acceso.consultar ? [{ id: 'movimientos' as const, texto: t('Movimientos') }] : []),
    ...(acceso.consultar ? [{ id: 'redes' as const, texto: t('Redes de pago') }] : []),
  ]
  const pedida = busqueda.get('vista')
  const vista = disponibles.find((d) => d.id === pedida)?.id ?? disponibles[0]?.id
  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-heading">ATM</h1>
        {puedeSimular && (
          <Link to="/atm-simulador" className="inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
            {t('Simulador ATM')}
          </Link>
        )}
      </div>
      <div role="tablist" aria-label={t('Secciones de ATM')} className="inline-flex w-fit gap-1 rounded-2xl border border-border bg-field p-1">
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
      {vista === 'redes' && <RedesPago puedeLiquidar={puedeLiquidar} />}
      {vista === 'movimientos' && <Movimientos />}
    </section>
  )
}
