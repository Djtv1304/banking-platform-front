import { estadoCredito } from '@/features/credito/presentacion'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'

import { useEncargosVigentes, useAuthStore } from '@/features/auth'
import { SECCION } from '@/features/credito/configuracion.campos'
import { DecisionCredito, type Resultado } from '@/features/credito/DecisionCredito'
import { ExigenciasAprobacion } from '@/features/credito/ExigenciasAprobacion'
import { useFechaCorta } from '@/features/credito/fechas'
import { DatoCredito, DetalleRevision, FilaRevision } from '@/features/credito/FilaRevision'
import { apiClient, toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, EstadoPantalla } from '@/shared/ui'

type Importe = `${number}`

type SolicitudRevision = {
  idSolicitud: number
  numeroSolicitud: string
  monto: Importe
  plazoMeses: number
  estado?: string
}

type DatosDelExpediente = {
  monto: Importe
  plazoMeses: number
  cuotaReferencial: Importe
  capacidadEvaluada: Importe | null
  nivelRequerido: number
  /** BPM-I01 · Ausentes en un backend anterior */
  aprobacionesRequeridas?: number
  ponderacionRequerida?: number
  organosRequeridos?: string[]
  motivos?: string[]
  /** PAR-I06 · Falso si el servidor rechazaría la decisión; ausente en un backend anterior */
  puedeDecidir?: boolean
  ingresoMensual: Importe | null
  gastoMensual: Importe | null
  cuotaDeudaExterna: Importe | null
  fechaDeclaracion: string | null
  score: number | null
  diasMora: number | null
  deudaSistema: Importe | null
  fechaReporte: string | null
  garantes: { idGarante: number; esExterno: boolean; ingresoMensual: Importe | null }[]
  historial: { fechaHora: string; estadoNuevo: string | null; codigoMotivo: string | null }[]
}

const base = '/api/v1/creditos/solicitudes'

export function BandejaRevisionCredito({ agencia }: { agencia: string }) {
  const moneda = new Intl.NumberFormat(LOCALES[useLanguage()], { style: "currency", currency: "USD" })
  const importe = (valor: Importe | null) => valor === null ? t("Sin dato") : moneda.format(valor)
  const t = useTranslate()
  const propio = useAuthStore(estado => estado.user?.permisos.includes('cre-solicitar:aprobar'))
  const { acciones: delegadas } = useEncargosVigentes()
  const autorizado = propio || delegadas.has('creditos.solicitud.resolver')
  const [pagina, cambiarPagina] = useState(1)
  const [seleccion, seleccionar] = useState<number>()
  const solicitudes = useQuery({
    queryKey: ['creditos', 'revision', agencia, pagina],
    queryFn: async ({ signal }) => (await apiClient.get<SolicitudRevision[]>(base, {
      params: { pagina, limite: 25 }, signal,
    })).data,
    gcTime: 0,
  })
  const expediente = useQuery({
    queryKey: ['creditos', 'expediente', agencia, seleccion],
    queryFn: async ({ signal }) => (await apiClient.get<DatosDelExpediente>(
      base + '/' + seleccion + '/expediente-aprobacion', { signal },
    )).data,
    enabled: seleccion !== undefined,
    gcTime: 0,
  })
  function moverPagina(nuevaPagina: number) {
    seleccionar(undefined)
    cambiarPagina(nuevaPagina)
  }

  const elegida = solicitudes.data?.find(s => s.idSolicitud === seleccion)
  return (
    <section aria-labelledby="revision-credito" className={SECCION}>
      <h2 id="revision-credito" className="text-xl font-semibold text-heading">{t("Solicitudes para revisión")}</h2>
      {solicitudes.isPending && <Cargando texto={t("Cargando solicitudes...")} />}
      {solicitudes.isError && <EstadoPantalla estado="error" titulo={t("No se pudo cargar la bandeja de revisión.")} error={solicitudes.error} reintentar={() => void solicitudes.refetch()} />}
      {solicitudes.data?.length === 0 && <EstadoPantalla estado="vacio" titulo={t("No hay solicitudes en esta página.")} descripcion={t("Aquí aparecen las solicitudes que esperan una decisión.")} />}
      <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        {!!solicitudes.data?.length && <ul className="grid gap-2">
          {solicitudes.data.map(solicitud => {
            // Quien reemplaza recibe además lo suyo; solo lo que está en revisión manual puede decidirse
            const propia = !propio && solicitud.estado !== undefined && solicitud.estado !== 'REVISION_MANUAL'
            return <FilaRevision key={solicitud.idSolicitud} titulo={solicitud.numeroSolicitud} disabled={propia}
              detalle={`${importe(solicitud.monto)} · ${solicitud.plazoMeses} ${t("meses")}`}
              estado={propia ? t("No está en revisión: no se decide aquí") : estadoCredito(t, solicitud.estado)}
              elegida={seleccion === solicitud.idSolicitud} abrir={() => seleccionar(solicitud.idSolicitud)} />
          })}
        </ul>}
        {seleccion !== undefined ? <DetalleRevision key={seleccion} etiqueta={elegida ? `${t("Solicitud")} ${elegida.numeroSolicitud}` : t("Solicitud")}>
          {elegida && <h3 className="text-xl font-bold break-words text-heading">{elegida.numeroSolicitud}</h3>}
          {expediente.isPending && <Cargando texto={t("Cargando expediente...")} />}
          {expediente.isError && <Aviso tono="error" error={expediente.error}>{!propio && toApiError(expediente.error).status === 404
            ? t("No puedes decidir esta solicitud: es tuya o ya no está en revisión.")
            : t("El expediente no está disponible.")}</Aviso>}
          {expediente.data && <Expediente id={seleccion} datos={expediente.data} autorizado={Boolean(autorizado)} />}
        </DetalleRevision> : !!solicitudes.data?.length && <p className="hidden rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground lg:block">{t("Elige una solicitud para ver su expediente.")}</p>}
      </div>
      {(pagina > 1 || solicitudes.data?.length === 25) && <div className="flex gap-2">
        <Button variant="outline" size="lg" className="px-4" disabled={pagina === 1} onClick={() => moverPagina(pagina - 1)}>{t("Anterior")}</Button>
        <Button variant="outline" size="lg" className="px-4" disabled={solicitudes.data?.length !== 25} onClick={() => moverPagina(pagina + 1)}>{t("Siguiente")}</Button>
      </div>}
    </section>
  )
}

function Expediente({ id, datos, autorizado }: { id: number; datos: DatosDelExpediente; autorizado: boolean }) {
  const t = useTranslate()
  const [resultado, decidir] = useState<Resultado>()
  return <>
    <ExigenciasAprobacion etiqueta={t("Aprobación requerida")} nivel={datos.nivelRequerido}
      firmas={resultado?.requeridos ?? datos.aprobacionesRequeridas}
      ponderacion={resultado?.ponderacionRequerida ?? datos.ponderacionRequerida}
      organos={resultado?.organosRequeridos ?? datos.organosRequeridos} motivos={resultado?.motivos ?? datos.motivos}
      reunido={resultado && { firmas: resultado.votos, ponderacion: resultado.ponderacion }} />
    <DatosExpediente datos={datos} />
    {autorizado && <DecisionCredito id={id} puedeDecidir={datos.puedeDecidir} resultado={resultado} alDecidir={decidir} />}
  </>
}

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <section className="grid gap-3"><h4 className="font-semibold text-heading">{titulo}</h4>{children}</section>
}
const DATOS = 'grid gap-4 sm:grid-cols-2 xl:grid-cols-4'

function DatosExpediente({ datos }: { datos: DatosDelExpediente }) {
  const t = useTranslate()
  const locale = LOCALES[useLanguage()]
  const corta = useFechaCorta()
  const moneda = new Intl.NumberFormat(locale, { style: "currency", currency: "USD" })
  const momento = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
  const importe = (valor: Importe | null) => valor === null ? t("Sin dato") : moneda.format(valor)
  const fecha = (valor: string | null) => valor ? corta(valor.slice(0, 10)) : t("Sin dato")
  return (
    <>
      <Bloque titulo={t("Evaluación")}><dl className={DATOS}>
        <DatoCredito titulo={t("Monto")}>{importe(datos.monto)}</DatoCredito>
        <DatoCredito titulo={t("Plazo")}>{datos.plazoMeses} {t("meses")}</DatoCredito>
        <DatoCredito titulo={t("Cuota")}>{importe(datos.cuotaReferencial)}</DatoCredito>
        <DatoCredito titulo={t("Capacidad evaluada")}>{importe(datos.capacidadEvaluada)}</DatoCredito>
      </dl></Bloque>
      <Bloque titulo={t("Situación financiera vinculada")}><dl className={DATOS}>
        <DatoCredito titulo={t("Fecha de declaración")}>{fecha(datos.fechaDeclaracion)}</DatoCredito>
        <DatoCredito titulo={t("Ingreso mensual")}>{importe(datos.ingresoMensual)}</DatoCredito>
        <DatoCredito titulo={t("Gasto mensual")}>{importe(datos.gastoMensual)}</DatoCredito>
        <DatoCredito titulo={t("Cuota de deuda externa")}>{importe(datos.cuotaDeudaExterna)}</DatoCredito>
      </dl></Bloque>
      <Bloque titulo={t("Buró vinculado")}><dl className={DATOS}>
        <DatoCredito titulo={t("Fecha del reporte")}>{fecha(datos.fechaReporte)}</DatoCredito>
        <DatoCredito titulo={t("Puntaje")}>{datos.score ?? t("Sin dato")}</DatoCredito>
        <DatoCredito titulo={t("Días en mora")}>{datos.diasMora ?? t("Sin dato")}</DatoCredito>
        <DatoCredito titulo={t("Deuda en el sistema")}>{importe(datos.deudaSistema)}</DatoCredito>
      </dl></Bloque>
      <Bloque titulo={t("Garantes")}>
        {datos.garantes.length === 0 ? <p className="text-sm text-muted-foreground">{t("Sin garantes vinculados.")}</p>
          : <ul className="grid gap-2">{datos.garantes.map(garante => <li key={garante.idGarante} className="flex flex-wrap justify-between gap-x-4 rounded-xl border border-border px-4 py-3 text-sm">
            <span className="font-medium text-heading">{t("Garante")} {garante.idGarante} · {garante.esExterno ? t("Externo") : t("Interno")}</span>
            <span className="text-muted-foreground tabular-nums">{t("Ingreso mensual")}: {importe(garante.ingresoMensual)}</span>
          </li>)}</ul>}
      </Bloque>
      {datos.historial.length > 0 && <Bloque titulo={t("Historial de la solicitud")}>
        <ol className="grid gap-4 border-l border-border pl-5">{datos.historial.map((cambio, posicion) => <li key={cambio.fechaHora + '-' + posicion} className="grid gap-1 text-sm">
          <span className="font-medium text-heading">{estadoCredito(t, cambio.estadoNuevo)}</span>
          <span className="break-words text-muted-foreground"><time dateTime={cambio.fechaHora}>{momento.format(new Date(cambio.fechaHora))}</time>{cambio.codigoMotivo && ` · ${cambio.codigoMotivo}`}</span>
        </li>)}</ol>
      </Bloque>}
    </>
  )
}
