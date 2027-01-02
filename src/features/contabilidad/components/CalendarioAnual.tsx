import { useState } from 'react'
import { CalendarPlus } from 'lucide-react'

import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, DialogoConfirmacion, ErrorApi } from '@/shared/ui'
import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import { useCalendarioAnual, useGenerarCalendario } from '@/features/contabilidad/hooks/useCalendarioAnual'
import { FUNCION_GENERAR_CALENDARIO, mensajeErrorCalendario, motivoCalendario } from '@/features/contabilidad/lib/calendario-anual'
import { tieneRolCierre } from '@/features/contabilidad/lib/cierre-diario'
import { formatearFechaLarga } from '@/features/contabilidad/lib/fecha-contable'
import { esNoDisponible } from '@/features/contabilidad/lib/mensajes'

/** E4-05 · Generar el calendario del año que sigue: CONTADOR, ADMIN o SUPERVISOR, desde la Matriz */
export function CalendarioAnual() {
  const puede = usePuedeFuncion(FUNCION_GENERAR_CALENDARIO, tieneRolCierre(useAuthStore((state) => state.user?.roles)))
  return puede ? <Calendario /> : null
}

function Calendario() {
  const t = useTranslate()
  const language = useLanguage()
  const esPlataforma = !!useAuthStore((state) => state.user?.administradorPlataforma)
  const calendario = useCalendarioAnual()
  const generar = useGenerarCalendario()
  const [confirmando, setConfirmando] = useState(false)

  const contenido = () => {
    if (calendario.isError) {
      return (
        <ErrorApi
          error={calendario.error}
          mensaje={mensajeErrorCalendario(toApiError(calendario.error), 0, esPlataforma, t)}
          reintentar={() => void calendario.refetch()}
        />
      )
    }
    if (calendario.isPending) return <Cargando texto={t('Consultando el calendario…')} />

    const { ultimaFecha, siguienteAnio, feriadosNacionales, impedimento } = calendario.data
    if (ultimaFecha === null || siguienteAnio === null) {
      return <p className="text-sm text-muted-foreground">{t('La cooperativa todavía no tiene calendario contable.')}</p>
    }
    const motivo = impedimento && motivoCalendario(impedimento, siguienteAnio, esPlataforma, t)
    return (
      <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-muted-foreground">
            <p>{t('Cargado hasta el {fecha}.', { fecha: formatearFechaLarga(ultimaFecha, language) })}</p>
            {motivo && <p id="calendario-motivo" className="mt-1">{motivo}</p>}
          </div>
          <Button
            onClick={() => setConfirmando(true)}
            disabled={impedimento !== null}
            aria-describedby={motivo ? 'calendario-motivo' : undefined}
            className="font-semibold"
          >
            <CalendarPlus />{t('Generar año {anio}', { anio: siguienteAnio })}
          </Button>
        </div>
        <DialogoConfirmacion
          abierto={confirmando}
          onAbiertoChange={setConfirmando}
          titulo={t('Generar el calendario de {anio}', { anio: siguienteAnio })}
          descripcion={t('Se crean los días y los 12 meses de {anio}. Feriados nacionales registrados: {cantidad}. No se puede deshacer.', {
            anio: siguienteAnio,
            cantidad: feriadosNacionales,
          })}
          textoConfirmar={t('Generar')}
          procesando={generar.isPending}
          onConfirmar={() => generar.mutate(siguienteAnio, { onSettled: () => setConfirmando(false) })}
        />
      </>
    )
  }

  // Mientras el servidor no tenga esta función, la pantalla sigue como antes
  if (calendario.isError && esNoDisponible(toApiError(calendario.error))) return null

  return (
    <section aria-labelledby="calendario-anual-titulo" className="rounded-3xl border border-border bg-card p-6 sm:p-8">
      <h2 id="calendario-anual-titulo" className="mb-3 text-lg font-semibold text-heading">{t('Calendario anual')}</h2>
      <div className="flex flex-col gap-3">
        {generar.isSuccess && (
          <Aviso>
            {t('Generamos el calendario de {anio}: {dias} días, {contables} de ellos contables.', {
              anio: generar.data.anio,
              dias: generar.data.dias,
              contables: generar.data.diasContables,
            })}
          </Aviso>
        )}
        {generar.isError && (
          <ErrorApi error={generar.error} mensaje={mensajeErrorCalendario(toApiError(generar.error), generar.variables, esPlataforma, t)} />
        )}
        {contenido()}
      </div>
    </section>
  )
}
