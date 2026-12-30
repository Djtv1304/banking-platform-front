import { useState } from 'react'
import { Eye, Pencil, Plus, Power, Search, Trash2 } from 'lucide-react'

import { toApiError, type ApiError } from '@/shared/api'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { descriptorCatalogo, valorCatalogo } from '@/features/catalogos/lib/descriptor'
import { cn } from '@/shared/lib'
import { Aviso, Badge, Button, Cargando, Input } from '@/shared/ui'
import { usePuedeFuncion, hasAnyRole, useAuthStore } from '@/features/auth'
import {
  type CatalogoAdministrable,
  type Confirmacion,
  type RegistroCatalogo,
  type TipoTasa,
  type ValorCampo,
} from '@/features/catalogos/api/catalogos.contract'
import { ConfirmacionDialog } from '@/features/catalogos/components/ConfirmacionDialog'
import { ComisionDialog } from '@/features/catalogos/components/ComisionDialog'
import { EditarRegistroDialog } from '@/features/catalogos/components/EditarRegistroDialog'
import { NuevaTasaDialog } from '@/features/catalogos/components/NuevaTasaDialog'
import {
  useActualizarRegistroCatalogo,
  useEliminarRegistroCatalogo,
  useRegistrosCatalogo,
} from '@/features/catalogos/hooks/useCatalogos'
import { mensajeErrorCatalogoLocalizado } from '@/features/catalogos/lib/mensajes'
import { filtrarRegistros, mostrar } from '@/features/catalogos/lib/registro-form'

export type ConfirmacionCatalogo = { tipo: 'solicitud'; id: number } | string | { tipo: 'tasa'; tasa: import('@/features/catalogos/api/catalogos.contract').TasaInteres } | { tipo: 'registro'; accion: 'alta' | 'edicion'; clave: string; nombre: string }

export interface TablaCatalogoProps {
  catalogo: CatalogoAdministrable
  esAdmin: boolean
  onConfirmar: (mensaje: ConfirmacionCatalogo | null) => void
  /** Solo las filas que cumplen (p. ej. las comisiones del producto de la pestaña) */
  filtrar?: (registro: RegistroCatalogo) => boolean
  /** Valores que el alta toma sin preguntar (p. ej. el producto de la pestaña); no se muestran */
  fijos?: Readonly<Record<string, ValorCampo>>
  /** Campos que la tabla no muestra (los que ya dice la pestaña) */
  ocultos?: readonly string[]
  /** Tipos de tasa que se pueden crear desde aquí */
  tiposTasa?: readonly TipoTasa[]
  /** Dentro de otra pantalla: sin la columna de la grilla de Catálogos */
  embebido?: boolean
}

/** Filas de un catálogo con búsqueda, alta, edición, activación y eliminación (solo ADMIN) */
export function TablaCatalogo({
  catalogo,
  esAdmin,
  onConfirmar,
  filtrar,
  fijos,
  ocultos = [],
  tiposTasa,
  embebido = false,
}: TablaCatalogoProps) {
  const t = useTranslate()
  const language = useLanguage()
  const tKnown = useTranslateKnown()
  const esPlataforma = useAuthStore(s => s.user?.administradorPlataforma)
  // Catálogo común a todas las cooperativas: sin la concesión de plataforma, solo consulta
  const reservado = catalogo.soloPlataforma && !esPlataforma
  const puedeCrear = usePuedeFuncion('catalogos.crear', esAdmin) && !reservado
  const puedeEditar = usePuedeFuncion('catalogos.editar', esAdmin) && !reservado
  const puedeEliminar = usePuedeFuncion('catalogos.eliminar', esAdmin) && !reservado
  const esComision = catalogo.clave === 'comisiones'
  const roles = useAuthStore(s => s.user?.roles)
  const consultaComision = esComision && hasAnyRole(roles ?? [], ['ADMIN', 'SUPERVISOR', 'ASESOR'])
  const editaComision = consultaComision && puedeEditar && hasAnyRole(roles ?? [], ['ADMIN'])
  const mostrarAcciones = esComision ? consultaComision : esAdmin && !reservado
  const registros = useRegistrosCatalogo(catalogo.clave)
  const actualizar = useActualizarRegistroCatalogo()
  const eliminar = useEliminarRegistroCatalogo()
  const [busqueda, setBusqueda] = useState('')
  const [editando, setEditando] = useState<RegistroCatalogo | null>(null)
  const [creando, setCreando] = useState(false)
  const [nuevo, setNuevo] = useState<RegistroCatalogo | null>(null)
  const [porEliminar, setPorEliminar] = useState<string | null>(null)
  // Tolerante: un descriptor guardado antes de esta versión (o de un backend anterior) no trae camposAlta
  const permiteAlta = (catalogo.camposAlta ?? []).length > 0
  const campos = catalogo.campos.filter((c) => !ocultos.includes(c.nombre))
  const tieneCamposEditables = campos.some((c) => c.editable)

  // Catálogos sensibles: primero el código de confirmación
  const [pidiendoCodigo, setPidiendoCodigo] = useState<RegistroCatalogo | null>(null)
  const [error, setError] = useState<ApiError | null>(null)

  const confirmarEliminar = (registro: RegistroCatalogo, confirmacion?: Confirmacion) => {
    if (catalogo.requiereConfirmacion && !confirmacion) {
      setPidiendoCodigo(registro)
      return
    }
    setPidiendoCodigo(null)
    onConfirmar(null)
    setError(null)
    eliminar.mutate(
      { clave: catalogo.clave, id: registro.id, confirmacion },
      {
        onSuccess: ({ idSolicitud }) => {
          setPorEliminar(null)
          onConfirmar(idSolicitud === null ? 'Eliminamos el registro.' : { tipo: 'solicitud', id: idSolicitud })
        },
        onError: (e) => {
          setPorEliminar(null)
          setError(toApiError(e))
        },
      },
    )
  }

  const cambiarEstado = (registro: RegistroCatalogo) => {
    const estado = registro.estado === 'A' ? 'I' : 'A'
    onConfirmar(null)
    setError(null)
    actualizar.mutate(
      { clave: catalogo.clave, id: registro.id, body: { estado } },
      {
        onSuccess: ({ idSolicitud }) => onConfirmar(idSolicitud !== null ? { tipo: 'solicitud', id: idSolicitud } : estado === 'A' ? 'Activamos el registro.' : 'Desactivamos el registro: ya no se ofrece en los formularios.'),
        onError: (e) => setError(toApiError(e)),
      },
    )
  }

  const guardado = (mensaje: ConfirmacionCatalogo) => {
    setEditando(null)
    setCreando(false)
    onConfirmar(mensaje)
  }

  const contenido = (() => {
    if (registros.isError) return <Aviso tono="error">{mensajeErrorCatalogoLocalizado(toApiError(registros.error), tKnown)}</Aviso>
    if (registros.isPending) return <Cargando texto={t('Cargando registros…')} />
    const propios = filtrar ? registros.data.filter(filtrar) : registros.data
    if (propios.length === 0) return <Aviso>{t('Todavía no hay registros.')}</Aviso>
    const visibles = filtrarRegistros(propios, busqueda)
    if (visibles.length === 0) return <Aviso>{t('Ningún registro coincide con «{busqueda}».', { busqueda: busqueda.trim() })}</Aviso>
    return (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <caption className="sr-only">{descriptorCatalogo(language, catalogo.clave, 'nombre', catalogo.nombre)}</caption>
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              {campos.map((c) => (
                <th key={c.nombre} scope="col" className="px-3 py-2 font-medium">
                  {descriptorCatalogo(language, catalogo.clave, 'campos', c.etiqueta, c.nombre)}
                </th>
              ))}
              <th scope="col" className="px-3 py-2 font-medium">{t('Estado')}</th>
              {mostrarAcciones && <th scope="col" className="px-3 py-2 text-right font-medium">{t('Acciones')}</th>}
            </tr>
          </thead>
          <tbody>
            {visibles.map((r) => (
              <tr key={r.id} className="border-b border-border last:border-0">
                {campos.map((c) => (
                  <td key={c.nombre} className="px-3 py-2 text-heading">
                    {valorCatalogo(language, catalogo.clave, c.nombre, mostrar(c, r[c.nombre], language))}
                  </td>
                ))}
                <td className="px-3 py-2">
                  <Badge className={cn('h-6 px-2.5', r.estado === 'A' ? 'bg-primary/15 text-foreground' : 'bg-muted text-muted-foreground')}>
                    {t(r.estado === 'A' ? 'Activo' : 'Inactivo')}
                  </Badge>
                </td>
                {mostrarAcciones && (
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {(esComision || (puedeEditar && r.vigenciaProtegida !== true &&
                      (catalogo.estadoEditable !== false || tieneCamposEditables))) && (
                      <Button variant="ghost" size="sm" onClick={() => setEditando(r)} aria-label={t(esComision && !editaComision ? 'Consultar registro {id}' : 'Editar registro {id}', { id: r.id })}>
                        {esComision && !editaComision ? <Eye /> : <Pencil />}
                        {t(esComision && !editaComision ? 'Consultar' : 'Editar')}
                      </Button>
                    )}
                    {!esComision && puedeEliminar && catalogo.estadoEditable !== false && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={actualizar.isPending}
                        onClick={() => cambiarEstado(r)}
                        aria-label={t(r.estado === 'A' ? 'Desactivar registro {id}' : 'Activar registro {id}', { id: r.id })}
                      >
                        <Power />
                        {t(r.estado === 'A' ? 'Desactivar' : 'Activar')}
                      </Button>
                    )}
                    {!esComision && catalogo.permiteEliminar &&
                      (porEliminar === r.id ? (
                        <span className="ml-1 inline-flex items-center gap-1">
                          <Button
                            variant="destructive"
                            size="sm"
                            disabled={eliminar.isPending}
                            onClick={() => confirmarEliminar(r)}
                            aria-label={t('Sí, eliminar registro {id}', { id: r.id })}
                          >
                            {t('Sí, eliminar')}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setPorEliminar(null)}>
                            {t('No')}
                          </Button>
                        </span>
                      ) : (
                        <Button variant="ghost" size="sm" onClick={() => setPorEliminar(r.id)} aria-label={t('Eliminar registro {id}', { id: r.id })}>
                          <Trash2 />
                          {t('Eliminar')}
                        </Button>
                      ))}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  })()

  return (
    <section
      aria-labelledby={`titulo-catalogo-${catalogo.clave}`}
      className={cn(
        'flex min-w-0 flex-col gap-4',
        embebido ? '' : 'rounded-3xl border border-border bg-card p-6 sm:p-8 lg:col-start-2',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={`titulo-catalogo-${catalogo.clave}`} className="text-lg font-semibold text-heading">{descriptorCatalogo(language, catalogo.clave, 'nombre', catalogo.nombre)}</h2>
          <p className="text-sm text-muted-foreground">{descriptorCatalogo(language, catalogo.clave, 'descripcion', catalogo.descripcion)}</p>
        </div>
        {puedeCrear && catalogo.permiteCrear && (
          <Button onClick={() => setCreando(true)}>
            <Plus />
            {t('Nueva tasa')}
          </Button>
        )}
        {puedeCrear && permiteAlta && (
          <Button onClick={() => setNuevo({ id: '', estado: 'A', ...fijos })}>
            <Plus />
            {t('Nuevo')}
          </Button>
        )}
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder={t('Buscar en {nombre}', { nombre: descriptorCatalogo(language, catalogo.clave, 'nombre', catalogo.nombre).toLowerCase() })}
          aria-label={t('Buscar en {nombre}', { nombre: descriptorCatalogo(language, catalogo.clave, 'nombre', catalogo.nombre) })}
          maxLength={100}
          className="h-11 rounded-xl pl-9"
        />
      </div>
      {reservado && esAdmin && <p className="text-sm text-muted-foreground">{t('Es común a todas las cooperativas: solo el administrador de plataforma puede cambiarlo.')}</p>}
      {error && <Aviso tono="error">{mensajeErrorCatalogoLocalizado(error, tKnown)}</Aviso>}
      {contenido}
      {consultaComision && editando && (
        <ComisionDialog id={Number(editando.id)} puedeEditar={editaComision} onCerrar={() => setEditando(null)} />
      )}
      {esAdmin && (
        <>
          {!esComision && <EditarRegistroDialog catalogo={catalogo} registro={editando} onCerrar={() => setEditando(null)} onGuardado={guardado} />}
          <ConfirmacionDialog
            clave={catalogo.clave}
            abierto={pidiendoCodigo !== null}
            accion={t('Eliminar en {nombre}', { nombre: descriptorCatalogo(language, catalogo.clave, 'nombre', catalogo.nombre).toLowerCase() })}
            onCancelar={() => {
              setPidiendoCodigo(null)
              setPorEliminar(null)
            }}
            onConfirmado={(c) => pidiendoCodigo && confirmarEliminar(pidiendoCodigo, c)}
          />
          {permiteAlta && (
            <EditarRegistroDialog
              catalogo={catalogo}
              registro={nuevo}
              modo="alta"
              fijos={fijos ? Object.keys(fijos) : undefined}
              onCerrar={() => setNuevo(null)}
              onGuardado={(m) => {
                setNuevo(null)
                guardado(m)
              }}
            />
          )}
          {catalogo.permiteCrear && <NuevaTasaDialog abierto={creando} tipos={tiposTasa} onCerrar={() => setCreando(false)} onGuardado={(tasa) => { setCreando(false); onConfirmar({ tipo: 'tasa', tasa }) }} />}
        </>
      )}
    </section>
  )
}
