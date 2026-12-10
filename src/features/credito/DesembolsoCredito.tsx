import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useAuthStore } from '@/features/auth'
import { apiClient, toApiError } from '@/shared/api'
import { Button, Input } from '@/shared/ui'

type Comprobante = {
  idCredito: number
  idTransaccion: number
  comprobante: string
  principal: string
  solca: string
  neto: string
}

type SolicitudPendiente = {
  idSolicitud: number
  numeroSolicitud: string
  idCliente: number
  nombreCliente: string
  producto: string
  montoAprobado: string
  tasaNominalAnual: string
  plazoMeses: number
  idCuentaDestino: number | null
}

type EstadoRequisito = 'CUMPLIDO' | 'FALTANTE' | 'PENDIENTE_VALIDACION'

type VistaDesembolso = SolicitudPendiente & {
  estadoSolicitud: string
  requisitos: { codigo: string; estado: EstadoRequisito }[]
  solca: string | null
  neto: string | null
  bloqueos: string[]
  puedeDesembolsar: boolean
  comprobante: Comprobante | null
}

const base = '/api/v1/creditos/solicitudes'
const limite = 25
const etiqueta = (codigo: string) => codigo.toLowerCase().replaceAll('_', ' ')
const nombresRequisito: Record<string, string> = {
  APROBACION_VIGENTE: 'Aprobación vigente',
  PAGARE_FIRMADO: 'Pagaré firmado',
  GARANTIA_CONSTITUIDA: 'Garantía constituida',
}
const tasa = new Intl.NumberFormat('es-EC', { style: 'percent', maximumFractionDigits: 4 })
const estadosRequisito = {
  CUMPLIDO: 'Cumplido',
  FALTANTE: 'Faltante',
  PENDIENTE_VALIDACION: 'Pendiente de validación',
}

function DatosDesembolso({ datos }: { datos: VistaDesembolso }) {
  return <>
    <h3 className="text-lg font-semibold">{datos.numeroSolicitud}</h3>
    <dl className="grid gap-3 sm:grid-cols-2">
      <div><dt>Cliente</dt><dd>{datos.nombreCliente}</dd></div>
      <div><dt>Producto</dt><dd>{datos.producto}</dd></div>
      <div><dt>Estado de la solicitud</dt><dd className="capitalize">{etiqueta(datos.estadoSolicitud)}</dd></div>
      <div><dt>Cuenta destino aprobada</dt><dd>{datos.idCuentaDestino ?? 'Sin cuenta asignada'}</dd></div>
      <div><dt>Monto aprobado</dt><dd>USD {datos.montoAprobado}</dd></div>
      <div><dt>Tasa nominal anual</dt><dd>{tasa.format(Number(datos.tasaNominalAnual))}</dd></div>
      <div><dt>Plazo</dt><dd>{datos.plazoMeses} meses</dd></div>
      <div><dt>SOLCA retenido</dt><dd>{datos.solca === null ? 'Sin calcular' : `USD ${datos.solca}`}</dd></div>
      <div><dt>Neto a acreditar</dt><dd>{datos.neto === null ? 'Sin calcular' : `USD ${datos.neto}`}</dd></div>
    </dl>
    {datos.requisitos.length > 0 && <div className="grid gap-1">
      <h4 className="font-semibold">Requisitos y documentación</h4>
      <dl className="grid gap-1">
        {datos.requisitos.map(({ codigo, estado }) => <div key={codigo} className="flex flex-wrap justify-between gap-2">
          <dt className="capitalize">{nombresRequisito[codigo] ?? etiqueta(codigo)}</dt><dd>{estadosRequisito[estado]}</dd>
        </div>)}
      </dl>
    </div>}
    {datos.bloqueos.length > 0 && <div role="status" className="grid gap-1">
      <p className="font-semibold">Esta solicitud no está lista para desembolsar</p>
      <ul className="list-disc pl-5">{datos.bloqueos.map(codigo =>
        <li key={codigo} className="capitalize">{nombresRequisito[codigo] ?? etiqueta(codigo)}</li>)}</ul>
    </div>}
  </>
}

export function DesembolsoCredito({ agencia }: { agencia: string }) {
  const usuario = useAuthStore(estado => estado.user?.idUsuario)
  const [pagina, cambiarPagina] = useState(1)
  const [seleccion, seleccionar] = useState<string>()
  const cache = useQueryClient()
  const alcance = ['creditos', 'desembolsos', usuario, agencia]
  const listado = useQuery({
    queryKey: [...alcance, 'pendientes', pagina],
    queryFn: async ({ signal }) => (await apiClient.get<SolicitudPendiente[]>(`${base}/desembolsos/pendientes`, {
      params: { pagina, limite }, signal,
    })).data,
    gcTime: 0,
    retry: false,
  })
  const vista = useQuery({
    queryKey: [...alcance, 'detalle', seleccion],
    queryFn: async ({ signal }) => (await apiClient.get<VistaDesembolso>(
      `${base}/${seleccion}/desembolso`, { signal },
    )).data,
    enabled: seleccion !== undefined,
    gcTime: 0,
    retry: false,
  })
  const actualizarVistas = () => {
    void cache.invalidateQueries({ queryKey: alcance })
  }
  const desembolso = useMutation({
    mutationFn: async (solicitud: string) => (
      await apiClient.post<Comprobante>(`${base}/${solicitud}/desembolso`)
    ).data,
    onSettled: actualizarVistas,
  })
  const reverso = useMutation({
    mutationFn: async (solicitud: string) => (
      await apiClient.post<{ idSolicitudAprobacion: number }>(`${base}/${solicitud}/desembolso/reverso`)
    ).data,
  })
  const recibo = desembolso.data ?? vista.data?.comprobante
  const ocupado = desembolso.isPending || reverso.isPending
  const puedeDesembolsar = vista.data?.puedeDesembolsar === true && vista.isSuccess && !vista.isFetching && !recibo && !ocupado
  const condiciones = [seleccion, vista.data?.idCuentaDestino, vista.data?.montoAprobado, vista.data?.solca, vista.data?.neto].join(':')

  function abrir(solicitud: string) {
    if (ocupado || !/^[1-9][0-9]{0,18}$/.test(solicitud)) return
    if (solicitud === seleccion) {
      void vista.refetch()
      return
    }
    desembolso.reset()
    reverso.reset()
    seleccionar(solicitud)
  }

  return <section aria-labelledby="desembolso-pendientes" className="grid gap-4">
    <h2 id="desembolso-pendientes" className="text-xl font-semibold">Solicitudes aprobadas pendientes de desembolso</h2>
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <div className="grid gap-3">
        {listado.isPending && <p role="status">Cargando solicitudes…</p>}
        {listado.isError && <p role="alert">{toApiError(listado.error).message}</p>}
        {listado.data?.length === 0 && <p>No hay solicitudes aprobadas en esta página.</p>}
        <ul className="grid gap-2">
          {listado.data?.map(solicitud => <li key={solicitud.idSolicitud}>
            <Button type="button" variant="outline"
              className="h-auto w-full justify-start whitespace-normal text-left"
              aria-pressed={seleccion === String(solicitud.idSolicitud)}
              disabled={ocupado || !Number.isSafeInteger(solicitud.idSolicitud)} onClick={() => abrir(String(solicitud.idSolicitud))}>
              <span className="grid gap-1">
                <span className="font-semibold">{solicitud.numeroSolicitud} · {solicitud.nombreCliente}</span>
                <span>{solicitud.producto} · USD {solicitud.montoAprobado} · {solicitud.plazoMeses} meses</span>
              </span>
            </Button>
          </li>)}
        </ul>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" disabled={ocupado || pagina === 1} onClick={() => cambiarPagina(pagina - 1)}>Anterior</Button>
          <p className="text-sm">Página {pagina}</p>
          <Button type="button" variant="outline" disabled={ocupado || listado.data?.length !== limite}
            onClick={() => cambiarPagina(pagina + 1)}>Siguiente</Button>
        </div>
        <form className="grid gap-2" onSubmit={evento => {
          evento.preventDefault()
          const solicitud = new FormData(evento.currentTarget).get('solicitud')
          if (typeof solicitud === 'string') abrir(solicitud)
        }}>
          <label htmlFor="desembolso-solicitud">Identificador de la solicitud</label>
          <Input id="desembolso-solicitud" name="solicitud" inputMode="numeric" pattern="[1-9][0-9]{0,18}" disabled={ocupado} required />
          <Button type="submit" variant="outline" className="w-fit" disabled={ocupado}>Consultar solicitud</Button>
        </form>
      </div>
      {seleccion && <div className="grid gap-4 rounded-md border border-border p-4">
        {vista.isPending && <p role="status">Consultando requisitos del desembolso…</p>}
        {vista.isError && <p role="alert">{toApiError(vista.error).message}</p>}
        {vista.data && <DatosDesembolso datos={vista.data} />}
        {vista.data?.puedeDesembolsar && !recibo && <form key={condiciones} className="grid gap-2" onSubmit={evento => {
          evento.preventDefault()
          if (puedeDesembolsar) desembolso.mutate(seleccion)
        }}>
          <label><input type="checkbox" required disabled={ocupado} /> Confirmo el desembolso en la cuenta destino aprobada.</label>
          <Button type="submit" disabled={!puedeDesembolsar}>
            {desembolso.isPending ? 'Procesando…' : 'Desembolsar'}
          </Button>
        </form>}
        {desembolso.isError && <p role="alert">{toApiError(desembolso.error).message}</p>}
        {recibo && <>
          <div role="status" className="grid gap-2">
            <h4 className="font-semibold">Desembolso confirmado</h4>
            <dl className="grid grid-cols-2 gap-2">
              <dt>Comprobante</dt><dd>{recibo.comprobante}</dd>
              <dt>Crédito</dt><dd>{recibo.idCredito}</dd>
              <dt>Transacción</dt><dd>{recibo.idTransaccion}</dd>
              <dt>Principal</dt><dd>USD {recibo.principal}</dd>
              <dt>SOLCA retenido</dt><dd>USD {recibo.solca}</dd>
              <dt>Neto acreditado</dt><dd>USD {recibo.neto}</dd>
            </dl>
          </div>
          {reverso.isSuccess
            ? <p role="status">Solicitud de aprobación {reverso.data.idSolicitudAprobacion}</p>
            : <form key={seleccion} className="grid gap-2" onSubmit={evento => {
              evento.preventDefault()
              if (!ocupado) reverso.mutate(seleccion)
            }}>
              <label><input type="checkbox" required disabled={ocupado} /> Confirmo que solicito el reverso de este desembolso.</label>
              <Button type="submit" disabled={ocupado}>Solicitar reverso</Button>
            </form>}
          {reverso.isError && <p role="alert">{toApiError(reverso.error).message}</p>}
        </>}
      </div>}
    </div>
  </section>
}
