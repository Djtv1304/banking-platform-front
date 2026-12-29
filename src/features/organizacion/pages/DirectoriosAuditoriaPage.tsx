import { useAlcanceOficina } from '@/features/organizacion/hooks/useAlcanceOficina'
import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'

import { formatRol, hasAnyRole, useAuthStore, usePuedeFuncion } from '@/features/auth'
import { CambiarEstadoAgenciaDialog, type CambioEstado } from '@/features/organizacion/components/CambiarEstadoAgenciaDialog'
import { ExportarCsvButton } from '@/features/organizacion/components/ExportarCsvButton'
import { agenciaDetalleSchema } from '@/features/organizacion/api/agencias.contract'
import { ETIQUETA_TIPO } from '@/features/organizacion/lib/agencias'
import { presentarAvisoAgencia, type AvisoAgencia } from '@/features/organizacion/lib/aviso-agencia'
import { ROLES_USUARIO } from '@/features/usuarios'
import { paginaUsuariosSchema, type CampoOrden } from '@/features/usuarios/api/usuarios.contract'
import { filtrosUsuariosEnCuerpo, ORDEN_INICIAL, siguienteOrden } from '@/features/usuarios/lib/filtros'
import { apiClient } from '@/shared/api'
import type { Message } from '@/shared/i18n/catalog'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando, ErrorApi, Input, Label, Paginacion } from '@/shared/ui'

const TAMANO = 20
const estadoDirectorio = { A: 'Activo', I: 'Inactivo', C: 'Cerrado', E: 'Eliminado' } as const
const columnasAgencias = ['Agencia', 'Código', 'Tipo', 'Estado'] as const
const columnasUsuarios: { etiqueta: Message; campo: CampoOrden }[] = [
  { etiqueta: 'ID', campo: 'idUsuario' },
  { etiqueta: 'Usuario', campo: 'username' },
  { etiqueta: 'Nombres', campo: 'nombres' },
  { etiqueta: 'Estado', campo: 'estado' },
  { etiqueta: 'Roles', campo: 'roles' },
  { etiqueta: 'Agencia', campo: 'idAgencia' },
]
const filtrosVacios = { nombre: '', idUsuario: '', idAgencia: '' }
const rutas = {
  agencias: '/api/v1/seguridad/directorio-agencias',
  usuarios: '/api/v1/seguridad/directorio-usuarios',
} as const

export function DirectoriosAuditoriaPage() {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const language = useLanguage()
  const presentarRol = (rol: string) => ROLES_USUARIO.some(codigo => codigo === rol) ? tKnown(formatRol(rol)) : rol
  const roles = useAuthStore(state => state.user?.roles) ?? []
  const puedeEstado = usePuedeFuncion('agencias.cambiarEstado', true)
  const puedeRestaurar = hasAnyRole(roles, ['ADMIN']) && puedeEstado
  const fueraDeAlcance = useAlcanceOficina()
  const [directorio, setDirectorio] = useState<keyof typeof rutas>('agencias')
  const [texto, setTexto] = useState('')
  const [filtro, setFiltro] = useState('')
  const [campos, setCampos] = useState(filtrosVacios)
  const [filtrosUsuarios, setFiltrosUsuarios] = useState(filtrosVacios)
  const [orden, setOrden] = useState(ORDEN_INICIAL)
  const [page, setPage] = useState(1)
  const [restauracion, setRestauracion] = useState<CambioEstado | null>(null)
  const [confirmacion, setConfirmacion] = useState<AvisoAgencia | null>(null)
  const disparador = useRef<HTMLButtonElement | null>(null)
  const botonAgencias = useRef<HTMLButtonElement>(null)
  const ruta = rutas[directorio]
  const filtros: Record<string, string> = filtro ? { q: filtro } : {}
  const parametros = directorio === 'usuarios'
    ? { ...Object.fromEntries(Object.entries(filtrosUsuarios).filter(([, valor]) => valor)), page: String(page), pageSize: String(TAMANO), sort: `${orden.campo},${orden.direccion}` }
    : filtros
  const agenciasDisponibles = useQuery({
    queryKey: ['organizacion', 'directorios', 'agencias-filtro'],
    enabled: directorio === 'usuarios',
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<unknown>(rutas.agencias, { signal })
      return agenciaDetalleSchema.array().parse(data)
    },
  })
  const codigosAgencia = new Map(agenciasDisponibles.data?.map(a => [a.idAgencia, a.codigo]))
  const consulta = useQuery({
    queryKey: ['organizacion', 'directorios', directorio, parametros],
    refetchInterval: directorio === 'agencias' ? 30_000 : false,
    queryFn: async ({ signal }) => {
      const { data } = directorio === 'usuarios'
        ? await apiClient.post<unknown>(ruta + '/busqueda', filtrosUsuariosEnCuerpo(parametros), { signal })
        : await apiClient.get<unknown>(ruta, { params: parametros, signal })
      if (directorio === 'agencias') {
        const agencias = agenciaDetalleSchema.array().parse(data)
        return {
          tipo: 'agencias' as const,
          agencias: agencias.map(({ idAgencia, codigo, tipoAgencia, estado }) => ({ idAgencia, codigo, tipoAgencia, estado })),
          eliminadas: new Map(agencias.filter(a => a.estado === 'E').map(a => [a.idAgencia, a])),
          total: agencias.length,
        }
      }
      const usuarios = paginaUsuariosSchema.parse(data)
      return {
        tipo: 'usuarios' as const,
        usuarios: usuarios.items.map(({ idUsuario, username, nombres, apellidos, estado, roles, rol, idAgencia }) => ({
          idUsuario, username, nombre: `${nombres} ${apellidos}`, estado, roles: roles ?? (rol ? [rol] : []), idAgencia,
        })),
        total: usuarios.total,
      }
    },
  })
  const datos = consulta.data
  const mostrarAcciones = directorio === 'agencias' && puedeRestaurar
  const columnas = directorio === 'agencias' ? columnasAgencias : columnasUsuarios.map(({ etiqueta }) => etiqueta)
  const filas = datos?.tipo === 'agencias'
    ? datos.agencias.slice((page - 1) * TAMANO, page * TAMANO).map(agencia => [
      agencia.idAgencia, agencia.codigo, t(ETIQUETA_TIPO[agencia.tipoAgencia] as Message), t(estadoDirectorio[agencia.estado]),
    ])
    : datos?.usuarios.map(usuario => [
      usuario.idUsuario, usuario.username, usuario.nombre,
      usuario.estado === 'Activo' || usuario.estado === 'Inactivo' || usuario.estado === 'Bloqueado'
        ? t(usuario.estado) : usuario.estado,
      usuario.roles.map(presentarRol).join(', '),
      usuario.idAgencia ?? '',
    ])

  return <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-bold text-heading">{t('Directorios')}</h1>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline"><Link to="/organizacion/historial-parametros">{t('Historial de parámetros')}</Link></Button>
        <Button asChild variant="outline"><Link to="/aprobaciones">{t('Historial de aprobaciones')}</Link></Button>
      </div>
    </header>
    <nav aria-label={t('Directorios')} className="flex gap-2">
      {(['agencias', 'usuarios'] as const).map(tipo => <Button key={tipo} ref={tipo === 'agencias' ? botonAgencias : undefined} variant={directorio === tipo ? 'default' : 'outline'} aria-pressed={directorio === tipo} onClick={() => { setDirectorio(tipo); setPage(1); setConfirmacion(null) }}>{t(tipo === 'agencias' ? 'Agencias' : 'Usuarios')}</Button>)}
    </nav>
    <div className="flex flex-wrap items-end gap-3">
      {directorio === 'usuarios' ? (
        <form className="flex flex-wrap items-end gap-3" onSubmit={event => {
          event.preventDefault()
          setFiltrosUsuarios({ ...campos, nombre: campos.nombre.trim() })
          setPage(1)
        }}>
          <div className="grid gap-2">
            <Label htmlFor="directorio-nombre">{t('Nombre')}</Label>
            <Input id="directorio-nombre" type="search" maxLength={100} value={campos.nombre} onChange={event => setCampos({ ...campos, nombre: event.target.value })} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="directorio-id">{t('ID de usuario')}</Label>
            <Input id="directorio-id" type="number" min={1} max={2147483647} step={1} value={campos.idUsuario} onChange={event => setCampos({ ...campos, idUsuario: event.target.value })} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="directorio-agencia">{t('Agencia')}</Label>
            <select id="directorio-agencia" className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={campos.idAgencia} onChange={event => setCampos({ ...campos, idAgencia: event.target.value })}>
              <option value="">{t('Todas')}</option>
              {agenciasDisponibles.data?.map(agencia => <option key={agencia.idAgencia} value={agencia.idAgencia}>{agencia.idAgencia} · {agencia.codigo}</option>)}
            </select>
            {agenciasDisponibles.isError && <span role="status" className="text-sm text-muted-foreground">{t('No se pudieron cargar las agencias.')}<CodigoSoporte error={agenciasDisponibles.error} /></span>}
          </div>
          <Button type="submit" variant="outline">{t('Aplicar filtros')}</Button>
          {Object.values(campos).some(Boolean) || Object.values(filtrosUsuarios).some(Boolean) ? (
            <Button type="button" variant="ghost" onClick={() => { setCampos(filtrosVacios); setFiltrosUsuarios(filtrosVacios); setPage(1) }}>{t('Limpiar')}</Button>
          ) : null}
        </form>
      ) : <form className="flex items-end gap-2" onSubmit={event => { event.preventDefault(); setFiltro(texto.trim()); setPage(1) }}>
        <div className="grid gap-2"><Label htmlFor="buscar-directorio">{t('Buscar')}</Label><Input id="buscar-directorio" maxLength={100} value={texto} onChange={event => setTexto(event.target.value)} /></div>
        <Button type="submit" variant="outline">{t('Aplicar filtro')}</Button>
      </form>}
      <ExportarCsvButton ruta={directorio === 'usuarios' ? ruta + '/busqueda' : ruta}
        metodo={directorio === 'usuarios' ? 'POST' : 'GET'}
        parametros={directorio === 'usuarios' ? filtrosUsuariosEnCuerpo(parametros) : parametros} archivo={`${directorio}.csv`} etiqueta={t(directorio === 'usuarios' ? 'Exportar página CSV' : 'Exportar CSV')} />
    </div>
    {consulta.isPending && <Cargando texto={t('Consultando directorio…')} />}
    {consulta.isError && <ErrorApi error={consulta.error} />}
    {confirmacion && <Aviso>{presentarAvisoAgencia(confirmacion, t)}</Aviso>}
    {datos && (datos.total === 0 ? <Aviso>{t('No hay resultados para este filtro.')}</Aviso> : <>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{t(directorio === 'agencias' ? 'Directorio de agencias' : 'Directorio de usuarios')}</caption>
          <thead className="bg-muted"><tr>{directorio === 'usuarios' ? columnasUsuarios.map(({ etiqueta, campo }) => {
            const activa = orden.campo === campo
            const Icono = !activa ? ChevronsUpDown : orden.direccion === 'asc' ? ArrowUp : ArrowDown
            return <th scope="col" key={campo} className="p-3" aria-sort={activa ? (orden.direccion === 'asc' ? 'ascending' : 'descending') : undefined}>
              <button type="button" className="inline-flex items-center gap-1 rounded-sm hover:text-link focus-visible:ring-2 focus-visible:ring-ring" onClick={() => { setOrden(siguienteOrden(orden, campo)); setPage(1) }}>
                {t(etiqueta)}<Icono aria-hidden className="size-4" />
              </button>
            </th>
          }) : columnasAgencias.map(columna => <th scope="col" key={columna} className="p-3">{t(columna)}</th>)}
            {mostrarAcciones && <th scope="col" className="p-3 text-right">{t('Acciones')}</th>}
          </tr></thead>
          <tbody>{filas?.map(fila => {
            const agencia = datos.eliminadas?.get(String(fila[0]))
            return <tr key={fila[0]} className="border-t border-border">
              {fila.map((valor, indice) => <td key={columnas[indice]} className="p-3">{directorio === 'usuarios' && columnasUsuarios[indice]?.campo === 'idAgencia' && codigosAgencia.has(String(valor))
                ? `${valor} – ${codigosAgencia.get(String(valor))}`
                : valor}</td>)}
              {mostrarAcciones && <td className="p-3 text-right">{agencia && fueraDeAlcance(agencia.idAgencia) && <span className="text-xs text-muted-foreground">{t('Tu usuario no tiene acceso a esta oficina')}</span>}{agencia && !fueraDeAlcance(agencia.idAgencia) && <Button variant="outline" size="sm" aria-label={t('Restaurar {codigo}', { codigo: agencia.codigo })} onClick={(event) => {
                disparador.current = event.currentTarget
                setConfirmacion(null)
                setRestauracion({ agencia, accion: 'restaurar' })
              }}>{t('Restaurar')}</Button>}</td>}
            </tr>
          })}</tbody>
        </table>
      </div>
      <Paginacion resumen={t(datos.total === 1 ? '{total} resultado' : '{total} resultados', { total: new Intl.NumberFormat(language === 'en' ? 'en-US' : 'es-EC').format(datos.total) })} page={page} totalPaginas={Math.ceil(datos.total / TAMANO)} ocupado={consulta.isFetching} onCambiar={setPage} />
    </>)}
    <CambiarEstadoAgenciaDialog cambio={restauracion}
      onCerrar={() => setRestauracion(null)}
      onGuardado={mensaje => {
        setRestauracion(null)
        if (typeof mensaje !== 'number') setConfirmacion(mensaje)
      }}
      onRestaurarFoco={() => (disparador.current?.isConnected ? disparador.current : botonAgencias.current)?.focus()} />
  </div>
}
