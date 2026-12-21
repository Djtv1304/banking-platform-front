import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'

import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import { consultarCajasFisicas, crearCajaFisica, operacionSinConfirmar } from '@/features/caja/api/caja.api'
import type { CajaFisica } from '@/features/caja/api/caja.contract'
import { EncabezadoConsultaCaja, FiltroAgencia } from '@/features/caja/components/ConsultaCaja'
import { LimiteEfectivoDialog } from '@/features/caja/components/LimiteEfectivoDialog'
import { SelectCampo } from '@/features/caja/components/OperacionVentanilla'
import { CAJA_KEY, useCambiarEstadoCaja } from '@/features/caja/hooks/useCaja'
import { useAgenciasCaja, useContextoAgencias } from '@/features/caja/hooks/useAgenciasCaja'
import { formatearMonto } from '@/features/caja/lib/formato'
import { mensajeErrorCaja, mensajePermisoAdministrarCaja } from '@/features/caja/api/caja.api'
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

const importe = (valor: number | null | undefined, vacio: string, language: ReturnType<typeof useLanguage>) => valor == null ? vacio : formatearMonto(valor, language)

function EstadoCaja({ caja }: { caja: CajaFisica }) {
  const t = useTranslate()
  return <InsigniaEstado tono={caja.estado === true ? 'exito' : 'neutro'}>
    {caja.estado === true ? t("Activa") : caja.estado === false ? t("Inactiva") : t("Sin estado")}
  </InsigniaEstado>
}

function useAdministracionCaja() {
  const admin = useAuthStore(s => s.user?.roles.includes('ADMIN') ?? false)
  const editar = usePuedeFuncion('agencias.editar', admin)
  const contexto = useContextoAgencias()
  const sesion = contexto.data
  if (!admin || !editar || contexto.isError || !sesion?.agenciaEsMatriz || !sesion.idAgencia || sesion.requiereSeleccionAgencia) return null
  return sesion
}

function AltaCaja({ consultar }: { consultar: (agencia: string, codigo: string) => void }) {
  const t = useTranslate()
  const language = useLanguage()
  const sesion = useAdministracionCaja()
  const cliente = useQueryClient()
  const [abierto, abrir] = useState(false)
  const [idAgencia, elegir] = useState('')
  const [codigoCaja, cambiarCodigo] = useState('')
  const [estado, cambiarEstado] = useState(true)
  const [descripcion, describir] = useState('')
  const alta = useMutation({
    mutationFn: crearCajaFisica,
    retry: false,
    onSettled: () => cliente.invalidateQueries({ queryKey: CAJA_KEY }),
    onSuccess: () => {
      abrir(false)
    },
  })
  if (!sesion) return null
  const destinos = sesion.agenciasPermitidas.filter(a => a.estado === 'A' && /^\d{3}$/.test(a.idAgencia)
    && (sesion.alcanceGlobal || a.idAgencia === sesion.idAgencia))
  const descripcionEstado = descripcion.trim()
  const codigoValido = /^[A-Za-z0-9][A-Za-z0-9_-]{0,29}$/.test(codigoCaja)
  const descripcionValida = (estado || !!descripcionEstado) && Array.from(descripcionEstado).length <= 150
    && !Array.from(descripcion).some(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
  const incierta = alta.isError && operacionSinConfirmar(alta.error)
  const valido = !incierta && codigoValido && descripcionValida && destinos.some(a => a.idAgencia === idAgencia)
  if (!abierto) return <div className="grid gap-3">
    {alta.data && <Aviso>{t('Caja {codigo} creada en {agencia}. Requiere un límite aprobado antes de abrir jornada.', { codigo: alta.data.codigoCaja ?? t("Sin código"), agencia: alta.data.idAgencia ?? alta.variables?.idAgencia ?? "" })} <Link className="underline" to={`${RUTA}/${alta.data.idCajaFisica}?agencia=${alta.data.idAgencia}`}>{t("Ver caja y solicitar límite")}</Link></Aviso>}
    <Button className="w-fit" onClick={() => {
      alta.reset()
      elegir('')
      cambiarCodigo('')
      cambiarEstado(true)
      describir('')
      abrir(true)
    }}>{t("Nueva caja física")}</Button>
  </div>
  return <form className="grid gap-4 rounded-xl border bg-card p-5" onSubmit={event => {
    event.preventDefault()
    if (valido && !alta.isPending) alta.mutate({ idAgencia, codigoCaja, estado, ...(descripcionEstado ? { descripcionEstado } : {}) })
  }}>
    <h2 className="text-lg font-semibold">{t("Nueva caja física")}</h2>
    <p className="text-sm text-muted-foreground">{t("Para operar, la caja debe estar activa y contar con un límite de efectivo aprobado por otra persona.")}</p>
    <fieldset disabled={alta.isPending || incierta} className="grid min-w-0 gap-4 md:grid-cols-2">
      <div className="grid content-start gap-2"><Label htmlFor="alta-agencia">{t("Agencia destino")}</Label>
        <SelectCampo id="alta-agencia" value={idAgencia} onChange={e => elegir(e.target.value)}>
          <option value="">{destinos.length ? t("Selecciona una agencia") : t("Sin agencias activas autorizadas")}</option>
          {destinos.map(a => <option key={a.idAgencia} value={a.idAgencia}>{a.idAgencia} · {a.codigo}</option>)}
        </SelectCampo>
      </div>
      <div className="grid content-start gap-2"><Label htmlFor="alta-codigo">{t("Código de la nueva caja")}</Label>
        <Input id="alta-codigo" required value={codigoCaja} onChange={e => cambiarCodigo(e.target.value)} />
        <p className={codigoCaja && !codigoValido ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{t("Hasta 30 letras A-Z, números, guiones o guiones bajos. Empieza con letra o número.")}</p>
      </div>
      <div className="grid content-start gap-2"><Label htmlFor="alta-estado">{t("Estado inicial")}</Label>
        <SelectCampo id="alta-estado" value={String(estado)} onChange={e => cambiarEstado(e.target.value === 'true')}>
          <option value="true">{t("Activa")}</option><option value="false">{t("Inactiva")}</option>
        </SelectCampo>
      </div>
      <div className="grid content-start gap-2"><Label htmlFor="alta-motivo">{estado ? t("Descripción (opcional)") : t("Motivo de inactividad")}</Label>
        <Input id="alta-motivo" required={!estado} value={descripcion} onChange={e => describir(e.target.value)} />
        {!descripcionValida && <p className="text-sm text-destructive">{t("Escribe entre 1 y 150 caracteres sin caracteres de control.")}</p>}
      </div>
    </fieldset>
    {alta.isError && <ErrorApi error={alta.error} mensaje={mensajePermisoAdministrarCaja(alta.error, language) ?? mensajeErrorCaja(alta.error, 'crear la caja', 'No se pudo confirmar el alta. Consulta las cajas antes de repetirla.', language)} />}
    {incierta && <Button type="button" variant="outline" className="w-fit" onClick={() => {
      if (!alta.variables) return
      consultar(alta.variables.idAgencia, alta.variables.codigoCaja)
      abrir(false)
    }}>{t("Consultar caja en la agencia destino")}</Button>}
    <div className="flex flex-wrap gap-2">
      <Button disabled={!valido || alta.isPending} type="submit">{t("Crear caja")}</Button>
      <Button disabled={alta.isPending} variant="outline" type="button" onClick={() => abrir(false)}>{t("Cancelar")}</Button>
    </div>
  </form>
}

export function CajasFisicasPage() {
  const t = useTranslate()
  const language = useLanguage()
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
    { id: 'codigo', titulo: t("Código de caja"), celda: caja => caja.codigoCaja ?? t("Sin código") },
    { id: 'agencia', titulo: t("Agencia"), celda: caja => agencias.nombreAgencia(caja.idAgencia) },
    { id: 'estado', titulo: t("Estado"), celda: caja => <EstadoCaja caja={caja} /> },
    { id: 'limite', titulo: t("Límite máximo de efectivo"), derecha: true, celda: caja => importe(caja.limiteEfectivoCaja, t("Sin límite configurado"), language) },
    { id: 'detalle', titulo: t("Acciones"), derecha: true, celda: caja => <Button asChild variant="outline" size="sm"><Link to={`${RUTA}/${caja.idCajaFisica}?${busqueda}`}>{t("Ver detalle")}</Link></Button> },
  ]

  return <div className="flex w-full min-w-0 flex-col gap-8">
    <EncabezadoConsultaCaja titulo={t("Cajas físicas")} descripcion={t("Consulta cajas y límites de efectivo por agencia.")} />
    <AltaCaja consultar={(agencia, codigo) => {
      setCampos({ agencia, codigo, estado: '' })
      setBusqueda({ agencia, codigo })
    }} />
    <TablaPaginada etiqueta={t("Cajas físicas")} columnas={columnas}
      filas={cajas.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA)} claveFila={caja => caja.idCajaFisica}
      estado={{ cargando: consulta.isPending, error: consulta.error, reintentar: () => void consulta.refetch(), vacio: { titulo: t("No hay cajas para los filtros seleccionados") } }}
      paginacion={{ page: pagina, totalPaginas, resumen: cajas.length === 1 ? t("1 caja") : t("{cantidad} cajas", { cantidad: cajas.length }), ocupado: consulta.isFetching, onCambiar: cambiarPagina }}
      filtros={<form className="grid gap-4" onSubmit={evento => {
        evento.preventDefault()
        setBusqueda(Object.fromEntries(Object.entries(campos).filter(([, valor]) => valor.trim())), { replace: true })
      }}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <FiltroAgencia agencias={agencias} valor={campos.agencia} alCambiar={valor => setCampos(actual => ({ ...actual, agencia: valor }))} />
          <div className="grid gap-2"><Label htmlFor="caja-codigo">{t("Código de caja")}</Label><Input id="caja-codigo" className="h-10" value={campos.codigo} onChange={evento => setCampos(actual => ({ ...actual, codigo: evento.target.value }))} /></div>
          <div className="grid gap-2"><Label htmlFor="caja-estado">{t("Estado")}</Label><SelectCampo id="caja-estado" value={campos.estado} onChange={evento => setCampos(actual => ({ ...actual, estado: evento.target.value }))}><option value="">{t("Todos")}</option><option value="activa">{t("Activa")}</option><option value="inactiva">{t("Inactiva")}</option></SelectCampo></div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{t("Buscar")}</Button>
          <Button type="button" variant="outline" onClick={() => { setCampos({ agencia: '', codigo: '', estado: '' }); setBusqueda({}, { replace: true }) }}>{t("Limpiar filtros")}</Button>
        </div>
      </form>}
    />
  </div>
}

function CambiarEstadoCaja({ caja, agencia }: { caja: CajaFisica; agencia: string }) {
  const t = useTranslate()
  const language = useLanguage()
  const [abierto, setAbierto] = useState(false)
  const cambio = useCambiarEstadoCaja(caja.idCajaFisica)
  const activa = caja.estado === true
  const nombre = caja.codigoCaja ? t('Caja {codigo}', { codigo: caja.codigoCaja }) : t('la caja')
  const cerrar = (valor: boolean) => { setAbierto(valor); if (!valor) cambio.reset() }
  return <>
    <Button className="w-fit" variant={activa ? 'outline' : 'default'} onClick={() => setAbierto(true)}>{activa ? t("Desactivar caja") : t("Activar caja")}</Button>
    {cambio.isError && <ErrorApi error={cambio.error} mensaje={mensajePermisoAdministrarCaja(cambio.error, language) ?? mensajeErrorCaja(cambio.error, 'cambiar el estado de la caja', 'No se pudo confirmar el cambio de estado. Actualiza la caja antes de repetirlo.', language)} />}
    <DialogoConfirmacion
      abierto={abierto}
      onAbiertoChange={cerrar}
      titulo={activa ? t("Desactivar caja") : t("Activar caja")}
      descripcion={activa
        ? t("Desactivarás {nombre} de {agencia}: no podrá abrirse una jornada hasta reactivarla. Queda registrado en auditoría.", { nombre, agencia })
        : t("Activarás {nombre} de {agencia}. Si es una caja nueva, necesitará un límite aprobado antes de abrir jornada. Queda registrado en auditoría.", { nombre, agencia })}
      textoConfirmar={activa ? t("Desactivar") : t("Activar")}
      destructiva={activa}
      procesando={cambio.isPending}
      motivo={activa ? { obligatorio: true, ...MOTIVO_ESTADO_CAJA, etiqueta: t("Motivo de la desactivación") } : undefined}
      onConfirmar={motivo => cambio.mutateAsync({ activa: !activa, ...(motivo ? { motivo } : {}) }).then(() => cerrar(false), () => setAbierto(false))}
    />
  </>
}

export function DetalleCajaFisicaPage() {
  const t = useTranslate()
  const language = useLanguage()
  const { idCajaFisica } = useParams()
  const [busqueda] = useSearchParams()
  const agencias = useAgenciasCaja()
  const agencia = busqueda.get('agencia') ?? ''
  const consulta = useConsultaCajas(filtrosCajas(agencia, '', agencias.puedeConsultar(agencia)))
  const sesion = useAdministracionCaja()
  const [dialogo, setDialogo] = useState(false)
  const caja = consulta.data?.find(fila => String(fila.idCajaFisica) === idCajaFisica)
  const puedeSolicitar = sesion && caja?.idAgencia &&
    (agencias.alcanceGlobal || agencias.idAgencia === caja.idAgencia)

  return <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
    <Button asChild variant="ghost" className="-ml-2.5 w-fit text-muted-foreground"><Link to={`${RUTA}?${busqueda}`}><ArrowLeft aria-hidden /> {t("Volver a cajas físicas")}</Link></Button>
    {consulta.isPending && <Cargando texto={t("Consultando la caja…")} />}
    {consulta.isError && <ErrorApi error={consulta.error} reintentar={() => void consulta.refetch()} />}
    {consulta.isSuccess && !caja && <Aviso>{t("No se encontró la caja en las agencias autorizadas.")}</Aviso>}
    {caja && <>
      <EncabezadoConsultaCaja titulo={caja.codigoCaja ? t("Caja {codigo}", { codigo: caja.codigoCaja }) : t("Detalle de caja")} descripcion={agencias.nombreAgencia(caja.idAgencia)} />
      {caja.estado === false && <Aviso>{t("La caja está inactiva. Requiere activación para operar.")}</Aviso>}
      {(caja.limiteEfectivoCaja ?? 0) <= 0 && <Aviso>{t("Sin límite vigente. Las cajas nuevas requieren un límite aprobado antes de abrir jornada.")}</Aviso>}
      <section className="grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6" aria-label={t("Detalle de la caja")}>
        <dl className="grid gap-4 sm:grid-cols-3">
          <div><dt className="text-sm text-muted-foreground">{t("Estado")}</dt><dd><EstadoCaja caja={caja} /></dd></div>
          <div><dt className="text-sm text-muted-foreground">{t("Límite máximo vigente")}</dt><dd className="font-semibold tabular-nums">{importe(caja.limiteEfectivoCaja, t("Sin límite configurado"), language)}</dd></div>
          <div><dt className="text-sm text-muted-foreground">{t("Dotación mínima de apertura")}</dt><dd className="font-semibold tabular-nums">{importe(caja.montoMinimoApertura, caja.montoMinimoApertura === null ? t("No se exige") : t("Sin información disponible"), language)}</dd></div>
        </dl>
        {puedeSolicitar && <div className="flex flex-wrap gap-2"><Button className="w-fit" onClick={() => setDialogo(true)}>{t("Solicitar cambio de límite")}</Button><CambiarEstadoCaja caja={caja} agencia={agencias.nombreAgencia(caja.idAgencia)} /></div>}
      </section>
      {puedeSolicitar && dialogo && <LimiteEfectivoDialog caja={caja} agencia={agencias.nombreAgencia(caja.idAgencia)} alCerrar={() => setDialogo(false)} />}
    </>}
  </div>
}
