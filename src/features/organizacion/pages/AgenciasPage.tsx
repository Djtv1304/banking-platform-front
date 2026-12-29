import { hasAnyRole, hasPermission, permiteModulo, PERMISOS, useAuthStore, usePermisos, usePuedeFuncion, obtenerContextoAgencias } from '@/features/auth'
import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { DoorClosed, FileText, Landmark, Pencil, Plus, Power, Trash2 } from 'lucide-react'

import type { Message } from '@/shared/i18n/catalog'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, Input, Label, Paginacion } from '@/shared/ui'
import { AvisoRequiereAprobacion } from '@/features/aprobaciones'
import { useCiudades } from '@/features/catalogos'
import type { AgenciaDetalle } from '@/features/organizacion/api/agencias.contract'
import { useAgenciasAdmin, useAgenciasCerradas } from '@/features/organizacion/hooks/useAgenciasAdmin'
import { mensajeErrorAgenciaLocalizado } from '@/features/organizacion/lib/agencia-form'
import { AgenciaFormDialog, type ModoAgencia } from '@/features/organizacion/components/AgenciaFormDialog'
import { BovedasAgenciaDialog } from '@/features/organizacion/components/BovedasAgenciaDialog'
import { CambiarEstadoAgenciaDialog, type CambioEstado } from '@/features/organizacion/components/CambiarEstadoAgenciaDialog'
import { EstadoAgenciaBadge } from '@/features/organizacion/components/EstadoAgenciaBadge'
import { ExportarCsvButton } from '@/features/organizacion/components/ExportarCsvButton'
import { ROLES_MATRIZ_ORGANIZACION } from '@/features/organizacion/lib/accesoAuditoria'
import { PARAMETROS_ROLES } from '@/features/parametros/api/parametros.contract'
import { CierreAgenciaDialog, InformeCierreDialog } from '@/features/organizacion/components/CierreAgenciaDialog'
import { presentarAvisoAgencia, type AvisoAgencia } from '@/features/organizacion/lib/aviso-agencia'
import { accionEstado, ETIQUETA_ESTADO, ETIQUETA_TIPO } from '@/features/organizacion/lib/agencias'

const TAMANO_PAGINA = 10
export function AgenciasPage() {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const roles = useAuthStore(state => state.user?.roles) ?? []
  const permisos = usePermisos()
  const verDirectorios = hasAnyRole(roles, ROLES_MATRIZ_ORGANIZACION) ||
    hasPermission(permisos, PERMISOS.organizacionExportar)

  const esAdmin = hasAnyRole(roles, ['ADMIN'])
  const puedeCrear = usePuedeFuncion('agencias.crear', esAdmin)
  const puedeEditar = usePuedeFuncion('agencias.editar', esAdmin)
  const puedeEstado = usePuedeFuncion('agencias.cambiarEstado', esAdmin)
  const agencias = useAgenciasAdmin()
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false })
  /* Quien también opera en caja o asesoría solo actúa sobre su agencia de trabajo (lo exige el servidor) */
  const fueraDeAlcance = (idAgencia: string) => contexto.data !== undefined && !contexto.data.alcanceGlobal && contexto.data.idAgencia !== idAgencia
  const [estado, setEstado] = useState('')
  const cerradas = useAgenciasCerradas(estado === 'C')
  const ciudades = useCiudades('ECU')
  const [filtro, setFiltro] = useState('')
  const [pagina, setPagina] = useState(1)
  const botonNueva = useRef<HTMLButtonElement>(null)
  const disparador = useRef<HTMLElement | null>(null)
  const restaurarFoco = () => {
    const objetivo = disparador.current?.isConnected ? disparador.current : botonNueva.current
    objetivo?.focus()
  }
  const [formulario, setFormulario] = useState<ModoAgencia | null>(null)
  const [agenciaBovedas, setAgenciaBovedas] = useState<AgenciaDetalle | null>(null)
  const [cambio, setCambio] = useState<CambioEstado | null>(null)
  const [cierre, setCierre] = useState<AgenciaDetalle | null>(null)
  const [informe, setInforme] = useState<AgenciaDetalle | null>(null)
  const [confirmacion, setConfirmacion] = useState<AvisoAgencia | number | null>(null)

  const abrirFormulario = (modo: ModoAgencia) => {
    disparador.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setConfirmacion(null)
    setFormulario(modo)
  }

  const abrirCambio = (nuevo: CambioEstado) => {
    disparador.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setConfirmacion(null)
    setCambio(nuevo)
  }

  const recordarDisparador = () => {
    disparador.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setConfirmacion(null)
  }

  const alGuardar = (mensaje: AvisoAgencia | number) => {
    setFormulario(null)
    setCambio(null)
    setConfirmacion(mensaje)
  }

  const contenido = (() => {
    if (agencias.isError) {
      const error = toApiError(agencias.error)
      return <Aviso tono="error" error={agencias.error}>
        {mensajeErrorAgenciaLocalizado(error, tKnown)}
        {error.status !== 403 && <Button variant="outline" disabled={agencias.isFetching} onClick={() => void agencias.refetch()}>{t('Reintentar')}</Button>}
      </Aviso>
    }
    if (agencias.isPending) return <Cargando texto={t('Cargando agencias…')} />
    if (agencias.data.length === 0) return <Aviso>{t('Todavía no hay agencias registradas.')}</Aviso>
    const busqueda = filtro.trim().toUpperCase()
    if (estado === 'C' && cerradas.isError) {
      return <Aviso tono="error" error={cerradas.error}>{mensajeErrorAgenciaLocalizado(toApiError(cerradas.error), tKnown)}<Button variant="outline" onClick={() => void cerradas.refetch()}>{t('Reintentar')}</Button></Aviso>
    }
    if (estado === 'C' && cerradas.isPending) return <Cargando texto={t('Cargando agencias…')} />
    const filtradas = (estado === 'C' ? cerradas.data ?? [] : agencias.data).filter((agencia) =>
      (estado === 'C' || agencia.estado === 'A' || agencia.estado === 'I') && (!estado || agencia.estado === estado) &&
      (agencia.codigo.toUpperCase().includes(busqueda) || agencia.idAgencia.includes(busqueda)),
    )
    const totalPaginas = Math.max(1, Math.ceil(filtradas.length / TAMANO_PAGINA))
    const actual = Math.min(pagina, totalPaginas)
    const inicio = (actual - 1) * TAMANO_PAGINA

    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-2">
            <Label htmlFor="filtro-agencia">{t('Código o ID')}</Label>
            <Input id="filtro-agencia" value={filtro} onChange={(event) => { setFiltro(event.target.value); setPagina(1) }} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="filtro-estado-agencia">{t('Estado')}</Label>
            <select id="filtro-estado-agencia" className="block h-9 rounded-md border border-input bg-field px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring" value={estado} onChange={(event) => { setEstado(event.target.value); setPagina(1) }}>
              <option value="">{t('Todos')}</option>
              {(['A', 'I', 'C'] as const).map(valor => <option key={valor} value={valor}>{tKnown(ETIQUETA_ESTADO[valor])}</option>)}
            </select>
          </div>
          <ExportarCsvButton ruta="/api/v1/organizacion/agencias" parametros={{ ...(estado ? { estado } : {}), ...(busqueda ? { q: busqueda } : {}) }} archivo="agencias.csv" />
        </div>
        {filtradas.length === 0 ? <Aviso>{t('No hay agencias que coincidan con los filtros.')}</Aviso> : (
          <>
            <TablaAgencias
              agencias={filtradas.slice(inicio, inicio + TAMANO_PAGINA)}
              ciudades={ciudades.data}
              puedeEditar={puedeEditar}
              puedeEstado={puedeEstado}
              fueraDeAlcance={fueraDeAlcance}
              onEditar={(agencia) => abrirFormulario({ tipo: 'editar', agencia })}
              onCambiarEstado={abrirCambio}
              puedeCerrar={puedeEstado || puedeEditar}
              onCerrarOficina={(agencia) => { recordarDisparador(); setCierre(agencia) }}
              onInforme={(agencia) => { recordarDisparador(); setInforme(agencia) }}
              onBovedas={(agencia) => {
                disparador.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
                setAgenciaBovedas(agencia)
              }}
            />
            <Paginacion
              resumen={t('{inicio}–{fin} de {total} agencias', { inicio: inicio + 1, fin: Math.min(inicio + TAMANO_PAGINA, filtradas.length), total: filtradas.length })}
              page={actual}
              totalPaginas={totalPaginas}
              ocupado={false}
              onCambiar={setPagina}
            />
          </>
        )}
      </div>
    )
  })()

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">{t('Agencias')}</h1>
          <p className="mt-2 text-base text-muted-foreground">
            {t('Matriz y demás oficinas de la cooperativa.')}{esAdmin && ` ${t('Crea agencias, corrige sus datos o cambia su estado.')}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasAnyRole(roles, PARAMETROS_ROLES) && <Button asChild variant="outline"><Link to="/parametros">{t('Parámetros')}</Link></Button>}
          <Button asChild variant="outline"><Link to="/organizacion/agencias/actividades">{t('Actividades permitidas')}</Link></Button>
          <Button asChild variant="outline"><Link to="/organizacion/agencias/autorizaciones">{t('Autorizaciones por segmento')}</Link></Button>
          {verDirectorios && <Button asChild variant="outline"><Link to="/organizacion/directorios">{t('Directorios')}</Link></Button>}
          {puedeCrear && <Button ref={botonNueva} disabled={!agencias.isSuccess} size="lg" onClick={() => abrirFormulario({ tipo: 'crear' })} className="rounded-lg px-4 font-semibold">
          <Plus />
          {t('Nueva agencia')}
          </Button>}
        </div>
      </header>

      {typeof confirmacion === 'number' ? <AvisoRequiereAprobacion idSolicitud={confirmacion} /> : confirmacion && <Aviso>{presentarAvisoAgencia(confirmacion, t)}</Aviso>}

      <section aria-label={t('Agencias')} className="rounded-3xl border border-border bg-card p-6 sm:p-8">
        {contenido}
      </section>

      <AgenciaFormDialog modo={formulario} onCerrar={() => setFormulario(null)} onGuardado={alGuardar} onRestaurarFoco={restaurarFoco} />
      <BovedasAgenciaDialog agencia={agenciaBovedas} puedeEditar={puedeEditar} onCerrar={() => setAgenciaBovedas(null)} onRestaurarFoco={restaurarFoco} />
      <CambiarEstadoAgenciaDialog cambio={cambio} onCerrar={() => setCambio(null)} onGuardado={alGuardar} onRestaurarFoco={restaurarFoco} />
      <CierreAgenciaDialog
        agencia={cierre}
        destinos={(agencias.data ?? []).filter((a) => a.estado === 'A' && a.idAgencia !== cierre?.idAgencia)}
        puedeReasignar={puedeEditar}
        puedeCerrar={puedeEstado}
        onCerrar={() => setCierre(null)}
        onGuardado={(id) => { setCierre(null); setConfirmacion(id) }}
        onRestaurarFoco={restaurarFoco}
      />
      <InformeCierreDialog agencia={informe} onCerrar={() => setInforme(null)} onGuardado={(mensaje) => { setInforme(null); setConfirmacion(mensaje) }} onRestaurarFoco={restaurarFoco} />
    </div>
  )
}

interface TablaAgenciasProps {
  puedeEditar: boolean
  puedeEstado: boolean
  agencias: AgenciaDetalle[]
  ciudades: readonly { idCiudad: number; nombre: string; provincia: string }[]
  onEditar: (agencia: AgenciaDetalle) => void
  onCambiarEstado: (cambio: CambioEstado) => void
  onBovedas: (agencia: AgenciaDetalle) => void
  puedeCerrar: boolean
  fueraDeAlcance: (idAgencia: string) => boolean
  onCerrarOficina: (agencia: AgenciaDetalle) => void
  onInforme: (agencia: AgenciaDetalle) => void
}

function TablaAgencias({ agencias, ciudades, puedeEditar, puedeEstado, onEditar, onCambiarEstado, onBovedas, puedeCerrar, onCerrarOficina, onInforme, fueraDeAlcance }: TablaAgenciasProps) {
  const conBoveda = useAuthStore(state => permiteModulo('/bovedas', state.user?.modulos))
  const t = useTranslate()
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-sm">
        <caption className="sr-only">{t('Listado administrativo de agencias')}</caption>
        <thead className="border-b border-border text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-3 font-medium">
              {t('Código')}
            </th>
            <th scope="col" className="px-3 py-3 font-medium">
              {t('Tipo')}
            </th>
            <th scope="col" className="px-3 py-3 font-medium">
              {t('Ciudad')}
            </th>
            <th scope="col" className="px-3 py-3 font-medium">
              {t('Estado')}
            </th>
            <th scope="col" className="px-3 py-3 text-right font-medium">
              {t('Acciones')}
            </th>
          </tr>
        </thead>
        <tbody>
          {agencias.map((agencia) => {
            const accion = accionEstado(agencia.estado)
            const ciudad = ciudades.find((item) => item.idCiudad === agencia.idCiudad)
            const ajena = fueraDeAlcance(agencia.idAgencia)
            return (
              <tr key={agencia.idAgencia} className="border-b border-border">
                <td className="px-3 py-3">
                  <span className="block font-semibold text-heading">{agencia.codigo}</span>
                  <span className="text-xs text-muted-foreground">ID {agencia.idAgencia}</span>
                </td>
                <td className="px-3 py-3 text-heading">{t(ETIQUETA_TIPO[agencia.tipoAgencia] as Message)}</td>
                <td className="px-3 py-3">
                  <span className="block text-heading">{ciudad?.nombre ?? t('Ciudad {id}', { id: agencia.idCiudad })}</span>
                  <span className="text-xs text-muted-foreground">{ciudad?.provincia}</span>
                </td>
                <td className="px-3 py-3">
                  <EstadoAgenciaBadge estado={agencia.estado} />
                </td>
                <td className="px-3 py-3">
                  {accion ? (
                    <div className="flex flex-wrap justify-end gap-2">
                      {conBoveda && !ajena && <Button variant="ghost" size="sm" onClick={() => onBovedas(agencia)} aria-label={t('Configurar bóvedas de {codigo}', { codigo: agencia.codigo })}>
                        <Landmark />
                        {t('Bóvedas')}
                      </Button>}
                      {puedeEditar && <Button variant="ghost" size="sm" onClick={() => onEditar(agencia)} aria-label={t('Editar {codigo}', { codigo: agencia.codigo })}>
                        <Pencil />
                        {t('Editar')}
                      </Button>}
                      {puedeEstado && !(ajena && accion === 'desactivar') && <Button
                        variant={accion === 'desactivar' ? 'destructive' : 'outline'}
                        size="sm"
                        onClick={() => onCambiarEstado({ agencia, accion })}
                        aria-label={t(accion === 'desactivar' ? 'Desactivar {codigo}' : 'Activar {codigo}', { codigo: agencia.codigo })}
                      >
                        <Power />
                        {accion === 'desactivar' ? t('Desactivar') : t('Activar')}
                      </Button>}
                      {puedeCerrar && !ajena && agencia.tipoAgencia !== 'Matriz' && (
                        <Button variant="outline" size="sm" onClick={() => onCerrarOficina(agencia)} aria-label={t('Cerrar oficina {codigo}', { codigo: agencia.codigo })}>
                          <DoorClosed />
                          {t('Cerrar oficina')}
                        </Button>
                      )}
                      {puedeEstado && !ajena && agencia.estado === 'I' && agencia.tipoAgencia !== 'Matriz' && (
                        <Button variant="destructive" size="sm" onClick={() => onCambiarEstado({ agencia, accion: 'eliminar' })} aria-label={t('Eliminar {codigo}', { codigo: agencia.codigo })}>
                          <Trash2 />
                          {t('Eliminar')}
                        </Button>
                      )}
                      {ajena && (puedeEstado || puedeEditar) && <p className="w-full text-right text-xs text-muted-foreground">{t('Tu usuario no tiene acceso a esta oficina: desactivar, cerrar y bóvedas se hacen desde tu agencia de trabajo.')}</p>}
                    </div>
                  ) : agencia.estado === 'C' && puedeEditar ? (
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {agencia.fechaCierre && <span className="text-xs text-muted-foreground">{t('Cerrada el {fecha}', { fecha: agencia.fechaCierre })}</span>}
                      <Button variant="ghost" size="sm" onClick={() => onInforme(agencia)} aria-label={t('Informe a la Asamblea de {codigo}', { codigo: agencia.codigo })}>
                        <FileText />
                        {t('Informe a la Asamblea')}
                      </Button>
                    </div>
                  ) : (
                    <span className="block text-right text-xs text-muted-foreground">{t('Sin acciones')}</span>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
