import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useAuthStore } from '@/features/auth'
import { toApiError } from '@/shared/api'
import { Aviso, AvisoRequiereAprobacion, LineaDeTiempo, Button, Checkbox, Cargando, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, ErrorApi } from '@/shared/ui'
import { BASE_HISTORIAL_AUDITORIA, cancelarValor, consultarParametro, programarEnAlcance, type ResultadoDestino } from '@/features/parametros/api/parametros.api'
import { entradaSchema, type Parametro, type ValorParametro } from '@/features/parametros/api/parametros.contract'
import { hoyEcuador, validarValor } from '@/features/parametros/lib/validacion'
import { ExportarCsvButton } from '@/features/organizacion/components/ExportarCsvButton'
import { useAgenciasParametro } from '@/features/parametros/hooks/useAgenciasParametro'
import { agenciaConsultada, MODOS_ALCANCE, destinosAlcance, etiquetaAlcance, type AgenciaOpcion, type ModoAlcance } from '@/features/parametros/lib/alcance'

export function ParametroDetallePage({ auditoria = false }: { auditoria?: boolean }) {
  const { clave = '' } = useParams()
  const [search] = useSearchParams()
  const navegar = useNavigate()
  const usuario = useAuthStore(s => s.user)
  const agencia = agenciaConsultada(search, usuario?.idAgencia)
  const cliente = useQueryClient()
  const [formulario, setFormulario] = useState(false)
  const [cancelar, setCancelar] = useState<ValorParametro | null>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [resultados, setResultados] = useState<ResultadoDestino[] | null>(null)
  const { agencias, alcanceGlobal } = useAgenciasParametro()
  const parametro = useQuery({ queryKey: ['parametros', usuario?.idUsuario, usuario?.idAgencia, clave, agencia, auditoria], queryFn: ({ signal }) => consultarParametro(clave, agencia, signal, auditoria) })
  const refrescar = () => cliente.invalidateQueries({ queryKey: ['parametros'] })
  const cancelacion = useMutation({
    mutationFn: (valor: ValorParametro) => cancelarValor(clave, valor.idParametroValor, valor.idAgencia),
    onSuccess: resultado => {
      setCancelar(null)
      if (resultado.tipo === 'pendiente') {
        void navegar(`/aprobaciones/${resultado.idSolicitud}`)
        return
      }
      setMensaje('Programación cancelada. Se conserva la continuidad del valor anterior.')
      void refrescar()
    },
  })
  if (parametro.isPending) return <Cargando texto="Cargando parámetro…" />
  if (parametro.isError) return <ErrorApi error={parametro.error} />
  const p = parametro.data
  const puedeEditar = !auditoria && p.puedeEditar && p.estado === 'A'
  const errorCancelacion = cancelacion.isError ? toApiError(cancelacion.error) : null
  const haySolicitud = errorCancelacion?.code === 'SOLICITUD_YA_PENDIENTE'
  return <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
    <Button asChild variant="ghost" className="-ml-2.5 w-fit text-muted-foreground"><Link to={`${auditoria ? '/organizacion/historial-parametros' : '/parametros'}?idAgencia=${encodeURIComponent(agencia ?? '')}`}><ArrowLeft aria-hidden /> Volver a parámetros</Link></Button>
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-muted-foreground">{p.modulo}</p><h1 className="text-3xl font-bold text-heading">{p.descripcion}</h1><p className="mt-2 text-muted-foreground">{p.clave}</p></div><Button variant="outline" disabled={parametro.isFetching} onClick={() => { setResultados(null); void parametro.refetch() }}>Actualizar</Button>{puedeEditar && <Button onClick={() => { setMensaje(null); setResultados(null); setFormulario(true) }}>Programar valor</Button>}</header>
    {mensaje && <Aviso>{mensaje}</Aviso>}
    {resultados && <ResumenResultados resultados={resultados} agencias={agencias} />}
    <div className="self-end"><ExportarCsvButton ruta={`${auditoria ? BASE_HISTORIAL_AUDITORIA : '/api/v1/parametros'}/${encodeURIComponent(clave)}`} parametros={agencia ? { idAgencia: agencia } : {}} archivo="parametros-historial.csv" etiqueta="Exportar historial CSV" /></div>
    <section className="grid gap-4 rounded-3xl border border-border bg-card p-6 sm:grid-cols-3" aria-label="Definicion"><div><p className="text-sm text-muted-foreground">Tipo y unidad</p><p>{p.tipoDato} {p.unidad ?? ''}</p></div><div><p className="text-sm text-muted-foreground">Rango permitido</p><p>{p.minimo ?? 'Sin minimo'} / {p.maximo ?? 'Sin maximo'}</p></div><div><p className="text-sm text-muted-foreground">Alcance consultado</p><p>{p.agenciaConsultada ? `${etiquetaAlcance(p.agenciaConsultada, agencias)}; incluye respaldo global` : 'Global'}</p><p className="text-xs text-muted-foreground">{p.admiteAgencia ? 'Admite valores por agencia' : 'Solo valores globales'}</p></div></section>
    <section className="rounded-3xl border border-border bg-card p-6"><h2 className="mb-3 text-xl font-semibold">Valor vigente</h2>{p.valorActual ? <><p className="break-words text-3xl font-semibold">{p.valorActual.valor} {p.unidad}</p><p className="mt-2 text-sm text-muted-foreground">Desde {p.valorActual.vigenciaDesde} · Aplica a: <strong>{etiquetaAlcance(p.valorActual.idAgencia, agencias)}</strong>{p.agenciaConsultada && !p.valorActual.idAgencia ? ' (la agencia consultada hereda el valor global)' : ''}</p></> : <Aviso>No existe un valor vigente para este alcance.</Aviso>}</section>
    {p.admiteAgencia && alcanceGlobal && agencias.length > 0 && <CoberturaAgencias clave={clave} auditoria={auditoria} agencias={agencias} agenciaActual={p.agenciaConsultada} />}
    <section className="rounded-3xl border border-border bg-card p-6"><h2 className="mb-4 text-xl font-semibold">Próximos valores</h2>{p.valoresProgramados.length === 0 ? <p className="text-muted-foreground">Sin valores programados aprobados.</p> : <ul className="space-y-3">{p.valoresProgramados.map(v => <li key={v.idParametroValor} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-4"><div><strong className="break-words">{v.valor}</strong><p className="text-sm text-muted-foreground">Desde {v.vigenciaDesde} · {etiquetaAlcance(v.idAgencia, agencias)}</p></div>{puedeEditar && v.vigenciaDesde > hoyEcuador() && <Button variant="outline" onClick={() => { cancelacion.reset(); setCancelar(v) }}>Cancelar programación</Button>}</li>)}</ul>}</section>
    <section className="rounded-3xl border border-border bg-card p-6"><h2 className="mb-4 text-xl font-semibold">Historial</h2><p className="mb-5 text-sm text-muted-foreground">Los valores historicos son de solo lectura. Una correccion registra un valor nuevo desde hoy.</p>{p.historial.length === 0 ? <p>Sin historial.</p> : <LineaDeTiempo etiqueta="Historial del parametro" eventos={p.historial.map(v => ({ clave: String(v.idParametroValor), etiqueta: `${v.valor} - ${v.estado === 'C' ? 'Cancelado' : v.vigenciaDesde > p.fechaConsulta ? 'Programado' : v.vigenciaHasta && v.vigenciaHasta < p.fechaConsulta ? 'Historico' : 'Vigente'}`, fecha: v.fechaCreacion, responsable: v.responsable, comentario: `Vigencia desde ${v.vigenciaDesde} hasta ${v.vigenciaHasta ?? 'sin fecha final'}. ${etiquetaAlcance(v.idAgencia, agencias)}.` }))} />}</section>
    {formulario && <ValorForm parametro={p} agencias={agencias} alcanceGlobal={alcanceGlobal} alCerrar={() => setFormulario(false)} alGuardar={r => { setFormulario(false); setResultados(r); void refrescar() }} />}
    <Dialog open={cancelar !== null} onOpenChange={abierto => { if (!abierto && !cancelacion.isPending) setCancelar(null) }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{p.esSensible ? 'Solicitar cancelación del valor futuro' : 'Cancelar valor futuro'}</DialogTitle>
          <DialogDescription>{p.esSensible
            ? 'La solicitud debe ser aprobada por otra persona'
            : <>Se cancelará el valor {p.tipoDato === 'Booleano' ? (cancelar?.valor === 'true' ? 'Activado' : 'Desactivado') : cancelar?.valor} programado desde {cancelar?.vigenciaDesde}.</>}</DialogDescription>
        </DialogHeader>
        {haySolicitud ? <Aviso tono="error">Ya existe una solicitud pendiente para este parámetro y alcance.<Button asChild variant="outline" size="sm" className="w-fit"><Link to="/aprobaciones">Ir a aprobaciones</Link></Button></Aviso>
          : errorCancelacion && <ErrorApi error={errorCancelacion} />}
        <DialogFooter>
          <Button variant="outline" disabled={cancelacion.isPending} onClick={() => setCancelar(null)}>Volver</Button>
          <Button variant={p.esSensible ? 'default' : 'destructive'} disabled={cancelacion.isPending || !cancelar || haySolicitud} onClick={() => cancelar && cancelacion.mutate(cancelar)}>
            {cancelacion.isPending ? 'Procesando…' : p.esSensible ? 'Enviar cancelación a aprobación' : 'Confirmar cancelación'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
}

const valorFormSchema = entradaSchema.omit({ idAgencia: true })
interface FormValor { valor: string; vigenciaDesde: string }

function ValorForm({ parametro: p, agencias, alcanceGlobal, alCerrar, alGuardar }: { parametro: Parametro; agencias: AgenciaOpcion[]; alcanceGlobal: boolean; alCerrar: () => void; alGuardar: (resultados: ResultadoDestino[]) => void }) {
  const form = useForm<FormValor>({ resolver: zodResolver(valorFormSchema), defaultValues: { valor: '', vigenciaDesde: hoyEcuador() } })
  const inicial = p.admiteAgencia && p.agenciaConsultada !== null && agencias.some(a => a.idAgencia === p.agenciaConsultada) ? p.agenciaConsultada : null
  const [modo, setModo] = useState<ModoAlcance>(inicial ? 'una' : 'global')
  const [seleccion, setSeleccion] = useState<string[]>(inicial ? [inicial] : [])
  const [errorAlcance, setErrorAlcance] = useState<string | null>(null)
  const [fallidos, setFallidos] = useState<ResultadoDestino[] | null>(null)
  const hayMatriz = agencias.some(a => a.esMatriz)
  const modos = MODOS_ALCANCE.filter(m => m.modo === 'global' || (p.admiteAgencia && agencias.length > 0 && (m.modo !== 'matriz' || hayMatriz) && (m.modo !== 'varias' || agencias.length > 1)))
  const calculo = destinosAlcance(modo, seleccion, agencias)
  const destinos = 'destinos' in calculo ? calculo.destinos : []
  const mutacion = useMutation({
    mutationFn: ({ entrada, destinos }: { entrada: FormValor; destinos: (string | null)[] }) => programarEnAlcance(p.clave, entrada.valor, entrada.vigenciaDesde, destinos),
    onSuccess: r => { if (r.every(x => x.tipo === 'error')) setFallidos(r); else alGuardar(r) },
  })
  const cambiarModo = (m: ModoAlcance) => { setModo(m); setErrorAlcance(null); setSeleccion(s => m === 'una' ? s.slice(0, 1) : m === 'varias' ? s : []) }
  const alternar = (id: string, marcado: boolean) => { setErrorAlcance(null); setSeleccion(s => marcado ? [...s, id] : s.filter(x => x !== id)) }
  const enviar = form.handleSubmit(entrada => {
    if (entrada.vigenciaDesde < p.fechaConsulta) { form.setError('vigenciaDesde', { message: 'La fecha no puede ser anterior a hoy.' }); return }
    const error = validarValor(p, { ...entrada, idAgencia: null }, p.fechaConsulta)
    if (error) { form.setError('valor', { message: error }); return }
    if ('error' in calculo) { setErrorAlcance(calculo.error); return }
    setFallidos(null)
    mutacion.mutate({ entrada, destinos: calculo.destinos })
  })
  return <Dialog open onOpenChange={abierto => { if (!abierto && !mutacion.isPending) alCerrar() }}><DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto"><DialogHeader><DialogTitle>Programar valor</DialogTitle><DialogDescription>{p.descripcion}</DialogDescription></DialogHeader><form noValidate onSubmit={enviar} className="space-y-5">
    {p.esSensible && <Aviso>La solicitud debe ser aprobada por otra persona</Aviso>}
    <label className="flex flex-col gap-2 text-sm">Valor{p.tipoDato === 'Booleano' ? <select className="rounded-lg border border-border bg-field p-3" {...form.register('valor')}><option value="">Selecciona</option><option value="true">Sí</option><option value="false">No</option></select> : <Input autoFocus type={p.tipoDato === 'Hora' ? 'time' : 'text'} maxLength={500} aria-invalid={!!form.formState.errors.valor} {...form.register('valor')} />}<span className="text-xs text-muted-foreground">{p.minimo !== null || p.maximo !== null ? `Rango: ${p.minimo ?? 'sin mínimo'} a ${p.maximo ?? 'sin máximo'}.` : ''}{p.tipoDato === 'Lista' ? ' Lista JSON de textos.' : ''}</span>{form.formState.errors.valor && <span role="alert" className="text-destructive">{form.formState.errors.valor.message}</span>}</label>
    <label className="flex flex-col gap-2 text-sm">Fecha de inicio<Input type="date" min={hoyEcuador()} {...form.register('vigenciaDesde')} aria-invalid={!!form.formState.errors.vigenciaDesde} />{form.formState.errors.vigenciaDesde && <span role="alert">Ingresa una fecha válida a partir de hoy.</span>}</label>
    <fieldset className="space-y-3 text-sm">
      <legend className="mb-2 font-medium">Aplicar a</legend>
      {!p.admiteAgencia && <p className="text-xs text-muted-foreground">Este parámetro solo admite valores globales.</p>}
      {p.admiteAgencia && !alcanceGlobal && <p className="text-xs text-muted-foreground">Solo puedes programar valores para tus agencias asignadas.</p>}
      <div className="grid gap-2 sm:grid-cols-2">{modos.map(m => <label key={m.modo} className="flex cursor-pointer items-start gap-2 rounded-lg border border-border p-3 has-[:checked]:border-primary"><input type="radio" name="modoAlcance" className="mt-1" checked={modo === m.modo} onChange={() => cambiarModo(m.modo)} /><span><span className="block font-medium">{m.etiqueta}</span><span className="text-xs text-muted-foreground">{m.ayuda}</span></span></label>)}</div>
      {modo === 'una' && <label className="flex flex-col gap-2">Agencia<select className="rounded-lg border border-border bg-field p-3" value={seleccion[0] ?? ''} onChange={e => { setErrorAlcance(null); setSeleccion(e.target.value ? [e.target.value] : []) }}><option value="">Seleccione</option>{agencias.map(a => <option key={a.idAgencia} value={a.idAgencia}>{etiquetaAlcance(a.idAgencia, agencias)}</option>)}</select></label>}
      {modo === 'varias' && <div className="space-y-2"><div className="flex gap-3 text-xs"><button type="button" className="text-primary underline" onClick={() => { setErrorAlcance(null); setSeleccion(agencias.map(a => a.idAgencia)) }}>Seleccionar todas</button><button type="button" className="text-primary underline" onClick={() => setSeleccion([])}>Limpiar</button></div><ul className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-border p-3">{agencias.map(a => <li key={a.idAgencia}><label className="flex items-center gap-2"><Checkbox aria-label={etiquetaAlcance(a.idAgencia, agencias)} checked={seleccion.includes(a.idAgencia)} onCheckedChange={c => alternar(a.idAgencia, c === true)} />{etiquetaAlcance(a.idAgencia, agencias)}</label></li>)}</ul></div>}
      {modo === 'matriz' && destinos.length > 0 && <p className="text-xs text-muted-foreground">Agencia seleccionada: {destinos.map(d => etiquetaAlcance(d, agencias)).join(', ')}.</p>}
      {modo === 'varias' && destinos.length > 0 && <p className="text-xs text-muted-foreground">Agencias seleccionadas: {destinos.length}.</p>}
      {errorAlcance && <span role="alert" className="text-destructive">{errorAlcance}</span>}
    </fieldset>
    {fallidos && <div className="space-y-2">{fallidos.map(f => f.tipo === 'error' && <div key={f.idAgencia ?? 'global'}><p className="text-xs font-medium">{etiquetaAlcance(f.idAgencia, agencias)}</p><ErrorApi error={f.error} /></div>)}</div>}
    <DialogFooter><Button type="button" variant="outline" disabled={mutacion.isPending} onClick={alCerrar}>Volver</Button><Button type="submit" disabled={mutacion.isPending}>{mutacion.isPending ? 'Guardando…' : p.esSensible ? 'Enviar a aprobación' : 'Guardar valor'}</Button></DialogFooter>
  </form></DialogContent></Dialog>
}

function ResumenResultados({ resultados, agencias }: { resultados: ResultadoDestino[]; agencias: AgenciaOpcion[] }) {
  const registrados = resultados.filter(r => r.tipo === 'registrado')
  return <div className="space-y-3">
    {registrados.length > 0 && <Aviso>Valor registrado correctamente en: {registrados.map(r => etiquetaAlcance(r.idAgencia, agencias)).join(', ')}.</Aviso>}
    {resultados.map(r => r.tipo === 'pendiente' && <div key={`p-${r.idAgencia ?? 'global'}`}>{resultados.length > 1 && <p className="mb-1 text-xs font-medium">{etiquetaAlcance(r.idAgencia, agencias)}</p>}<AvisoRequiereAprobacion idSolicitud={r.idSolicitud} /></div>)}
    {resultados.map(r => r.tipo === 'error' && <div key={`e-${r.idAgencia ?? 'global'}`}><p className="mb-1 text-xs font-medium">No se registro en {etiquetaAlcance(r.idAgencia, agencias)}</p><ErrorApi error={r.error} /></div>)}
  </div>
}

/** Valor efectivo en cada agencia: propio de la agencia o heredado del valor global. */
function CoberturaAgencias({ clave, auditoria, agencias, agenciaActual }: { clave: string; auditoria: boolean; agencias: AgenciaOpcion[]; agenciaActual: string | null }) {
  const usuario = useAuthStore(s => s.user)
  const alcances: (string | null)[] = [null, ...agencias.map(a => a.idAgencia)]
  const consultas = useQueries({ queries: alcances.map(ag => ({ queryKey: ['parametros', usuario?.idUsuario, usuario?.idAgencia, clave, ag, auditoria], queryFn: ({ signal }: { signal: AbortSignal }) => consultarParametro(clave, ag, signal, auditoria) })) })
  const base = auditoria ? '/organizacion/historial-parametros' : '/parametros'
  return <section className="rounded-3xl border border-border bg-card p-6" aria-label="Cobertura por agencia">
    <h2 className="mb-1 text-xl font-semibold">Cobertura por agencia</h2>
    <p className="mb-4 text-sm text-muted-foreground">Valor que aplica hoy en cada agencia. Una agencia sin valor propio usa el valor global.</p>
    <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead className="border-b border-border text-muted-foreground"><tr>{['Alcance', 'Valor vigente', 'Origen', 'Proximo valor', 'Detalle'].map(t => <th key={t} scope="col" className="p-3">{t}</th>)}</tr></thead><tbody>
      {alcances.map((ag, i) => {
        const c = consultas[i]
        const d = c.data
        const origen = !d?.valorActual ? 'Sin valor' : ag === null ? 'Valor global' : d.valorActual.idAgencia === ag ? 'Valor propio' : 'Hereda global'
        return <tr key={ag ?? 'global'} className={`border-b border-border/60 ${ag === agenciaActual ? 'bg-muted/40' : ''}`}>
          <th scope="row" className="p-3 font-medium">{etiquetaAlcance(ag, agencias)}</th>
          {c.isPending ? <td colSpan={3} className="p-3 text-muted-foreground">Cargando...</td> : c.isError ? <td colSpan={3} className="p-3 text-destructive">No se pudo consultar</td> : <>
            <td className="p-3">{d?.valorActual ? `${d.valorActual.valor} ${d.unidad ?? ''}` : '-'}</td>
            <td className="p-3">{origen}</td>
            <td className="p-3">{d?.proximoValor ? `${d.proximoValor.valor} desde ${d.proximoValor.vigenciaDesde}${ag !== null && d.proximoValor.idAgencia === null ? ' (global)' : ''}` : '-'}</td>
          </>}
          <td className="p-3">{ag === agenciaActual ? <span className="text-muted-foreground">En consulta</span> : <Link className="text-primary underline underline-offset-4" to={`${base}/${encodeURIComponent(clave)}?idAgencia=${encodeURIComponent(ag ?? '')}`}>Ver</Link>}</td>
        </tr>
      })}
    </tbody></table></div>
  </section>
}
