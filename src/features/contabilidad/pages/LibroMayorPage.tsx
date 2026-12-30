import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'

import { toApiError } from '@/shared/api'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando } from '@/shared/ui'
import { obtenerContextoAgencias } from '@/features/auth/api/auth.api'
import { useAgencias } from '@/features/catalogos'
import { MAYOR_PAGE_SIZE, MAYOR_RANGO_MAX_DIAS } from '@/features/contabilidad/api/libros.contract'
import { exportarMayor } from '@/features/contabilidad/api/libros.api'
import { DetalleAsientoDialog } from '@/features/contabilidad/components/DetalleAsientoDialog'
import { ExportarLibro } from '@/features/contabilidad/components/ExportarLibro'
import { FiltrosMayor, type ConsultaMayor } from '@/features/contabilidad/components/FiltrosMayor'
import { ResultadoMayor } from '@/features/contabilidad/components/ResultadoMayor'
import { useMayorCuenta } from '@/features/contabilidad/hooks/useLibros'
import { usePlanCuentas } from '@/features/contabilidad/hooks/usePlanCuentas'
import { etiquetaAgencia } from '@/features/contabilidad/lib/asientos'
import { armarParametrosMayor, mensajeErrorLibros, rangoDeUrl } from '@/features/contabilidad/lib/libros'
import { esNoDisponible, mensajeErrorPlanCuentas } from '@/features/contabilidad/lib/mensajes'

/** E4-02 · Libro mayor de una cuenta (CON08Mayor): CONTADOR, AUDITOR, ADMIN y SUPERVISOR */
export function LibroMayorPage() {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const [searchParams] = useSearchParams()
  const [consulta, setConsulta] = useState<ConsultaMayor | null>(null)
  const [page, setPage] = useState(1)
  const [seleccionado, setSeleccionado] = useState<number | null>(null)
  const plan = usePlanCuentas()
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false })
  const bloquearAgencia = !contexto.data?.alcanceGlobal && !contexto.data?.accesoTodasAgencias
  const agenciaFija = bloquearAgencia ? contexto.data?.idAgencia ?? '' : undefined

  const mayor = useMayorCuenta(
    consulta ? { idCuentaContable: consulta.cuenta.idCuentaContable, params: armarParametrosMayor(consulta, page, MAYOR_PAGE_SIZE) } : null,
  )

  const agencias = useAgencias()
  const nombresAgencia = useMemo(() => new Map(agencias.data.map(a => [a.idAgencia, etiquetaAgencia(a)])), [agencias.data])

  const consultar = (nueva: ConsultaMayor) => {
    setConsulta(nueva)
    setPage(1)
  }

  const filtros = (() => {
    if (plan.isError) {
      const error = toApiError(plan.error)
      const mensaje = mensajeErrorPlanCuentas(error, 'consulta')
      return <Aviso tono="error">{esNoDisponible(error) || error.status === 403 ? tKnown(mensaje) : mensaje}</Aviso>
    }
    if (plan.isPending) return <Cargando texto={t('Cargando el plan de cuentas…')} />
    return (
      <FiltrosMayor
        plan={plan.data}
        consultando={mayor.isFetching}
        cuentaInicial={searchParams.get('cuenta') ?? undefined}
        rangoInicial={rangoDeUrl(searchParams.get('desde'), searchParams.get('hasta'), MAYOR_RANGO_MAX_DIAS)}
        bloquearAgencia={bloquearAgencia}
        agenciaFija={agenciaFija}
        permitirTodas={!!contexto.data?.alcanceGlobal}
        agenciaInicial={contexto.data?.idAgencia ?? undefined}
        onConsultar={consultar}
      />
    )
  })()

  const resultado = (() => {
    if (!consulta) return null
    if (mayor.isError) {
      const error = toApiError(mayor.error)
      const mensaje = mensajeErrorLibros(error)
      const conocido = esNoDisponible(error) || error.status === 403 || ['RANGO_REQUERIDO', 'RANGO_INVALIDO', 'RANGO_EXCEDIDO', 'NIVEL_INVALIDO', 'CUENTA_NO_ENCONTRADA', 'AGENCIA_OPERATIVA_REQUERIDA', 'ACCESO_EXCLUSIVO_MATRIZ'].includes(error.code)
      return (
        <Aviso tono="error">
          {conocido ? tKnown(mensaje) : mensaje}
          <Button variant="outline" size="sm" onClick={() => mayor.refetch()} className="w-fit">
            {t('Reintentar')}
          </Button>
        </Aviso>
      )
    }
    if (mayor.isPending) return <Cargando texto={t('Consultando el libro mayor…')} />

    const { cuenta } = consulta
    const params = armarParametrosMayor(consulta, page, MAYOR_PAGE_SIZE)
    return (
      <div className="flex flex-col gap-4">
        <ExportarLibro recurso={`libro-mayor-${cuenta.codigoCuenta}`} exportar={(formato, signal) => exportarMayor(cuenta, params, formato, signal)} />
        <ResultadoMayor
          mayor={mayor.data}
          page={page}
          ocupado={mayor.isFetching}
          agencias={nombresAgencia}
          onCambiarPagina={setPage}
          onVerAsiento={setSeleccionado}
        />
      </div>
    )
  })()

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <header>
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Libro mayor')}</h1>
        <p className="mt-2 text-base text-muted-foreground">
          {t('Movimientos contabilizados de una cuenta, con el saldo después de cada uno. Rango máximo de 93 días.')}
        </p>
      </header>

      <section aria-label={t('Consulta')} className="rounded-3xl border border-border bg-card p-6 not-dark:shadow-xl not-dark:shadow-brand-ink/5 sm:p-8">
        {filtros}
      </section>

      {resultado && (
        <section aria-label={t('Resultado')} className="rounded-3xl border border-border bg-card p-4 sm:p-6">
          {resultado}
        </section>
      )}

      <DetalleAsientoDialog idAsiento={seleccionado} agencias={nombresAgencia} onCerrar={() => setSeleccionado(null)} onAbrir={setSeleccionado} />
    </div>
  )
}
