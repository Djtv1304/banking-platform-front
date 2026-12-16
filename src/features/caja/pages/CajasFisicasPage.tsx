import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'

import { useAuthStore } from '@/features/auth'
import { consultarCajasFisicas } from '@/features/caja/api/caja.api'
import type { CajaFisica } from '@/features/caja/api/caja.contract'
import { EncabezadoConsultaCaja, FiltroAgencia } from '@/features/caja/components/ConsultaCaja'
import { LimiteEfectivoDialog } from '@/features/caja/components/LimiteEfectivoDialog'
import { SelectCampo } from '@/features/caja/components/OperacionVentanilla'
import { CAJA_KEY, useCambiarEstadoCaja } from '@/features/caja/hooks/useCaja'
import { useAgenciasCaja } from '@/features/caja/hooks/useAgenciasCaja'
import { formatearMonto } from '@/features/caja/lib/formato'
import { mensajeErrorCaja } from '@/features/caja/api/caja.api'
import { MOTIVO_ESTADO_CAJA } from '@/features/caja/api/caja.contract'
import { Aviso, Button, Cargando, DialogoConfirmacion, ErrorApi, Input, InsigniaEstado, Label, TablaPaginada, type ColumnaTabla } from '@/shared/ui'

const RUTA = '/caja/cajas-fisicas'
const POR_PAGINA = 20

function filtrarCodigoCaja(cajas: readonly CajaFisica[], codigo: string) {
  const filtro = codigo.trim().toLocaleLowerCase('es')
  return cajas.filter(caja => !filtro || caja.codigoCaja?.toLocaleLowerCase('es').includes(filtro))
}

function filtrosCajas(agencia: string, estado: string, permitida: boolean) {
  return {
    idAgencia: permitida && /^\d{3}$/.test(agencia) ? agencia : undefined,
    activa: estado === 'activa' ? true : estado === 'inactiva' ? false : undefined,
  }
}

function useConsultaCajas(filtros: ReturnType<typeof filtrosCajas>) {
  const usuario = useAuthStore(s => s.user)
  return useQuery({
    queryKey: [...CAJA_KEY, 'consulta-cajas', usuario?.idUsuario, usuario?.idAgencia, filtros],
    queryFn: ({ signal }) => consultarCajasFisicas(filtros, signal),
    retry: false,
  })
}

const importe = (valor: number | null | undefined, vacio: string) => valor == null ? vacio : formatearMonto(valor)

function EstadoCaja({ caja }: { caja: CajaFisica }) {
  return <InsigniaEstado tono={caja.estado === true ? 'exito' : 'neutro'}>
    {caja.estado === true ? 'Activa' : caja.estado === false ? 'Inactiva' : 'Sin estado'}
  </InsigniaEstado>
}

export function CajasFisicasPage() {
  const agencias = useAgenciasCaja()
  const [busqueda, setBusqueda] = useSearchParams()
  const codigo = busqueda.get('codigo') ?? ''
  const agencia = busqueda.get('agencia') ?? ''
  const estado = busqueda.get('estado') ?? ''
  const [campos, setCampos] = useState({ codigo, agencia, estado })
  const page = Math.max(1, Math.floor(Number(busqueda.get('pagina'))) || 1)
  const consulta = useConsultaCajas(filtrosCajas(agencia, estado, agencias.puedeConsultar(agencia)))

  function cambiarPagina(valor: number) {
    const filtros = new URLSearchParams(busqueda)
    if (valor > 1) filtros.set('pagina', String(valor))
    else filtros.delete('pagina')
    setBusqueda(filtros, { replace: true })
  }

  const cajas = filtrarCodigoCaja(consulta.data ?? [], codigo)
  const totalPaginas = Math.max(1, Math.ceil(cajas.length / POR_PAGINA))
  const pagina = Math.min(page, totalPaginas)
  const columnas: ColumnaTabla<CajaFisica>[] = [
    { id: 'codigo', titulo: 'Código de caja', celda: caja => caja.codigoCaja ?? 'Sin código' },
    { id: 'agencia', titulo: 'Agencia', celda: caja => agencias.nombreAgencia(caja.idAgencia) },
    { id: 'estado', titulo: 'Estado', celda: caja => <EstadoCaja caja={caja} /> },
    { id: 'limite', titulo: 'Límite máximo de efectivo', derecha: true, celda: caja => importe(caja.limiteEfectivoCaja, 'Sin límite configurado') },
    { id: 'detalle', titulo: 'Acciones', derecha: true, celda: caja => <Button asChild variant="outline" size="sm"><Link to={`${RUTA}/${caja.idCajaFisica}?${busqueda}`}>Ver detalle</Link></Button> },
  ]

  return <div className="flex w-full min-w-0 flex-col gap-8">
    <EncabezadoConsultaCaja titulo="Cajas físicas" descripcion="Consulta cajas y límites de efectivo por agencia." />
    <TablaPaginada etiqueta="Cajas físicas" columnas={columnas}
      filas={cajas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA)} claveFila={caja => caja.idCajaFisica}
      estado={{ cargando: consulta.isPending, error: consulta.error, reintentar: () => void consulta.refetch(), vacio: { titulo: 'No hay cajas para los filtros seleccionados' } }}
      paginacion={{ page: pagina, totalPaginas, resumen: cajas.length === 1 ? '1 caja' : `${cajas.length} cajas`, ocupado: consulta.isFetching, onCambiar: cambiarPagina }}
      filtros={<form className="grid gap-4" onSubmit={evento => {
        evento.preventDefault()
        setBusqueda(Object.fromEntries(Object.entries(campos).filter(([, valor]) => valor.trim())), { replace: true })
      }}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FiltroAgencia agencias={agencias} valor={campos.agencia} alCambiar={valor => setCampos(actual => ({ ...actual, agencia: valor }))} />
          <div className="grid gap-2"><Label htmlFor="caja-codigo">Código de caja</Label><Input id="caja-codigo" className="h-10" value={campos.codigo} onChange={evento => setCampos(actual => ({ ...actual, codigo: evento.target.value }))} /></div>
          <div className="grid gap-2"><Label htmlFor="caja-estado">Estado</Label><SelectCampo id="caja-estado" value={campos.estado} onChange={evento => setCampos(actual => ({ ...actual, estado: evento.target.value }))}><option value="">Todos</option><option value="activa">Activa</option><option value="inactiva">Inactiva</option></SelectCampo></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit">Buscar</Button>
          <Button type="button" variant="outline" onClick={() => { setCampos({ agencia: '', codigo: '', estado: '' }); setBusqueda({}, { replace: true }) }}>Limpiar filtros</Button>
        </div>
      </form>}
    />
  </div>
}

function CambiarEstadoCaja({ caja, agencia }: { caja: CajaFisica; agencia: string }) {
  const [abierto, setAbierto] = useState(false)
  const cambio = useCambiarEstadoCaja(caja.idCajaFisica)
  const activa = caja.estado === true
  const nombre = caja.codigoCaja ? `la caja ${caja.codigoCaja}` : 'la caja'
  const cerrar = (valor: boolean) => { setAbierto(valor); if (!valor) cambio.reset() }
  return <>
    <Button className="w-fit" variant={activa ? 'outline' : 'default'} onClick={() => setAbierto(true)}>{activa ? 'Desactivar caja' : 'Activar caja'}</Button>
    {cambio.isError && <Aviso tono="error">{mensajeErrorCaja(cambio.error, 'cambiar el estado de la caja', true)}</Aviso>}
    <DialogoConfirmacion
      abierto={abierto}
      onAbiertoChange={cerrar}
      titulo={activa ? 'Desactivar caja' : 'Activar caja'}
      descripcion={activa
        ? `Desactivarás ${nombre} de ${agencia}: no podrá abrirse una jornada hasta reactivarla. Queda registrado en auditoría.`
        : `Activarás ${nombre} de ${agencia}: volverá a estar disponible para abrir jornadas. Queda registrado en auditoría.`}
      textoConfirmar={activa ? 'Desactivar' : 'Activar'}
      destructiva={activa}
      procesando={cambio.isPending}
      motivo={activa ? { obligatorio: true, ...MOTIVO_ESTADO_CAJA, etiqueta: 'Motivo de la desactivación' } : undefined}
      onConfirmar={motivo => cambio.mutateAsync({ activa: !activa, ...(motivo ? { motivo } : {}) }).then(() => cerrar(false), () => setAbierto(false))}
    />
  </>
}

export function DetalleCajaFisicaPage() {
  const { idCajaFisica } = useParams()
  const [busqueda] = useSearchParams()
  const agencias = useAgenciasCaja()
  const agencia = busqueda.get('agencia') ?? ''
  const consulta = useConsultaCajas(filtrosCajas(agencia, '', agencias.puedeConsultar(agencia)))
  const roles = useAuthStore(s => s.user?.roles)
  const [dialogo, setDialogo] = useState(false)
  const caja = consulta.data?.find(fila => String(fila.idCajaFisica) === idCajaFisica)
  const puedeSolicitar = roles?.includes('ADMIN') && caja?.idAgencia &&
    (agencias.alcanceGlobal || agencias.idAgencia === caja.idAgencia)

  return <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
    <Button asChild variant="ghost" className="-ml-2.5 w-fit text-muted-foreground"><Link to={`${RUTA}?${busqueda}`}><ArrowLeft aria-hidden /> Volver a cajas físicas</Link></Button>
    {consulta.isPending && <Cargando texto="Consultando la caja…" />}
    {consulta.isError && <ErrorApi error={consulta.error} reintentar={() => void consulta.refetch()} />}
    {consulta.isSuccess && !caja && <Aviso>No se encontró la caja en las agencias autorizadas.</Aviso>}
    {caja && <>
      <EncabezadoConsultaCaja titulo={caja.codigoCaja ? `Caja ${caja.codigoCaja}` : 'Detalle de caja'} descripcion={agencias.nombreAgencia(caja.idAgencia)} />
      <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6" aria-label="Detalle de la caja">
        <dl className="grid gap-4 sm:grid-cols-3">
          <div><dt className="text-sm text-muted-foreground">Estado</dt><dd><EstadoCaja caja={caja} /></dd></div>
          <div><dt className="text-sm text-muted-foreground">Límite máximo vigente</dt><dd className="font-semibold tabular-nums">{importe(caja.limiteEfectivoCaja, 'Sin límite configurado')}</dd></div>
          <div><dt className="text-sm text-muted-foreground">Dotación mínima de apertura</dt><dd className="font-semibold tabular-nums">{importe(caja.montoMinimoApertura, caja.montoMinimoApertura === null ? 'No se exige' : 'Sin información disponible')}</dd></div>
        </dl>
        {puedeSolicitar && <div className="flex flex-wrap gap-2"><Button className="w-fit" onClick={() => setDialogo(true)}>Solicitar cambio de límite</Button><CambiarEstadoCaja caja={caja} agencia={agencias.nombreAgencia(caja.idAgencia)} /></div>}
      </section>
      {puedeSolicitar && dialogo && <LimiteEfectivoDialog caja={caja} agencia={agencias.nombreAgencia(caja.idAgencia)} alCerrar={() => setDialogo(false)} />}
    </>}
  </div>
}
