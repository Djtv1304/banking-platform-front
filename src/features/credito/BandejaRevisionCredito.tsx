import { estadoCredito } from '@/features/credito/presentacion'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { useEncargosVigentes, useAuthStore } from '@/features/auth'
import { OrganosYMotivos } from '@/features/credito/NivelesAprobacion'
import { DecisionCredito } from '@/features/credito/DecisionCredito'
import { apiClient, toApiError } from '@/shared/api'
import { Button } from '@/shared/ui'

type Importe = `${number}`

type SolicitudRevision = {
  idSolicitud: number
  numeroSolicitud: string
  monto: Importe
  plazoMeses: number
  estado?: string
}

type Expediente = {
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
    queryFn: async ({ signal }) => (await apiClient.get<Expediente>(
      base + '/' + seleccion + '/expediente-aprobacion', { signal },
    )).data,
    enabled: seleccion !== undefined,
    gcTime: 0,
  })
  function moverPagina(nuevaPagina: number) {
    seleccionar(undefined)
    cambiarPagina(nuevaPagina)
  }

  return (
    <section aria-labelledby="revision-credito" className="grid gap-4">
      <h2 id="revision-credito" className="text-xl font-semibold">{t("Solicitudes para revisión")}</h2>
      {solicitudes.isPending && <p role="status">{t("Cargando solicitudes...")}</p>}
      {solicitudes.isError && <p role="alert">{t("No se pudo cargar la bandeja de revisión.")}</p>}
      {solicitudes.data?.length === 0 && <p>{t("No hay solicitudes en esta página.")}</p>}
      <ul className="grid gap-2">
        {solicitudes.data?.map(solicitud => {
          // Quien reemplaza recibe además lo suyo; solo lo que está en revisión manual puede decidirse
          const propia = !propio && solicitud.estado !== undefined && solicitud.estado !== 'REVISION_MANUAL'
          return <li key={solicitud.idSolicitud}>
            <Button variant="outline" aria-pressed={seleccion === solicitud.idSolicitud} disabled={propia}
              onClick={() => seleccionar(solicitud.idSolicitud)}>
              {solicitud.numeroSolicitud} · {importe(solicitud.monto)} · {solicitud.plazoMeses} {t("meses")}
              {propia && <> · {t("No está en revisión: no se decide aquí")}</>}
            </Button>
          </li>
        })}
      </ul>
      <div className="flex gap-2">
        <Button variant="outline" disabled={pagina === 1} onClick={() => moverPagina(pagina - 1)}>{t("Anterior")}</Button>
        <Button variant="outline" disabled={solicitudes.data?.length !== 25} onClick={() => moverPagina(pagina + 1)}>{t("Siguiente")}</Button>
      </div>
      {seleccion !== undefined && (
        <div className="grid gap-4 rounded-md border p-4">
          {expediente.isPending && <p role="status">{t("Cargando expediente...")}</p>}
          {expediente.isError && <p role="alert">{!propio && toApiError(expediente.error).status === 404
            ? t("No puedes decidir esta solicitud: es tuya o ya no está en revisión.")
            : t("El expediente no está disponible.")}</p>}
          {expediente.data && <>
            <DatosExpediente datos={expediente.data} />
            {autorizado && <DecisionCredito key={seleccion} id={seleccion} puedeDecidir={expediente.data.puedeDecidir} />}
          </>}
        </div>
      )}
    </section>
  )
}

function DatosExpediente({ datos }: { datos: Expediente }) {
  const moneda = new Intl.NumberFormat(LOCALES[useLanguage()], { style: "currency", currency: "USD" })
  const importe = (valor: Importe | null) => valor === null ? t("Sin dato") : moneda.format(valor)
  const t = useTranslate()
  return (
    <>
      <h3 className="font-semibold">{t("Evaluación")}</h3>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt>{t("Monto")}</dt><dd>{importe(datos.monto)}</dd></div>
        <div><dt>{t("Plazo")}</dt><dd>{datos.plazoMeses} {t("meses")}</dd></div>
        <div><dt>{t("Cuota")}</dt><dd>{importe(datos.cuotaReferencial)}</dd></div>
        <div><dt>{t("Capacidad evaluada")}</dt><dd>{importe(datos.capacidadEvaluada)}</dd></div>
        <div><dt>{t("Nivel requerido")}</dt><dd>{datos.nivelRequerido}</dd></div>
        {datos.aprobacionesRequeridas != null && <div><dt>{t("Firmas conjuntas requeridas")}</dt><dd>{datos.aprobacionesRequeridas}</dd></div>}
        {datos.ponderacionRequerida != null && <div><dt>{t("Ponderación requerida")}</dt><dd>{datos.ponderacionRequerida}</dd></div>}
        <OrganosYMotivos organos={datos.organosRequeridos} motivos={datos.motivos} />
      </dl>
      <h3 className="font-semibold">{t("Situación financiera vinculada")}</h3>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt>{t("Fecha de declaración")}</dt><dd>{datos.fechaDeclaracion ?? t("Sin dato")}</dd></div>
        <div><dt>{t("Ingreso mensual")}</dt><dd>{importe(datos.ingresoMensual)}</dd></div>
        <div><dt>{t("Gasto mensual")}</dt><dd>{importe(datos.gastoMensual)}</dd></div>
        <div><dt>{t("Cuota de deuda externa")}</dt><dd>{importe(datos.cuotaDeudaExterna)}</dd></div>
      </dl>
      <h3 className="font-semibold">{t("Buró vinculado")}</h3>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt>{t("Fecha del reporte")}</dt><dd>{datos.fechaReporte ?? t("Sin dato")}</dd></div>
        <div><dt>{t("Puntaje")}</dt><dd>{datos.score ?? t("Sin dato")}</dd></div>
        <div><dt>{t("Días en mora")}</dt><dd>{datos.diasMora ?? t("Sin dato")}</dd></div>
        <div><dt>{t("Deuda en el sistema")}</dt><dd>{importe(datos.deudaSistema)}</dd></div>
      </dl>
      <h3 className="font-semibold">{t("Garantes")}</h3>
      {datos.garantes.length === 0 && <p>{t("Sin garantes vinculados.")}</p>}
      <ul>{datos.garantes.map(garante =>
        <li key={garante.idGarante}>{t("Garante")} {garante.idGarante} · {garante.esExterno ? t("Externo") : t("Interno")} · {importe(garante.ingresoMensual)}</li>,
      )}</ul>
      <h3 className="font-semibold">{t("Historial de la solicitud")}</h3>
      <ul>{datos.historial.map((cambio, posicion) =>
        <li key={cambio.fechaHora + '-' + posicion}>{cambio.fechaHora} · {estadoCredito(t, cambio.estadoNuevo)} {cambio.codigoMotivo}</li>,
      )}</ul>
    </>
  )
}
