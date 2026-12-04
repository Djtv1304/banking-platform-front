import { hasAnyRole, hasPermission, PERMISOS, useAuthStore, usePermisos, usePuedeFuncion } from '@/features/auth'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { Landmark, Pencil, Plus, Power, Trash2 } from 'lucide-react'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, Input, Label, Paginacion } from '@/shared/ui'
import { AvisoRequiereAprobacion } from '@/features/aprobaciones'
import { useCiudades } from '@/features/catalogos'
import type { AgenciaDetalle } from '@/features/organizacion/api/agencias.contract'
import { useAgenciasAdmin } from '@/features/organizacion/hooks/useAgenciasAdmin'
import { mensajeErrorAgencia } from '@/features/organizacion/lib/agencia-form'
import { AgenciaFormDialog, type ModoAgencia } from '@/features/organizacion/components/AgenciaFormDialog'
import { BovedasAgenciaDialog } from '@/features/organizacion/components/BovedasAgenciaDialog'
import { CambiarEstadoAgenciaDialog, type CambioEstado } from '@/features/organizacion/components/CambiarEstadoAgenciaDialog'
import { EstadoAgenciaBadge } from '@/features/organizacion/components/EstadoAgenciaBadge'
import { ExportarCsvButton } from '@/features/organizacion/components/ExportarCsvButton'
import { ROLES_MATRIZ_ORGANIZACION } from '@/features/organizacion/lib/accesoAuditoria'
import { PARAMETROS_ROLES } from '@/features/parametros/api/parametros.contract'
import { accionEstado, ETIQUETA_ESTADO } from '@/features/organizacion/lib/agencias'

const TAMANO_PAGINA = 10
export function AgenciasPage() {
  const roles = useAuthStore(state => state.user?.roles) ?? []
  const permisos = usePermisos()
  const verDirectorios = hasAnyRole(roles, ROLES_MATRIZ_ORGANIZACION) ||
    hasPermission(permisos, PERMISOS.organizacionExportar)

  const esAdmin = hasAnyRole(roles, ['ADMIN'])
  const puedeCrear = usePuedeFuncion('agencias.crear', esAdmin)
  const puedeEditar = usePuedeFuncion('agencias.editar', esAdmin)
  const puedeEstado = usePuedeFuncion('agencias.cambiarEstado', esAdmin)
  const agencias = useAgenciasAdmin()
  const ciudades = useCiudades('ECU')
  const [filtro, setFiltro] = useState('')
  const [estado, setEstado] = useState('')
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
  const [confirmacion, setConfirmacion] = useState<string | number | null>(null)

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

  const alGuardar = (mensaje: string | number) => {
    setFormulario(null)
    setCambio(null)
    setConfirmacion(mensaje)
  }

  const contenido = (() => {
    if (agencias.isError) {
      const error = toApiError(agencias.error)
      return <Aviso tono="error">
        {mensajeErrorAgencia(error)}
        {error.status !== 403 && <Button variant="outline" disabled={agencias.isFetching} onClick={() => void agencias.refetch()}>Reintentar</Button>}
      </Aviso>
    }
    if (agencias.isPending) return <Cargando texto="Cargando agencias…" />
    if (agencias.data.length === 0) return <Aviso>Todavía no hay agencias registradas.</Aviso>
    const busqueda = filtro.trim().toUpperCase()
    const filtradas = agencias.data.filter((agencia) =>
      (agencia.estado === 'A' || agencia.estado === 'I') && (!estado || agencia.estado === estado) &&
      (agencia.codigo.toUpperCase().includes(busqueda) || agencia.idAgencia.includes(busqueda)),
    )
    const totalPaginas = Math.max(1, Math.ceil(filtradas.length / TAMANO_PAGINA))
    const actual = Math.min(pagina, totalPaginas)
    const inicio = (actual - 1) * TAMANO_PAGINA

    return (
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-2">
            <Label htmlFor="filtro-agencia">Código o ID</Label>
            <Input id="filtro-agencia" value={filtro} onChange={(event) => { setFiltro(event.target.value); setPagina(1) }} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="filtro-estado-agencia">Estado</Label>
            <select id="filtro-estado-agencia" className="block h-9 rounded-md border border-input bg-field px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring" value={estado} onChange={(event) => { setEstado(event.target.value); setPagina(1) }}>
              <option value="">Todos</option>
              {(['A', 'I'] as const).map(valor => <option key={valor} value={valor}>{ETIQUETA_ESTADO[valor]}</option>)}
            </select>
          </div>
          <ExportarCsvButton ruta="/api/v1/organizacion/agencias" parametros={{ ...(estado ? { estado } : {}), ...(busqueda ? { q: busqueda } : {}) }} archivo="agencias.csv" />
        </div>
        {filtradas.length === 0 ? <Aviso>No hay agencias que coincidan con los filtros.</Aviso> : (
          <>
            <TablaAgencias
              agencias={filtradas.slice(inicio, inicio + TAMANO_PAGINA)}
              ciudades={ciudades.data}
              puedeEditar={puedeEditar}
              puedeEstado={puedeEstado}
              onEditar={(agencia) => abrirFormulario({ tipo: 'editar', agencia })}
              onCambiarEstado={abrirCambio}
              onBovedas={(agencia) => {
                disparador.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
                setAgenciaBovedas(agencia)
              }}
            />
            <Paginacion
              resumen={`${inicio + 1}–${Math.min(inicio + TAMANO_PAGINA, filtradas.length)} de ${filtradas.length} agencias`}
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
          <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">Agencias</h1>
          <p className="mt-2 text-base text-muted-foreground">
            Matriz y sucursales de la cooperativa.{esAdmin && ' Crea agencias, corrige sus datos o cambia su estado.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasAnyRole(roles, PARAMETROS_ROLES) && <Button asChild variant="outline"><Link to="/parametros">Parámetros</Link></Button>}
          {verDirectorios && <Button asChild variant="outline"><Link to="/organizacion/directorios">Directorios</Link></Button>}
          {puedeCrear && <Button ref={botonNueva} disabled={!agencias.isSuccess} size="lg" onClick={() => abrirFormulario({ tipo: 'crear' })} className="rounded-lg px-4 font-semibold">
          <Plus />
          Nueva agencia
          </Button>}
        </div>
      </header>

      {typeof confirmacion === 'number' ? <AvisoRequiereAprobacion idSolicitud={confirmacion} /> : confirmacion && <Aviso>{confirmacion}</Aviso>}

      <section aria-label="Agencias" className="rounded-3xl border border-border bg-card p-6 sm:p-8">
        {contenido}
      </section>

      <AgenciaFormDialog modo={formulario} onCerrar={() => setFormulario(null)} onGuardado={alGuardar} onRestaurarFoco={restaurarFoco} />
      <BovedasAgenciaDialog agencia={agenciaBovedas} puedeEditar={puedeEditar} onCerrar={() => setAgenciaBovedas(null)} onRestaurarFoco={restaurarFoco} />
      <CambiarEstadoAgenciaDialog cambio={cambio} onCerrar={() => setCambio(null)} onGuardado={alGuardar} onRestaurarFoco={restaurarFoco} />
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
}

function TablaAgencias({ agencias, ciudades, puedeEditar, puedeEstado, onEditar, onCambiarEstado, onBovedas }: TablaAgenciasProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-sm">
        <caption className="sr-only">Listado administrativo de agencias</caption>
        <thead className="border-b border-border text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-3 font-medium">
              Código
            </th>
            <th scope="col" className="px-3 py-3 font-medium">
              Tipo
            </th>
            <th scope="col" className="px-3 py-3 font-medium">
              Ciudad
            </th>
            <th scope="col" className="px-3 py-3 font-medium">
              Estado
            </th>
            <th scope="col" className="px-3 py-3 text-right font-medium">
              Acciones
            </th>
          </tr>
        </thead>
        <tbody>
          {agencias.map((agencia) => {
            const accion = accionEstado(agencia.estado)
            const ciudad = ciudades.find((item) => item.idCiudad === agencia.idCiudad)
            return (
              <tr key={agencia.idAgencia} className="border-b border-border">
                <td className="px-3 py-3">
                  <span className="block font-semibold text-heading">{agencia.codigo}</span>
                  <span className="text-xs text-muted-foreground">ID {agencia.idAgencia}</span>
                </td>
                <td className="px-3 py-3 text-heading">{agencia.tipoAgencia}</td>
                <td className="px-3 py-3">
                  <span className="block text-heading">{ciudad?.nombre ?? `Ciudad ${agencia.idCiudad}`}</span>
                  <span className="text-xs text-muted-foreground">{ciudad?.provincia}</span>
                </td>
                <td className="px-3 py-3">
                  <EstadoAgenciaBadge estado={agencia.estado} />
                </td>
                <td className="px-3 py-3">
                  {accion ? (
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button variant="ghost" size="sm" onClick={() => onBovedas(agencia)} aria-label={`Configurar bóvedas de ${agencia.codigo}`}>
                        <Landmark />
                        Bóvedas
                      </Button>
                      {puedeEditar && <Button variant="ghost" size="sm" onClick={() => onEditar(agencia)} aria-label={`Editar ${agencia.codigo}`}>
                        <Pencil />
                        Editar
                      </Button>}
                      {puedeEstado && <Button
                        variant={accion === 'desactivar' ? 'destructive' : 'outline'}
                        size="sm"
                        onClick={() => onCambiarEstado({ agencia, accion })}
                        aria-label={`${accion === 'desactivar' ? 'Desactivar' : 'Activar'} ${agencia.codigo}`}
                      >
                        <Power />
                        {accion === 'desactivar' ? 'Desactivar' : 'Activar'}
                      </Button>}
                      {puedeEstado && agencia.estado === 'I' && agencia.tipoAgencia === 'Sucursal' && (
                        <Button variant="destructive" size="sm" onClick={() => onCambiarEstado({ agencia, accion: 'eliminar' })} aria-label={`Eliminar ${agencia.codigo}`}>
                          <Trash2 />
                          Eliminar
                        </Button>
                      )}
                    </div>
                  ) : (
                    <span className="block text-right text-xs text-muted-foreground">Sin acciones</span>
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
