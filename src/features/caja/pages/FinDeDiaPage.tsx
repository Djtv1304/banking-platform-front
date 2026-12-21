import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'

import { toApiError } from '@/shared/api'
import { cn } from '@/shared/lib'
import { Aviso, Button, Cargando, FechaInput, InsigniaEstado, Label } from '@/shared/ui'
import { hasAnyRole, obtenerContextoAgencias, useAuthStore } from '@/features/auth'
import { puedeVerHistorialAprobaciones } from '@/features/aprobaciones'
import { BOVEDA_ROLES } from '@/features/boveda'
import { useAgencias } from '@/features/catalogos'
import { mensajeErrorFinDeDia } from '@/features/caja/api/caja.api'
import type { PuntoFinDeDia } from '@/features/caja/api/caja.contract'
import { ErrorBloque } from '@/features/caja/components/Bloques'
import { EncabezadoBandeja } from '@/features/caja/components/EncabezadoBandeja'
import { useFinDeDia } from '@/features/caja/hooks/useCaja'
import { CAJA_ROLES } from '@/features/caja/lib/acceso'
import {
  estadoPunto,
  fechaConsulta,
  formatearDia,
  pendientesOcultos,
  resumenFinDeDia,
  rutaPendiente,
  textoPendiente,
  type AccesoPendientes,
} from '@/features/caja/lib/finDeDia'

const CAMPO = 'h-[52px] rounded-xl border border-border bg-field px-4 text-base text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:scheme-dark'

function Punto({ punto, acceso }: { punto: PuntoFinDeDia; acceso: AccesoPendientes }) {
  const language = useLanguage()
  const t = useTranslate()
  const estado = estadoPunto(punto.estado, language)
  const ocultos = pendientesOcultos(punto)
  const id = `fdd-${punto.codigo.toLowerCase()}`
  return (
    <li aria-labelledby={id} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 id={id} className="text-base font-semibold text-heading">
          {punto.nombre}
        </h3>
        <InsigniaEstado tono={estado.tono}>{estado.texto}</InsigniaEstado>
      </div>
      {punto.detalle && <p className="text-sm text-muted-foreground">{punto.detalle}</p>}
      {punto.pendientes.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {punto.pendientes.map((pendiente) => {
            const ruta = rutaPendiente(pendiente, acceso)
            const texto = textoPendiente(pendiente, language)
            return (
              <li key={`${pendiente.tipo}-${pendiente.id}`}>
                {ruta ? (
                  <Link to={ruta} className="font-medium text-primary underline-offset-4 hover:underline">
                    {texto}
                  </Link>
                ) : (
                  texto
                )}
              </li>
            )
          })}
          {ocultos > 0 && <li className="text-muted-foreground">{t("y {cantidad} más", { cantidad: ocultos })}</li>}
        </ul>
      )}
    </li>
  )
}

/**
 * E7-12 · Lo que le falta a la agencia para cerrar el día. Solo consulta: no cierra nada.
 */
export function FinDeDiaPage() {
  const language = useLanguage()
  const t = useTranslate()
  const roles = useAuthStore((s) => s.user?.roles) ?? []
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false })
  const agencias = useAgencias()
  const nombres = useMemo(() => new Map(agencias.data.map((a) => [a.idAgencia, `${a.idAgencia} · ${a.nombre}`])), [agencias.data])
  const nombreAgencia = (id: string) => nombres.get(id) ?? id

  const [elegida, setElegida] = useState<string | null>(null)
  const [borrador, setBorrador] = useState('')
  const [fecha, setFecha] = useState('')
  const [tocada, setTocada] = useState(false)

  const permitidas = contexto.data?.agenciasPermitidas ?? []
  const agenciaSesion = contexto.data?.idAgencia ?? null
  const idAgencia = elegida ?? agenciaSesion ?? permitidas[0]?.idAgencia ?? null
  const finDeDia = useFinDeDia(idAgencia, fecha)

  const cambiarFecha = (valor: string) => {
    setBorrador(valor)
    const consulta = fechaConsulta(valor)
    if (consulta !== null) setFecha(consulta)
  }
  const errorFecha = tocada && fechaConsulta(borrador) === null ? t("Ingresa una fecha completa.") : undefined

  const resultado = (() => {
    if (contexto.isPending) return <Cargando texto={t("Cargando tus agencias…")} />
    if (!idAgencia) return <Aviso>{t("No tienes una agencia asignada. Pide a tu supervisor que te asigne a una.")}</Aviso>
    if (finDeDia.isPending) return <Cargando texto={t("Revisando el fin de día…")} />
    if (finDeDia.isError) {
      // Una fecha fuera del calendario o una agencia ajena no se arreglan reintentando
      const { status } = toApiError(finDeDia.error)
      if (status !== null && status < 500) return <Aviso tono="error">{mensajeErrorFinDeDia(finDeDia.error, language)}</Aviso>
      return (
        <ErrorBloque
          error={finDeDia.error}
          que="consultar el fin de día de la agencia"
          mensaje={mensajeErrorFinDeDia(finDeDia.error, language)}
          cargando={finDeDia.isFetching}
          reintentar={() => void finDeDia.refetch()}
        />
      )
    }
    const { data } = finDeDia
    const resumen = resumenFinDeDia(data, language)
    const agenciaPropia = data.idAgencia === agenciaSesion
    const acceso: AccesoPendientes = {
      bandejaCierres: agenciaPropia && hasAnyRole(roles, CAJA_ROLES.confirmarCierre),
      bandejaDotaciones: agenciaPropia && hasAnyRole(roles, CAJA_ROLES.confirmarDotacion),
      bovedas: hasAnyRole(roles, BOVEDA_ROLES.acceso),
      solicitudesBoveda: hasAnyRole(roles, BOVEDA_ROLES.solicitudes),
      aprobaciones: puedeVerHistorialAprobaciones(roles),
    }
    return (
      <>
        <section aria-labelledby="fdd-resumen" className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border bg-card p-6">
          <div>
            <h2 id="fdd-resumen" className="text-lg font-semibold text-heading">
              {nombreAgencia(data.idAgencia)}
            </h2>
            <p className="text-sm text-muted-foreground">{formatearDia(data.fecha, language)}</p>
          </div>
          <InsigniaEstado tono={resumen.tono}>{resumen.texto}</InsigniaEstado>
        </section>
        <ol aria-label={t("Puntos del fin de día")} className="flex flex-col gap-4">
          {data.puntos.map((punto) => (
            <Punto key={punto.codigo} punto={punto} acceso={acceso} />
          ))}
        </ol>
      </>
    )
  })()

  return (
    <div className="flex flex-col gap-6">
      <EncabezadoBandeja titulo={t("Fin de día")} resultado={null} onActualizar={() => {}} />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-2.5">
          <FechaInput soloDigitos
            id="fdd-fecha"
            label={t("Fecha")}
            value={borrador}
            onChange={cambiarFecha}
            onBlur={() => setTocada(true)}
            inputClassName={CAMPO}
            invalid={!!errorFecha}
            errorId={errorFecha ? 'fdd-fecha-error' : undefined}
            accion={
              borrador !== '' && (
                <Button type="button" variant="outline" onClick={() => cambiarFecha('')} className="h-[52px] rounded-xl px-5 text-base">
                  {t("Día en curso")}
                </Button>
              )
            }
          />
          {errorFecha && (
            <p id="fdd-fecha-error" className="text-sm text-destructive">
              {errorFecha}
            </p>
          )}
        </div>
        {permitidas.length > 1 && idAgencia && (
          <div className="flex flex-col gap-2.5">
            <Label htmlFor="fdd-agencia" className="text-[15px] font-semibold text-heading">
              {t("Agencia")}
            </Label>
            <select id="fdd-agencia" className={cn(CAMPO, 'w-full')} value={idAgencia} onChange={(evento) => setElegida(evento.target.value)}>
              {permitidas.map((agencia) => (
                <option key={agencia.idAgencia} value={agencia.idAgencia}>
                  {nombreAgencia(agencia.idAgencia)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      {resultado}
    </div>
  )
}
