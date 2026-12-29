import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react'

import type { MensajeContable } from '@/features/contabilidad/lib/mensajes'
import { toApiError } from '@/shared/api'
import { Aviso, Badge, Button, Cargando, DialogoConfirmacion } from '@/shared/ui'
import { useAuthStore } from '@/features/auth'
import { useCiudades } from '@/features/catalogos'
import type { Feriado } from '@/features/contabilidad/api/feriados.contract'
import { FeriadoDialog, type FeriadoEnEdicion } from '@/features/contabilidad/components/FeriadoDialog'
import { useEliminarFeriado, useFeriados } from '@/features/contabilidad/hooks/useFeriados'
import { formatearFechaCorta } from '@/features/contabilidad/lib/fecha-contable'
import { ROLES_FERIADOS, esLocal, esModificable, mensajeErrorFeriados, rangoFeriado } from '@/features/contabilidad/lib/feriados'

const puedeGestionar = (roles: readonly string[] | undefined) =>
  !!roles?.some((rol) => (ROLES_FERIADOS as readonly string[]).includes(rol))

/** E4-05 · Feriados del año: CONTADOR, ADMIN o SUPERVISOR los ven y cambian los locales (desde la Matriz). Los nacionales, el administrador de plataforma */
export function FeriadosAnio({ fechaVigente }: { fechaVigente: string }) {
  const roles = useAuthStore((state) => state.user?.roles)
  if (!puedeGestionar(roles)) return null
  return <Feriados fechaVigente={fechaVigente} />
}

function Feriados({ fechaVigente }: { fechaVigente: string }) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const language = useLanguage()
  const esPlataforma = !!useAuthStore((state) => state.user?.administradorPlataforma)
  const [anio, setAnio] = useState(() => Number(fechaVigente.slice(0, 4)))
  const [enEdicion, setEnEdicion] = useState<FeriadoEnEdicion>(undefined)
  const [porEliminar, setPorEliminar] = useState<Feriado | null>(null)
  const [aviso, setAviso] = useState<MensajeContable | null>(null)
  const [errorEliminar, setErrorEliminar] = useState<ReturnType<typeof toApiError> | null>(null)
  const feriados = useFeriados(anio)
  const eliminar = useEliminarFeriado()
  const hayLocales = !!feriados.data?.some(esLocal)
  const ciudades = useCiudades(hayLocales ? 'ECU' : undefined)

  /** «Local: Quito», o solo «Local» mientras no se conoce la ciudad */
  const alcance = (feriado: Feriado) => {
    const ciudad = ciudades.data.find(({ idCiudad }) => idCiudad === feriado.idCiudad)
    return ciudad ? t('Local: {ciudad}', { ciudad: ciudad.nombre }) : t('Local')
  }

  const terminar = (mensaje: MensajeContable) => {
    setEnEdicion(undefined)
    setAviso(mensaje)
  }

  const confirmarEliminar = () => {
    if (!porEliminar) return
    const { idFeriado, nombre } = porEliminar
    const clave = esLocal(porEliminar) ? 'Eliminamos el feriado {nombre}.' : 'Eliminamos el feriado {nombre}. Sus días vuelven a ser hábiles.'
    setErrorEliminar(null)
    eliminar.mutate(idFeriado, {
      onSuccess: () => {
        setPorEliminar(null)
        setAviso({ clave, valores: { nombre } })
      },
      onError: (error) => {
        setPorEliminar(null)
        setErrorEliminar(toApiError(error))
      },
    })
  }

  const contenido = (() => {
    if (feriados.isError) {
      return (
        <Aviso tono="error">
          {mensajeErrorFeriados(toApiError(feriados.error), 'consulta', traducir)}
          <Button variant="outline" size="sm" onClick={() => feriados.refetch()} className="w-fit">
            {t("Reintentar")}</Button>
        </Aviso>
      )
    }
    if (feriados.isPending) return <Cargando texto={t("Consultando los feriados…")} />
    if (feriados.data.length === 0) return <p className="text-sm text-muted-foreground">{t("No hay feriados registrados en")} {anio}.</p>
    return (
      <ul className="divide-y divide-border rounded-xl border border-border">
        {feriados.data.map((feriado) => (
          <li key={feriado.idFeriado} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
            <div className="min-w-48 flex-1">
              <p className="font-medium text-heading">{feriado.nombre}</p>
              <p className="text-sm text-muted-foreground">
                {rangoFeriado(feriado, fecha => formatearFechaCorta(fecha, language))}
                {feriado.esTrasladado && feriado.fechaOriginal && <> · {t('trasladado del {fecha}', { fecha: formatearFechaCorta(feriado.fechaOriginal, language) })}</>}
                {feriado.motivoTraslado && ` (${feriado.motivoTraslado})`}
              </p>
            </div>
            {esLocal(feriado) && <Badge variant="outline">{alcance(feriado)}</Badge>}
            {esModificable(feriado, fechaVigente, esPlataforma) && (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setEnEdicion(feriado)} aria-label={t('Editar {nombre}', { nombre: feriado.nombre })}>
                  <Pencil />{t("Editar")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPorEliminar(feriado)}
                  aria-label={t('Eliminar {nombre}', { nombre: feriado.nombre })}
                  className="text-destructive"
                >
                  <Trash2 />{t("Eliminar")}
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    )
  })()

  return (
    <section aria-labelledby="feriados-titulo" className="rounded-3xl border border-border bg-card p-6 sm:p-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="feriados-titulo" className="text-lg font-semibold text-heading">{t('Feriados')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {esPlataforma
              ? t('Los nacionales rigen en todas las cooperativas y quitan sus días del calendario contable. Los locales rigen en las agencias de su ciudad.')
              : t('Los nacionales los registra el administrador de plataforma y quitan sus días del calendario contable. Los locales rigen en las agencias de su ciudad.')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => setAnio(anio - 1)} aria-label={t("Año anterior")}>
            <ChevronLeft />
          </Button>
          <span className="min-w-12 text-center font-semibold text-heading" aria-live="polite">{anio}</span>
          <Button variant="outline" size="icon" onClick={() => setAnio(anio + 1)} aria-label={t("Año siguiente")}>
            <ChevronRight />
          </Button>
          <Button onClick={() => setEnEdicion(null)} className="ml-2 font-semibold">
            <Plus />{t("Registrar feriado")}
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {aviso && <Aviso>{t(aviso.clave, aviso.valores)}</Aviso>}
        {errorEliminar && <Aviso tono="error">{mensajeErrorFeriados(errorEliminar, 'mantenimiento', traducir)}</Aviso>}
        {contenido}
      </div>

      <FeriadoDialog feriado={enEdicion} fechaVigente={fechaVigente} soloLocal={!esPlataforma} onCerrar={() => setEnEdicion(undefined)} onHecho={terminar} />
      <DialogoConfirmacion
        abierto={porEliminar !== null}
        onAbiertoChange={(abierto) => !abierto && setPorEliminar(null)}
        titulo={porEliminar ? t('Eliminar {nombre}', { nombre: porEliminar.nombre }) : ''}
        descripcion={
          porEliminar && esLocal(porEliminar)
            ? t('Sus días vuelven a ser hábiles en las agencias de esa ciudad. No se puede deshacer: si te equivocas, regístralo de nuevo.')
            : t('Sus días vuelven a ser hábiles en el calendario contable de todas las cooperativas. No se puede deshacer: si te equivocas, regístralo de nuevo.')
        }
        textoConfirmar={t('Eliminar')}
        destructiva
        procesando={eliminar.isPending}
        onConfirmar={confirmarEliminar}
      />
    </section>
  )
}
