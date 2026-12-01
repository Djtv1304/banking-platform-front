import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { useAuthStore } from '@/features/auth'
import { DecisionCredito } from '@/features/credito/DecisionCredito'
import { apiClient } from '@/shared/api'
import { Button } from '@/shared/ui'

type Importe = `${number}`

type SolicitudRevision = {
  idSolicitud: number
  numeroSolicitud: string
  monto: Importe
  plazoMeses: number
}

type Expediente = {
  monto: Importe
  plazoMeses: number
  cuotaReferencial: Importe
  capacidadEvaluada: Importe | null
  nivelRequerido: number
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
const moneda = new Intl.NumberFormat('es-EC', { style: 'currency', currency: 'USD' })
const importe = (valor: Importe | null) => valor === null ? 'Sin dato' : moneda.format(valor)

export function BandejaRevisionCredito({ agencia }: { agencia: string }) {
  const autorizado = useAuthStore(estado => estado.user?.permisos.includes('cre-solicitar:aprobar'))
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
      <h2 id="revision-credito" className="text-xl font-semibold">Solicitudes para revisión</h2>
      {solicitudes.isPending && <p role="status">Cargando solicitudes...</p>}
      {solicitudes.isError && <p role="alert">No se pudo cargar la bandeja de revisión.</p>}
      {solicitudes.data?.length === 0 && <p>No hay solicitudes en esta página.</p>}
      <ul className="grid gap-2">
        {solicitudes.data?.map(solicitud =>
          <li key={solicitud.idSolicitud}>
            <Button variant="outline" aria-pressed={seleccion === solicitud.idSolicitud}
              onClick={() => seleccionar(solicitud.idSolicitud)}>
              {solicitud.numeroSolicitud} · {importe(solicitud.monto)} · {solicitud.plazoMeses} meses
            </Button>
          </li>,
        )}
      </ul>
      <div className="flex gap-2">
        <Button variant="outline" disabled={pagina === 1} onClick={() => moverPagina(pagina - 1)}>Anterior</Button>
        <Button variant="outline" disabled={solicitudes.data?.length !== 25} onClick={() => moverPagina(pagina + 1)}>Siguiente</Button>
      </div>
      {seleccion !== undefined && (
        <div className="grid gap-4 rounded-md border p-4">
          {expediente.isPending && <p role="status">Cargando expediente...</p>}
          {expediente.isError && <p role="alert">El expediente no está disponible.</p>}
          {expediente.data && <>
            <DatosExpediente datos={expediente.data} />
            {autorizado && <DecisionCredito key={seleccion} id={seleccion} />}
          </>}
        </div>
      )}
    </section>
  )
}

function DatosExpediente({ datos }: { datos: Expediente }) {
  return (
    <>
      <h3 className="font-semibold">Evaluación</h3>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt>Monto</dt><dd>{importe(datos.monto)}</dd></div>
        <div><dt>Plazo</dt><dd>{datos.plazoMeses} meses</dd></div>
        <div><dt>Cuota</dt><dd>{importe(datos.cuotaReferencial)}</dd></div>
        <div><dt>Capacidad evaluada</dt><dd>{importe(datos.capacidadEvaluada)}</dd></div>
        <div><dt>Nivel requerido</dt><dd>{datos.nivelRequerido}</dd></div>
      </dl>
      <h3 className="font-semibold">Situación financiera vinculada</h3>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt>Fecha de declaración</dt><dd>{datos.fechaDeclaracion ?? 'Sin dato'}</dd></div>
        <div><dt>Ingreso mensual</dt><dd>{importe(datos.ingresoMensual)}</dd></div>
        <div><dt>Gasto mensual</dt><dd>{importe(datos.gastoMensual)}</dd></div>
        <div><dt>Cuota de deuda externa</dt><dd>{importe(datos.cuotaDeudaExterna)}</dd></div>
      </dl>
      <h3 className="font-semibold">Buró vinculado</h3>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div><dt>Fecha del reporte</dt><dd>{datos.fechaReporte ?? 'Sin dato'}</dd></div>
        <div><dt>Puntaje</dt><dd>{datos.score ?? 'Sin dato'}</dd></div>
        <div><dt>Días en mora</dt><dd>{datos.diasMora ?? 'Sin dato'}</dd></div>
        <div><dt>Deuda en el sistema</dt><dd>{importe(datos.deudaSistema)}</dd></div>
      </dl>
      <h3 className="font-semibold">Garantes</h3>
      {datos.garantes.length === 0 && <p>Sin garantes vinculados.</p>}
      <ul>{datos.garantes.map(garante =>
        <li key={garante.idGarante}>Garante {garante.idGarante} · {garante.esExterno ? 'Externo' : 'Interno'} · {importe(garante.ingresoMensual)}</li>,
      )}</ul>
      <h3 className="font-semibold">Historial de la solicitud</h3>
      <ul>{datos.historial.map((cambio, posicion) =>
        <li key={cambio.fechaHora + '-' + posicion}>{cambio.fechaHora} · {cambio.estadoNuevo} {cambio.codigoMotivo}</li>,
      )}</ul>
    </>
  )
}
