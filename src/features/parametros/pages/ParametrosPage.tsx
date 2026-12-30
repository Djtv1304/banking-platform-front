import { PerfilesMfa } from '@/features/parametros/components/PerfilesMfa'
import { mfaDisponible } from '@/features/usuarios/api/excepcionMfa'
import { controlPersonal } from '@/features/parametros/api/politicas'
import { PoliticasAcceso } from '@/features/parametros/components/PoliticasAcceso'
import { usePuedeFuncion } from '@/features/auth'
import { usePresentacionParametro } from '@/features/parametros/hooks/usePresentacionParametro'
import { ErrorParametro } from '@/features/parametros/components/ErrorParametro'
import { useEtiquetaAlcance } from '@/features/parametros/hooks/useEtiquetaAlcance'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { ChartLine, Gauge, Search, SlidersHorizontal } from 'lucide-react'
import { hasAnyRole, obtenerContextoAgencias, useAuthStore } from '@/features/auth'
import { LIMITES_ROLES } from '@/features/parametros/api/limites.contract'
import { Aviso, Button, Cargando, Input, Paginacion } from '@/shared/ui'
import { listarParametros } from '@/features/parametros/api/parametros.api'
import { SelectorColorTema } from '@/features/parametros/components/SelectorColorTema'
import { PersonalizacionParametros } from '@/features/parametros/components/PersonalizacionParametros'
import { DefinirCamposAdicionales } from '@/features/parametros/components/DefinirCamposAdicionales'
import { useAgenciasParametro } from '@/features/parametros/hooks/useAgenciasParametro'
import { agenciaConsultada } from '@/features/parametros/lib/alcance'

export function ParametrosPage({ auditoria = false }: { auditoria?: boolean }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const { fechaCivil, valorVisible } = usePresentacionParametro()
  const etiquetaAlcance = useEtiquetaAlcance()
  const usuario = useAuthStore(s => s.user)
  const administrar = usePuedeFuncion('usuarios.administrar', usuario?.roles.includes('ADMIN') ?? false)
  const mostrarPoliticas = !auditoria && administrar && usuario?.roles.includes('ADMIN')
  const [alcance, setAlcance] = useSearchParams()
  const seccion = alcance.get('seccion')
  const pestana = mostrarPoliticas && (seccion === 'acceso' || seccion === 'mfa') ? seccion : 'general'
  const elegirSeccion = (valor: 'general' | 'acceso' | 'mfa') => {
    const params = new URLSearchParams(alcance)
    if (valor !== 'general') params.set('seccion', valor)
    else params.delete('seccion')
    setAlcance(params, { replace: true })
  }
  const enPoliticas = pestana !== 'general'
  const contextoSeguridad = JSON.stringify([usuario?.idOrganizacion, usuario?.idUsuario, usuario?.idAgencia])
  const [buscar, setBuscar] = useState('')
  const [buscarConsulta, setBuscarConsulta] = useState('')
  useEffect(() => { const id = setTimeout(() => setBuscarConsulta(buscar), 300); return () => clearTimeout(id) }, [buscar])
  const [modulo, setModulo] = useState('')
  const [estado, setEstado] = useState('')
  const agencia = agenciaConsultada(alcance, usuario?.idAgencia) ?? ''
  const setAgencia = (id: string) => setAlcance({ idAgencia: id }, { replace: true, flushSync: true })
  const [page, setPage] = useState(1)
  const { agencias } = useAgenciasParametro()
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal) })
  const filtros = { buscar: buscarConsulta, modulo: modulo || undefined, estado: estado || undefined, idAgencia: agencia || undefined, page }
  const lista = useQuery({ enabled: !enPoliticas, queryKey: ['parametros', usuario?.idUsuario, usuario?.idAgencia, filtros, auditoria], queryFn: ({ signal }) => listarParametros(filtros, signal, auditoria) })
  const rutaDetalle = auditoria ? '/organizacion/historial-parametros' : '/parametros'
  const filtrar = (cambiar: (valor: string) => void, valor: string) => { cambiar(valor); setPage(1) }
  const seleccionClase = 'rounded-lg border border-border bg-field px-3 py-2 text-sm'
  return <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div>{auditoria ? <h1 className="flex items-center gap-3 text-[40px] font-bold tracking-tight text-heading"><SlidersHorizontal aria-hidden />{t("Historial de parámetros")}</h1> : <PersonalizacionParametros titulo={t("Parámetros")} />}{!enPoliticas && <p className="mt-2 text-muted-foreground">{auditoria ? t("Consulta los valores de negocio vigentes, programados e históricos.") : t("Valores de negocio, programaciones e historial. Las condiciones pasadas se conservan.")}</p>}</div>{!enPoliticas && !auditoria && hasAnyRole(usuario?.roles ?? [], LIMITES_ROLES.consultar) && <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline"><Link to="/parametros/limites-operacion"><Gauge aria-hidden />{tKnown('Límites operativos por transacción y canal')}</Link></Button>
      <Button asChild variant="outline"><Link to="/parametros/series-indices"><ChartLine aria-hidden />{t('Tasas e índices')}</Link></Button>
    </div>}</header>
    {mostrarPoliticas && <nav aria-label={t('Parámetros')} className="flex flex-wrap max-w-full gap-1 self-start rounded-2xl bg-muted p-1">
      {([['General', 'general'], ['Políticas de acceso', 'acceso'], ['Autenticación MFA', 'mfa']] as const).map(([titulo, valor]) =>
        <button key={titulo} type="button" aria-pressed={pestana === valor} onClick={() => elegirSeccion(valor)}
          className="min-h-11 rounded-xl px-3 sm:px-4 text-sm font-semibold text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-card aria-pressed:text-link aria-pressed:shadow-sm">{t(titulo)}</button>)}
    </nav>}
    {pestana === 'acceso' && <PoliticasAcceso key={contextoSeguridad} />}
    {pestana === 'mfa' && <section key={contextoSeguridad} aria-label={t('Autenticación MFA')} className="space-y-2 rounded-2xl border border-border bg-card p-5">
      <h2 className="font-semibold">{t('Factores admitidos por perfil')}</h2>
      {mfaDisponible ? <PerfilesMfa /> : <Aviso>{t('La consulta y edición de factores por perfil aún no están disponibles.')}</Aviso>}
    </section>}
    {!enPoliticas && <>
    {!auditoria && hasAnyRole(usuario?.roles ?? [], ['ADMIN']) && <SelectorColorTema />}
    {!auditoria && <DefinirCamposAdicionales />}
    <section className="rounded-3xl border border-border bg-card p-6">
      <form className="mb-6 flex flex-wrap items-end gap-4" onSubmit={e => e.preventDefault()}>
        <label className="flex min-w-60 flex-1 flex-col gap-2 text-sm"><span className="flex items-center gap-2"><Search size={16} />{t("Buscar parámetro")}</span><Input value={buscar} onChange={e => filtrar(setBuscar, e.target.value)} placeholder={t('Clave o descripción')} /></label>
        <label className="flex flex-col gap-2 text-sm">{t("Módulo")}<select className={seleccionClase} value={modulo} onChange={e => filtrar(setModulo, e.target.value)}><option value="">{t("Todos")}</option>{lista.data?.modulos.map(m => <option key={m}>{m}</option>)}</select></label>
        <label className="flex flex-col gap-2 text-sm">{t("Estado")}<select className={seleccionClase} value={estado} onChange={e => filtrar(setEstado, e.target.value)}><option value="">{t("Todos")}</option><option value="A">{t("Activo")}</option><option value="I">{t("Inactivo")}</option></select></label>
        {contexto.data?.alcanceGlobal && <label className="flex flex-col gap-2 text-sm">{t("Alcance de consulta")}<select className={seleccionClase} value={agencia} onChange={e => filtrar(setAgencia, e.target.value)}><option value="">{t("Global")}</option>{contexto.data.agenciasPermitidas.map(a => <option key={a.idAgencia} value={a.idAgencia}>{a.codigo}</option>)}</select></label>}
      </form>
      <p className="mb-4 text-sm text-muted-foreground">{auditoria ? t("La consulta muestra el valor vigente de la agencia cuando existe. En los demás casos muestra el valor global.") : t("La consulta muestra el valor vigente de la agencia cuando existe. En los demás casos muestra el valor global. El alcance de escritura se elige al programar un valor.")}</p>
      {lista.isPending ? <Cargando texto={t('Cargando parámetros...')} /> : lista.isError ? <ErrorParametro error={lista.error} /> : <>
        {lista.data.items.length === 0 ? <Aviso>{t("No hay parámetros para los filtros seleccionados.")}</Aviso> : <div className="overflow-x-auto"><table className="w-full min-w-[750px] text-left text-sm"><thead className="border-b border-border text-muted-foreground"><tr>{(['Parámetro', 'Módulo', 'Estado', 'Valor vigente', 'Alcance', 'Próximo valor', 'Acciones'] as const).map(label => <th key={label} scope="col" className="p-3">{t(label)}</th>)}</tr></thead>{[...new Set(lista.data.items.map(p => p.modulo))].map(grupo => <tbody key={grupo}><tr className="bg-muted/40"><th scope="rowgroup" colSpan={7} className="p-3 text-heading">{grupo}</th></tr>{lista.data.items.filter(p => p.modulo === grupo).map(p => <tr key={p.clave} className="border-b border-border/60"><td className="p-3"><span className="block font-semibold">{tKnown(controlPersonal(p.clave)?.nombre ?? p.clave)}</span><span className="text-muted-foreground">{p.descripcion}</span>{p.esSensible && <span className="mt-1 block text-xs">{t("Requiere aprobación")}</span>}</td><td className="p-3">{p.modulo}</td><td className="p-3">{p.estado === 'A' ? t('Activo') : t('Inactivo')}</td><td className="p-3">{p.valorActual ? valorVisible(p.tipoDato, p.valorActual.valor) : t('Sin valor vigente')} {p.unidad}</td><td className="p-3">{p.valorActual ? <span className="block">{etiquetaAlcance(p.valorActual.idAgencia, agencias)}</span> : <span className="block text-muted-foreground">-</span>}<span className="text-xs text-muted-foreground">{p.admiteAgencia ? t('Admite valores por agencia') : t('Solo global')}</span></td><td className="p-3">{p.proximoValor ? t('{valor} desde {fecha} · {alcance}', { valor: valorVisible(p.tipoDato, p.proximoValor.valor), fecha: fechaCivil(p.proximoValor.vigenciaDesde), alcance: etiquetaAlcance(p.proximoValor.idAgencia, agencias) }) : t('Sin programación')}</td><td className="p-3"><Link className="font-semibold text-link underline underline-offset-4" to={`${rutaDetalle}/${encodeURIComponent(p.clave)}?idAgencia=${encodeURIComponent(agencia)}`}>{t("Ver detalle")}</Link></td></tr>)}</tbody>)}</table></div>}
        <div className="mt-6"><Paginacion resumen={t('{total} parámetros', { total: lista.data.total })} page={page} totalPaginas={Math.max(1, Math.ceil(lista.data.total / lista.data.pageSize))} ocupado={lista.isFetching} onCambiar={setPage} /></div>
      </>}
    </section>
    </>}
  </div>
}
