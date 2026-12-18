import { Tabs } from 'radix-ui'
import { PERMISOS, useAuthStore, usePermisos } from '@/features/auth'
import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando } from '@/shared/ui'
import { AprobacionEstados } from '@/features/contabilidad/components/AprobacionEstados'
import { ConsultarFecha } from '@/features/contabilidad/components/ConsultarFecha'
import { FechaVigente } from '@/features/contabilidad/components/FechaVigente'
import { FeriadosAnio } from '@/features/contabilidad/components/FeriadosAnio'
import { ProximosDias } from '@/features/contabilidad/components/ProximosDias'
import { CierreDiario } from '@/features/contabilidad/components/CierreDiario'
import { CierreMensual } from '@/features/contabilidad/components/CierreMensual'
import { useFechaContableActual } from '@/features/contabilidad/hooks/useFechaContable'
import { mensajeErrorFechaContable } from '@/features/contabilidad/lib/fecha-contable'
import { ReclasificacionCorte } from '@/features/contabilidad/pages/CortePage'

/** E4-05 · Fecha contable vigente, estado de los próximos días y feriados del año */
export function FechaContablePage() {
  const actual = useFechaContableActual()
  const admin = useAuthStore(state => state.user?.roles.includes('ADMIN') ?? false)
  const verReclasificacion = usePermisos().includes(PERMISOS.corteAcceder) || admin

  const contenido = (() => {
    if (actual.isError) {
      return (
        <Aviso tono="error">
          {mensajeErrorFechaContable(toApiError(actual.error))}
          <Button variant="outline" size="sm" onClick={() => actual.refetch()} className="w-fit">
            Reintentar
          </Button>
        </Aviso>
      )
    }
    if (actual.isPending) return <Cargando texto="Consultando la fecha contable…" />
    return (
      <>
        <FechaVigente fecha={actual.data} />
        <ProximosDias desde={actual.data.fecha} />
        <FeriadosAnio fechaVigente={actual.data.fecha} />
      </>
    )
  })()

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <header>
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">Fecha contable</h1>
        <p className="mt-2 text-base text-muted-foreground">
          Consulta con qué fecha se registran hoy las operaciones y qué días del calendario se puede operar.
        </p>
      </header>
      <Tabs.Root defaultValue="calendario" activationMode="manual" className="grid min-w-0 grid-cols-1 gap-4 [&_[role=tabpanel]]:min-w-0">
        <Tabs.List aria-label="Fecha contable" className="flex flex-wrap gap-2 border-b border-border pb-2">
          {([
            ['calendario', 'Calendario y feriados'], ['diario', 'Cierre diario'],
            ['mensual', 'Cierre mensual'], ['seguro', 'Seguro de depósitos'],
            ...(verReclasificacion ? [['reclasificacion', 'Reclasificación E2-01']] : []),
            ['redenciones', 'Redenciones de certificados de aportación'],
          ] as const).map(([id, etiqueta]) => <Tabs.Trigger key={id} value={id}
            className="rounded-md px-3 py-2 text-left text-sm font-medium text-muted-foreground data-[state=active]:bg-muted data-[state=active]:text-heading">
            {etiqueta}
          </Tabs.Trigger>)}
        </Tabs.List>
        <Tabs.Content value="calendario" className="flex flex-col gap-6">{contenido}<ConsultarFecha /></Tabs.Content>
        <Tabs.Content value="diario"><CierreDiario /></Tabs.Content>
        <Tabs.Content value="mensual">{actual.data ? <CierreMensual fechaContable={actual.data.fecha} /> : contenido}</Tabs.Content>
        <Tabs.Content value="seguro">{actual.data ? <CierreMensual seguro fechaContable={actual.data.fecha} /> : contenido}</Tabs.Content>
        {verReclasificacion && <Tabs.Content value="reclasificacion"><ReclasificacionCorte /></Tabs.Content>}
        <Tabs.Content value="redenciones">{actual.data ? <AprobacionEstados fechaContable={actual.data.fecha} /> : contenido}</Tabs.Content>
      </Tabs.Root>
    </div>
  )
}
