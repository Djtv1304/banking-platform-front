import { PanelPestana, Pestanas } from '@/features/boveda/components/Pestanas'
import { useSeguimientoDirectorio } from '@/features/usuarios/hooks/useSeguimientoDirectorio'
import { SeguimientoSolicitudes } from '@/features/usuarios/components/SeguimientoDirectorio'
import { PersonalSeleccionado, Sincronizar } from '@/features/usuarios/components/Directorio'
import { mfaDisponible } from '@/features/usuarios/api/excepcionMfa'
import { useDirectorio } from '@/features/usuarios/hooks/useDirectorio'
import { toApiError } from '@/shared/api'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { CircleCheck, UserPlus, X } from 'lucide-react'

import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando, Paginacion } from '@/shared/ui'
import { useAuthStore, usePermisos, usePuedeFuncion } from '@/features/auth'
import { mensajeErrorListado, type ResultadoAltaUsuario } from '@/features/usuarios/api/usuarios.api'
import { USUARIOS_ENDPOINTS, type CampoOrden } from '@/features/usuarios/api/usuarios.contract'
import { CrearUsuarioDialog } from '@/features/usuarios/components/CrearUsuarioDialog'
import { FiltrosUsuarios } from '@/features/usuarios/components/FiltrosUsuarios'
import { TablaUsuarios } from '@/features/usuarios/components/TablaUsuarios'
import { useUsuarios } from '@/features/usuarios/hooks/useUsuarios'
import { accesoUsuarios } from '@/features/usuarios/lib/acceso'
import {
  armarParametros,
  filtrosUsuariosEnCuerpo,
  filtrosActivos,
  filtrosDesdeRol,
  ORDEN_INICIAL,
  siguienteOrden,
  totalPaginas,
  type FiltrosUsuarios as Filtros,
  type Orden,
} from '@/features/usuarios/lib/filtros'
import { nombreCompleto } from '@/features/usuarios/lib/formato'
import { ExportarCsvButton } from '@/features/organizacion/components/ExportarCsvButton'

/** AUT-05 y AUT-06 · Usuarios internos: búsqueda, filtros, orden, paginación y alta con invitación */
export function UsuariosPage() {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const errorListado = (error: unknown) => {
    const normalizado = toApiError(error)
    return [403, 429, 503].includes(normalizado.status ?? 0) ? tKnown(mensajeErrorListado(normalizado)) : normalizado.message
  }
  const sesion = useAuthStore((state) => state.user)
  const roles = sesion?.roles
  const anterior = accesoUsuarios(roles ?? [], usePermisos())
  const acceso = { consulta: usePuedeFuncion('usuarios.consultar', anterior.consulta), creacion: usePuedeFuncion('usuarios.administrar', anterior.creacion) }
  const [searchParams, setSearchParams] = useSearchParams()

  // Solo el rol puede precargarse por URL; nombres y correos permanecen en memoria.
  const [filtros, setFiltros] = useState<Filtros>(() => filtrosDesdeRol(searchParams.get('rol')))
  const [orden, setOrden] = useState<Orden>(ORDEN_INICIAL)
  const [page, setPage] = useState(1)
  const { solicitar, sincronizar, consultarMfa } = useDirectorio()
  const verPersonal = solicitar || (mfaDisponible && consultarMfa)
  const conDirectorio = !!(verPersonal || sincronizar)
  const [vista, setVista] = useState<'usuarios' | 'directorio'>('usuarios')
  const directorio = conDirectorio && vista === 'directorio'
  const [creando, setCreando] = useState<'directorio' | 'normal' | null>(null)
  const seguimiento = useSeguimientoDirectorio(directorio && !!solicitar && acceso.consulta)
  const [seleccion, seleccionar] = useState<{ alcance: string; id: number } | null>(null)
  const personal = verPersonal && seleccion?.alcance === seguimiento.alcance ? seleccion.id : null
  const [seccion, setSeccion] = useState<'personal' | 'solicitudes'>('personal')
  const pendientes = seguimiento.solicitudes.filter(s => s.estado === 'Pendiente').length
  const seguimientoPersonal = personal === null ? seguimiento : {
    ...seguimiento,
    solicitudes: seguimiento.solicitudes.filter(s => s.idObjetivo === String(personal)),
  }
  const [alta, setAlta] = useState<ResultadoAltaUsuario | null>(null)
  const creado = alta?.tipo === 'creado' ? alta.usuario : null

  const usuarios = useUsuarios(armarParametros(filtros, orden, page), acceso.consulta)
  const aplicados = filtros.q !== '' || filtrosActivos(filtros) > 0

  const buscar = (nuevos: Filtros) => {
    setFiltros(nuevos)
    setPage(1)
    if (searchParams.has('rol') && searchParams.get('rol') !== nuevos.rol) {
      const actualizados = new URLSearchParams(searchParams)
      actualizados.delete('rol')
      setSearchParams(actualizados, { replace: true })
    }
  }

  const ordenar = (campo: CampoOrden) => {
    setOrden((actual) => siguienteOrden(actual, campo))
    setPage(1)
  }

  if (!acceso.consulta) {
    return (
      <div className="mx-auto w-full max-w-6xl">
        <Aviso tono="error">{t('No tienes permiso para gestionar usuarios. Se requiere el rol ADMIN.')}</Aviso>
      </div>
    )
  }

  const resultado = (() => {
    if (usuarios.isError && !usuarios.data) return <Aviso tono="error" error={usuarios.error}>{errorListado(usuarios.error)}</Aviso>
    if (usuarios.isPending) return <Cargando texto={t('Cargando usuarios…')} />
    if (usuarios.data.items.length === 0) {
      return (
        <Aviso>
          {t(aplicados
            ? 'Ningún usuario coincide con la búsqueda o los filtros. Prueba con otros valores o usa «Limpiar».'
            : 'Todavía no hay usuarios internos registrados.')}
        </Aviso>
      )
    }

    const { items, total, pageSize } = usuarios.data
    return (
      <div className="flex flex-col gap-4">
        {usuarios.isError && <Aviso tono="error" error={usuarios.error}>{errorListado(usuarios.error)}</Aviso>}
        {directorio ? <ul className="divide-y divide-border">
          {items.map(persona => <li key={persona.idUsuario} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p className="font-medium text-heading">{nombreCompleto(persona)}</p>
              <p className="text-sm text-muted-foreground">{persona.username} · #{persona.idUsuario}</p>
            </div>
            <Button variant="outline" size="sm" disabled={usuarios.isFetching || usuarios.isError}
              aria-label={t('Seleccionar a {nombre}', { nombre: persona.username })}
              onClick={() => seleccionar({ alcance: seguimiento.alcance, id: persona.idUsuario })}>
              {t('Seleccionar')}
            </Button>
          </li>)}
        </ul> : <>
        <div className="self-end"><ExportarCsvButton ruta={USUARIOS_ENDPOINTS.listar} metodo="POST" parametros={filtrosUsuariosEnCuerpo(armarParametros(filtros, orden, page))} archivo="usuarios.csv" etiqueta={t('Exportar página CSV')} /></div>
        <TablaUsuarios usuarios={items} orden={orden} ocupado={usuarios.isFetching} onOrdenar={ordenar} />
        </>}
        <Paginacion
          resumen={t(total === 1 ? 'Página {pagina} de {paginas} · {total} usuario' : 'Página {pagina} de {paginas} · {total} usuarios', { pagina: page, paginas: totalPaginas(total, pageSize), total })}
          page={page}
          totalPaginas={totalPaginas(total, pageSize)}
          ocupado={usuarios.isFetching}
          onCambiar={setPage}
        />
      </div>
    )
  })()

  const listado = <>
    <section className="rounded-3xl border border-border bg-card p-6 not-dark:shadow-xl not-dark:shadow-brand-ink/5 sm:p-8">
      <FiltrosUsuarios buscando={usuarios.isFetching} aplicados={aplicados} onBuscar={buscar} iniciales={filtros} />
    </section>

    <section aria-label={t(directorio ? 'Personal del directorio' : 'Usuarios')} className="rounded-3xl border border-border bg-card p-6 sm:p-8">
      {resultado}
    </section>
  </>

  const contenidoPersonal = personal === null ? listado : (
    <div className="space-y-4">
      <Button variant="outline" onClick={() => seleccionar(null)}>{t('Volver al listado de personal')}</Button>
      <PersonalSeleccionado key={personal} id={personal} seguimiento={seguimientoPersonal} />
    </div>
  )
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">
            {t('Usuarios del sistema')}
          </h1>
          <p className="mt-2 max-w-2xl text-base text-muted-foreground">
            {t('Crea los usuarios del personal y asígnales el rol y la agencia con los que operarán.')}
          </p>
        </div>
        {!directorio && acceso.creacion && (
          <Button onClick={() => setCreando('normal')} className="h-[52px] rounded-xl px-6 text-base font-semibold">
            <UserPlus />
            {t('Nuevo usuario')}
          </Button>
        )}
      </header>

      {conDirectorio && <Pestanas<'usuarios' | 'directorio'>
        id="usuarios" etiqueta={t('Usuarios del sistema')} activa={vista} onCambiar={setVista}
        pestanas={[
          { id: 'usuarios', texto: t('Usuarios') },
          { id: 'directorio', texto: t('Directorio corporativo') },
        ]}
      />}

      {conDirectorio && <div id="usuarios-panel-directorio" role="tabpanel" aria-labelledby="usuarios-tab-directorio" hidden={!directorio} tabIndex={0}>
        <section className="min-w-0 space-y-4">
          <h2 className="sr-only">{t('Directorio corporativo')}</h2>
          <div className="flex flex-wrap gap-3">
            {solicitar && <Button disabled={seguimiento.bloqueado} onClick={() => setCreando('directorio')}>{t('Solicitar alta')}</Button>}
            {sincronizar && <Sincronizar key={seguimiento.alcance} />}
          </div>
          {directorio && verPersonal && <>
            {solicitar ? <><Pestanas<'personal' | 'solicitudes'>
              id="directorio" etiqueta={t('Directorio corporativo')} activa={seccion} onCambiar={setSeccion}
              pestanas={[
                { id: 'personal', texto: t('Personal') },
                { id: 'solicitudes', texto: t('Solicitudes'), contador: pendientes },
              ]}
            />
            <PanelPestana id="directorio" valor={seccion}>
              {seccion === 'solicitudes' ? <SeguimientoSolicitudes key={seguimiento.alcance} seguimiento={seguimiento} /> : contenidoPersonal}
            </PanelPestana></> : contenidoPersonal}
          </>}
        </section>
      </div>}

      <div role={conDirectorio ? 'tabpanel' : undefined} id="usuarios-panel-usuarios"
        aria-labelledby={conDirectorio ? 'usuarios-tab-usuarios' : undefined} hidden={directorio}
        tabIndex={conDirectorio ? 0 : undefined} className="space-y-6">
        {alta?.tipo === 'solicitud' && (
          <div role="status" className="rounded-2xl border border-primary/40 bg-primary/10 px-5 py-4 text-sm text-foreground">
            {t('Solicitud {id} pendiente de aprobación. La invitación se enviará cuando se apruebe.', { id: alta.solicitud.idSolicitud })}
          </div>
        )}
        {creado && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-2xl border border-primary/40 bg-primary/10 px-5 py-4 text-sm text-foreground"
          >
            <CircleCheck className="mt-0.5 size-5 shrink-0 text-link" />
            <p className="flex-1">
              <span className="font-semibold text-heading">{nombreCompleto(creado)}</span>{' '}{t('ya tiene usuario')}{' '}
              <span className="font-semibold text-heading">{creado.username}</span>. {t('Enviamos la invitación a')}{' '}
              <span className="font-semibold text-heading">{creado.email}</span>; {t('podrá ingresar cuando la acepte y defina su contraseña.')}{' '}
              <Link to={`/usuarios/${creado.idUsuario}`} className="font-semibold text-link underline-offset-4 hover:underline">
                {t('Ver su ficha')}
              </Link>
            </p>
            <button
              type="button"
              onClick={() => setAlta(null)}
              aria-label={t('Cerrar aviso')}
              className="rounded-md p-0.5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {!directorio && listado}
      </div>

      {creando && (creando === 'directorio' ? solicitar : acceso.creacion) && (
        <CrearUsuarioDialog
          key={seguimiento.alcance} open directorio={creando === 'directorio' ? seguimiento : undefined}
          onOpenChange={() => setCreando(null)}
          onConfirmado={(resultadoAlta) => {
            setCreando(null)
            if (creando !== 'directorio') setAlta(resultadoAlta)
          }}
        />
      )}
    </div>
  )
}
