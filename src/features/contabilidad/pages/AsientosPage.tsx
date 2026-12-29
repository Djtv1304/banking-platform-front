import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { obtenerContextoAgencias } from '@/features/auth/api/auth.api'
import { hasAnyRole, useAuthStore, usePuedeFuncion } from '@/features/auth'
import { CONTABILIDAD_ROLES } from '@/features/contabilidad/api/contabilidad.contract'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, Paginacion } from '@/shared/ui'
import { useAgencias } from '@/features/catalogos'
import type { CampoOrdenAsiento } from '@/features/contabilidad/api/asientos.contract'
import { CifraLibro } from '@/features/contabilidad/components/CamposLibros'
import { DetalleAsientoDialog } from '@/features/contabilidad/components/DetalleAsientoDialog'
import { ExportarLibro } from '@/features/contabilidad/components/ExportarLibro'
import { FiltrosAsientos } from '@/features/contabilidad/components/FiltrosAsientos'
import { TablaAsientos } from '@/features/contabilidad/components/TablaAsientos'
import { exportarDiario } from '@/features/contabilidad/api/libros.api'
import { useAsientos } from '@/features/contabilidad/hooks/useAsientos'
import {
  alternarOrden,
  armarParametrosAsientos,
  etiquetaAgencia,
  filtrosAsientosIniciales,
  mensajeErrorAsientos,
  ORDEN_ASIENTOS_INICIAL,
  resumenPaginacionAsientos,
  totalPaginasAsientos,
  type FiltrosAsientos as Filtros,
  type OrdenAsientos,
} from '@/features/contabilidad/lib/asientos'

/** E4-02 · Consulta de asientos contables (CON-04): CONTADOR, AUDITOR y ADMIN */
export function AsientosPage() {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  // Los filtros quedan en memoria, no en la URL
  const [filtros, setFiltros] = useState<Filtros>(() => filtrosAsientosIniciales())
  const [orden, setOrden] = useState<OrdenAsientos>(ORDEN_ASIENTOS_INICIAL)
  const [page, setPage] = useState(1)
  // E7-12: el detalle de una transacción enlaza a su asiento con ?asiento=<id>
  const [parametros, setParametros] = useSearchParams()
  const [seleccionado, setSeleccionado] = useState<number | null>(() => {
    const id = Number(parametros.get('asiento'))
    return Number.isSafeInteger(id) && id > 0 ? id : null
  })
  const cerrarDetalle = () => {
    setSeleccionado(null)
    if (parametros.has('asiento')) setParametros((actuales) => { actuales.delete('asiento'); return actuales }, { replace: true })
  }
  const roles = useAuthStore(s => s.user?.roles)
  const puedeRegistrar = usePuedeFuncion('contabilidad.asientos.registrar', hasAnyRole(roles ?? [], CONTABILIDAD_ROLES.asientosManuales))
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false })
  const bloquearAgencia = !contexto.data?.alcanceGlobal && !contexto.data?.accesoTodasAgencias
  const agenciaFija = bloquearAgencia ? contexto.data?.idAgencia ?? '' : undefined
  const efectivos = bloquearAgencia ? { ...filtros, idAgencia: agenciaFija ?? '' } : contexto.data?.alcanceGlobal ? filtros : { ...filtros, idAgencia: filtros.idAgencia || contexto.data?.idAgencia || '' }
  const consultaAsientos = armarParametrosAsientos(efectivos, page, orden)
  const asientos = useAsientos(consultaAsientos)

  const agencias = useAgencias()
  const nombresAgencia = useMemo(
    () => new Map(agencias.data.map((agencia) => [agencia.idAgencia, etiquetaAgencia(agencia)])),
    [agencias.data],
  )

  const consultar = (nuevos: Filtros) => {
    setFiltros(nuevos)
    setPage(1)
  }

  const ordenar = (campo: CampoOrdenAsiento) => {
    setOrden((actual) => alternarOrden(actual, campo))
    setPage(1)
  }

  const resultado = (() => {
    if (asientos.isError) {
      return (
        <Aviso tono="error">
          {mensajeErrorAsientos(toApiError(asientos.error), traducir)}
          <Button variant="outline" size="sm" onClick={() => asientos.refetch()} className="w-fit">
            {t("Reintentar")}</Button>
        </Aviso>
      )
    }
    if (asientos.isPending) return <Cargando texto={t("Consultando los asientos…")} />

    const { items, total, pageSize, totalDebitoPeriodo, totalCreditoPeriodo } = asientos.data
    if (items.length === 0) return <Aviso>{t("No hay asientos con esos filtros. Prueba con otras fechas o quita algún filtro.")}</Aviso>

    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <dl className="grid gap-3 sm:grid-cols-2">
            <CifraLibro titulo={t("Total débito")} valor={totalDebitoPeriodo} />
            <CifraLibro titulo={t("Total crédito")} valor={totalCreditoPeriodo} />
          </dl>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <p className="text-sm text-muted-foreground">{t("Sin los asientos anulados; incluye borradores y pendientes de aprobación.")}</p>
            <ExportarLibro recurso="libro-diario"
              exportar={(formato, signal) => exportarDiario(consultaAsientos, formato, signal)}
              nota={t('El archivo lleva sólo los asientos contabilizados y reversados.')}
            />
          </div>
        </div>
        <TablaAsientos asientos={items} orden={orden} agencias={nombresAgencia} onOrdenar={ordenar} onSeleccionar={setSeleccionado} />
        <Paginacion
          resumen={resumenPaginacionAsientos(page, total, pageSize)}
          page={page}
          totalPaginas={totalPaginasAsientos(total, pageSize)}
          ocupado={asientos.isFetching}
          onCambiar={setPage}
        />
      </div>
    )
  })()

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t("Asientos contables")}</h1>
          <p className="mt-2 text-base text-muted-foreground">{t("Libro diario de la cooperativa, del más reciente al más antiguo.")}
            {' '}{puedeRegistrar ? t('Los asientos manuales pasan por aprobación antes de contabilizarse.') : t('Tienes acceso de solo consulta.')}
          </p>
        </div>
        {puedeRegistrar && (
          <Button asChild className="shrink-0"><Link to="/contabilidad/asientos/nuevo">{t("Nuevo asiento")}</Link></Button>
        )}
      </header>

      <section aria-label={t("Filtros")} className="rounded-3xl border border-border bg-card p-6 not-dark:shadow-xl not-dark:shadow-brand-ink/5 sm:p-8">
        <FiltrosAsientos consultando={asientos.isFetching} onConsultar={consultar} bloquearAgencia={bloquearAgencia} agenciaFija={agenciaFija} permitirTodas={!!contexto.data?.alcanceGlobal} agenciaInicial={contexto.data?.idAgencia ?? undefined} />
      </section>

      <section aria-label={t("Resultados")} className="rounded-3xl border border-border bg-card p-4 sm:p-6">
        {resultado}
      </section>

      <DetalleAsientoDialog
        idAsiento={seleccionado}
        agencias={nombresAgencia}
        onCerrar={cerrarDetalle}
        onAbrir={setSeleccionado}
      />
    </div>
  )
}
