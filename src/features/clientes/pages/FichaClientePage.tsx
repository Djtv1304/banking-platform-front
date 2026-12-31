import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslateKnown } from '@/shared/i18n/use-translate'
import { SituacionFinanciera } from '@/features/credito/SituacionFinanciera'
import { DocumentosCliente } from '@/features/clientes/components/DocumentosCliente'
import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { Tabs } from 'radix-ui'
import { CarteraCliente } from '@/features/credito/CarteraCliente'
import { ArrowLeft, FileText, LoaderCircle, Pencil, UserRoundX } from 'lucide-react'

import { ApiError } from '@/shared/api'
import { ErrorCliente } from '@/features/clientes/components/ErrorCliente'
import { GestionDirecciones } from '@/features/clientes/components/GestionDirecciones'
import { ArchivosCliente } from '@/features/clientes/components/ArchivosCliente'
import { ConsultasExternasCliente } from '@/features/clientes/components/ConsultasExternasCliente'
import { FirmantesCliente } from '@/features/clientes/components/FirmantesCliente'
import { RepresentacionCliente } from '@/features/clientes/components/RepresentacionCliente'
import { TutorCliente } from '@/features/clientes/components/TutorCliente'
import { ContactoTutorFicha } from '@/features/clientes/components/ContactoTutor'
import { VinculosPersonalesCliente } from '@/features/clientes/components/VinculosPersonalesCliente'
import { puedeGestionarDirecciones } from '@/features/clientes/lib/direcciones'
import { Badge, Button } from '@/shared/ui'
import { permiteModulo, usePuedeFuncion, useAuthStore, usePermisos } from '@/features/auth'
import { GestionCliente, type AccionesClienteHandle } from '@/features/clientes/components/GestionCliente'
import { CorreosCliente } from '@/features/clientes/components/CorreosCliente'
import { useAccionesCliente } from '@/features/clientes/hooks/useAccionesCliente'
import { HistorialCliente } from '@/features/clientes/components/HistorialCliente'
import { GestionRiesgo } from '@/features/clientes/components/GestionRiesgo'
import { accesoGestionClientes } from '@/features/clientes/lib/gestion-clientes'
import { accesoRiesgo } from '@/features/clientes/api/riesgo'
import { CampoEnmascarado } from '@/features/clientes/components/CampoEnmascarado'
import { CamposAdicionales } from '@/features/parametros/components/CamposAdicionales'
import { useTextosFichaCliente } from '@/features/parametros/hooks/useTextosFichaCliente'
import { IndicadorHabilitacion } from '@/features/clientes/components/IndicadorHabilitacion'
import { useAgencias } from '@/features/catalogos'
import type { Cliente } from '@/features/clientes/api/clientes.contract'
import { useCliente } from '@/features/clientes/hooks/useConsultaClientes'
import {
  formatearFecha,
  nombreVisible,
  parsearIdCliente,
  TIPO_CLIENTE_LABEL,
  TIPO_DOCUMENTO_LABEL,
  esEstadoCliente,
  varianteEstado,
} from '@/features/clientes/lib/consulta'
import { PestanaHistorial } from '@/features/auditoria'
import { useRetornoBusquedaClientes } from '@/features/clientes/lib/retorno-busqueda'

/*
 * Compone la ficha de C-03, las acciones de C-04 y la gestión de direcciones C-07.
 * E5-05: documento, correo y teléfonos llegan enmascarados; el valor completo se ve con CampoEnmascarado
 * (MFA y auditoría). Cada sección se muestra según la función del usuario: el cajero ve la ficha
 * reducida (sin direcciones ni riesgo).
 */

const ROLES_HABILITACION = ['ASESOR', 'SUPERVISOR', 'AUDITOR', 'ADMIN']
const ROLES_BURO = ['ASESOR', 'ADMIN']

export function FichaClientePage() {
  const idioma = useLanguage()
  const t = useTranslateKnown()
  const retorno = useRetornoBusquedaClientes()
  const { idCliente } = useParams()
  const id = parsearIdCliente(idCliente)
  const roles = useAuthStore((estado) => estado.user?.roles)
  const permisos = usePermisos()
  const anterior = accesoGestionClientes(roles ?? [], permisos)
  const acceso = {
    consulta: usePuedeFuncion('clientes.consultar', anterior.consulta),
    edicion: usePuedeFuncion('clientes.editar', anterior.edicion),
    estado: usePuedeFuncion('clientes.cambiarEstado', anterior.estado),
    historial: usePuedeFuncion('clientes.verHistorial', anterior.historial),
  }
  const verRiesgo = usePuedeFuncion('clientes.riesgo.consultar', anterior.historial)
  const consulta = useCliente(acceso.consulta ? id : undefined)

  const noExiste =
    id === undefined || (consulta.error instanceof ApiError && consulta.error.code === 'CLIENTE_NO_ENCONTRADO')

  return (
    <div className="mx-auto w-full max-w-4xl">
      <Button asChild variant="outline" className="h-10 rounded-xl px-4">
        <Link to={acceso.consulta ? '/clientes-busqueda' : '/'} onClick={(event) => {
          if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && acceso.consulta) retorno?.activar()
        }}>
          <ArrowLeft />
          {t(acceso.consulta ? 'Volver a la búsqueda' : 'Volver al inicio')}
        </Link>
      </Button>

      <div className="mt-6">
        {noExiste ? (
          <ClienteNoEncontrado error={consulta.error} />
        ) : !acceso.consulta ? (
          (acceso.historial || verRiesgo) ? <div className="flex flex-col gap-6"><h1 className="text-3xl font-bold text-heading">{t('Historial del cliente #{id}').replace('{id}', String(id))}</h1><TranslationScope.Provider value={null}><div lang={idioma}>{acceso.historial && <HistorialCliente key={id} id={id!} />}<PestanaHistorial key={`auditoria-${id}`} tipo="Clientes.Cliente" id={id!} />{verRiesgo && <TranslationScope.Provider value={null}><div lang={idioma}><GestionRiesgo key={`riesgo-${id}`} id={id!} nombre={t('Ficha del cliente #{id}').replace('{id}', String(id))} /></div></TranslationScope.Provider>}</div></TranslationScope.Provider></div> : <p role="alert">{t("No tienes permiso para consultar este cliente.")}</p>
        ) : consulta.isError ? (
          <ErrorCliente error={consulta.error} reintentar={() => void consulta.refetch()} />
        ) : consulta.isPending ? (
          <p role="status" className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <LoaderCircle className="size-5 animate-spin" />
            {t("Cargando la ficha del cliente…")}
          </p>
        ) : (
          <Ficha key={consulta.data.idCliente} cliente={consulta.data} editarFirmantes={acceso.edicion} />
        )}
      </div>
    </div>
  )
}

function ClienteNoEncontrado({ error }: { error: unknown }) {
  const t = useTranslateKnown()
  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card px-6 py-12 text-center"
    >
      <UserRoundX className="size-8 text-muted-foreground" />
      <p className="font-semibold text-heading">{t("No existe un cliente con ese ID")}</p>
      <p className="text-sm text-muted-foreground">{t('Vuelve a la búsqueda y comprueba el documento del cliente.')}<CodigoSoporte error={error} /></p>
      <Button asChild variant="outline" size="lg" className="px-4"><Link to="/clientes-busqueda">{t('Buscar otro cliente')}</Link></Button>
    </div>
  )
}

function Ficha({ cliente, editarFirmantes }: { cliente: Cliente; editarFirmantes: boolean }) {
  const t = useTranslateKnown()
  const { rotulo, textoAyuda } = useTextosFichaCliente()
  const locale = LOCALES[useLanguage()]
  const fechaVisible = (valor: string) => formatearFecha(valor, locale)
  const ubicacion = useLocation()
  const navegar = useNavigate()
  const permisos = usePermisos()
  const gestion = usePuedeFuncion('clientes.direcciones.gestionar', puedeGestionarDirecciones(permisos))
  const verDirecciones = usePuedeFuncion('clientes.direcciones.consultar', gestion)
  const roles = useAuthStore((estado) => estado.user?.roles)
  const verRiesgo = usePuedeFuncion('clientes.riesgo.consultar', accesoRiesgo(roles ?? [], permisos).historial)
  const verArchivos = usePuedeFuncion('clientes.archivos.consultar', permisos.includes('clientesArchivosConsultar'))
  const subirArchivos = usePuedeFuncion('clientes.archivos.gestionar', permisos.includes('clientesArchivosGestionar'))
  const mostrarArchivos = cliente.estado !== 'Eliminado' && (verArchivos || subirArchivos)
  const editarDocumentos = usePuedeFuncion('clientes.editar', gestion)
  const verDocumentos = usePuedeFuncion(
    'clientes.consultar', (roles ?? []).some((rol) => ['ASESOR', 'CAJERO', 'SUPERVISOR', 'ADMIN'].includes(rol.toUpperCase())),
  )
  // Mismos roles que GET /clientes/{id}/habilitacion: el cajero no la consulta (ficha reducida).
  const verHabilitacion = (roles ?? []).some((rol) => ROLES_HABILITACION.includes(rol.trim().toUpperCase()))
  // Solicitudes, cartera y situación financiera son del módulo de créditos
  const conCreditos = useAuthStore((estado) => permiteModulo('/creditos', estado.user?.modulos))
  const verBuro = conCreditos && (roles ?? []).some((rol) => ROLES_BURO.includes(rol.trim().toUpperCase()))
  const verCartera = conCreditos && (roles ?? []).some(rol => ['AUDITOR', 'CONTADOR', 'ADMIN'].includes(rol))
  const agencias = useAgencias()
  const agencia = agencias.data.find((item) => item.idAgencia === cliente.idAgenciaRegistro)
  const id = cliente.idCliente
  const permisosFinancieros = useAuthStore((estado) => estado.user?.permisos)
  const verSituacion = conCreditos && (roles ?? []).some(rol => ['ASESOR', 'ADMIN', 'APROBADOR_CREDITO'].includes(rol))
  const editarSituacion = (roles ?? []).some(rol => ['ASESOR', 'ADMIN'].includes(rol)) &&
    permisosFinancieros?.includes('cre-evaluacion') === true && !['Eliminado', 'Bloqueado'].includes(cliente.estado)
  const fichaCompleta = (roles ?? []).some(rol => ['ASESOR', 'SUPERVISOR', 'ADMIN'].includes(rol))
  const consultarExternas = usePuedeFuncion('clientes.consultar', fichaCompleta) && fichaCompleta && cliente.estado !== 'Eliminado'
  const editarExternas = usePuedeFuncion('clientes.editar', editarFirmantes) &&
    (roles ?? []).some(rol => ['ASESOR', 'ADMIN'].includes(rol))
  const acciones = useRef<AccionesClienteHandle>(null)
  const permitidos = useAccionesCliente(cliente)
  const contactoTutor = fichaCompleta && cliente.email === null
    ? <ContactoTutorFicha id={id} editable={permitidos.edicion} />
    : undefined
  const botonEditar = (texto: string) => permitidos.edicion && (
    <Button type="button" variant="outline" className="self-start" onClick={() => acciones.current?.abrir('edicion')}>
      <Pencil aria-hidden /> {texto}
    </Button>
  )
  const secciones = [
    { id: 'ficha-identidad', titulo: t('Identidad') },
    ...(verDocumentos ? [{ id: 'ficha-documentos', titulo: t('Documentos') }] : []),
    { id: 'ficha-contacto', titulo: t('Contacto') },
    ...(verCartera ? [{ id: 'ficha-cartera', titulo: t('Créditos y garantías') }] : []),
    ...(fichaCompleta ? [{ id: 'ficha-relacionados', titulo: t('Relacionados') }] : []),
    ...(verDirecciones ? [{ id: 'ficha-direcciones', titulo: t('Direcciones') }] : []),
    ...(mostrarArchivos ? [{ id: 'ficha-archivos', titulo: t('Archivos') }] : []),
    ...(consultarExternas ? [{ id: 'ficha-consultas-externas', titulo: t('Consultas externas') }] : []),
    ...(verRiesgo ? [{ id: 'riesgo-titulo', titulo: t('Riesgo') }] : []),
    ...(verSituacion ? [{ id: 'ficha-situacion-financiera', titulo: t('Situación financiera') }] : []),
    ...(verHabilitacion ? [{ id: 'ficha-productos', titulo: t('Productos') }] : []),
  ]
  const pedida = ubicacion.hash.slice(1)
  const seleccionada = secciones.some(({ id }) => id === pedida) ? pedida : 'ficha-identidad'
  // En el teléfono las pestañas se deslizan: la elegida (p. ej. por un enlace) debe quedar a la vista
  const barra = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const lista = barra.current
    const activa = lista?.querySelector<HTMLElement>('[data-state=active]')
    if (lista && activa) lista.scrollLeft = activa.offsetLeft - lista.offsetLeft - (lista.clientWidth - activa.offsetWidth) / 2
  }, [seleccionada])

  return (
    <div className="flex flex-col gap-6">
      <GestionCliente key={id} cliente={cliente} ref={acciones}>
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h1 className="text-3xl leading-tight font-bold tracking-tight break-words text-heading sm:text-[40px]">{nombreVisible(cliente)}</h1>
          <Badge variant={varianteEstado(cliente.estado)}>{esEstadoCliente(cliente.estado) ? t(cliente.estado) : cliente.estado}</Badge>
        </div>
      </GestionCliente>
      {verBuro && <Button asChild variant="outline" size="lg" className="h-auto min-h-9 w-fit max-w-full px-4 py-1.5 whitespace-normal"><Link to={`/creditos/solicitudes/${id}`}>
        <FileText aria-hidden />{t('Abrir solicitudes en Créditos')}
      </Link></Button>}

      <Tabs.Root value={seleccionada} activationMode="manual" className="min-w-0 rounded-2xl border border-border bg-card"
        onValueChange={valor => void navegar(
          { pathname: ubicacion.pathname, search: ubicacion.search, hash: `#${valor}` },
          { replace: true, preventScrollReset: true, state: ubicacion.state },
        )}>
      <Tabs.List aria-label={t('Secciones de la ficha')} ref={barra}
        className="flex gap-1 overflow-x-auto rounded-t-2xl border-b border-border bg-field p-2 [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden">
        {secciones.map((seccion) => (
          <Tabs.Trigger key={seccion.id} value={seccion.id}
            className="min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold whitespace-nowrap text-muted-foreground outline-none hover:text-heading focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-card data-[state=active]:text-heading data-[state=active]:shadow-sm">
            {seccion.titulo}
          </Tabs.Trigger>
        ))}
      </Tabs.List>

      <Seccion id="ficha-identidad" titulo={t("Identidad")} conservar={false}>
        {textoAyuda && <details className="rounded-lg border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{t('Ayuda')}</summary>
          <p className="mt-2 whitespace-pre-wrap break-words">{textoAyuda}</p>
        </details>}
        <dl className="grid gap-5 sm:grid-cols-2">
          <Dato etiqueta={t('Documento ({tipo})').replace('{tipo}', (Object.hasOwn(TIPO_DOCUMENTO_LABEL, cliente.tipoDocumento) ? t(TIPO_DOCUMENTO_LABEL[cliente.tipoDocumento]) : cliente.tipoDocumento))}>
            <CampoEnmascarado idCliente={id} campo="identificacion" valor={cliente.identificacion} etiqueta={t("el documento")} />
          </Dato>
          <Dato etiqueta={rotulo ? `${rotulo} · ${t('Tipo')}` : t('Tipo de cliente')}>{t(TIPO_CLIENTE_LABEL[cliente.tipoCliente])}</Dato>
          {cliente.tipoCliente === 'Natural' ? (
            <Dato etiqueta={t("Fecha de nacimiento")}>
              {cliente.fechaNacimientoEnmascarada
                ? <CampoEnmascarado idCliente={id} campo="fechaNacimiento" valor={cliente.fechaNacimientoEnmascarada} etiqueta={t("la fecha de nacimiento")} formatear={fechaVisible} />
                : t('Sin fecha registrada')}
            </Dato>
          ) : (
            <Dato etiqueta={t("Fecha de constitución")}>{cliente.fechaConstitucion ? fechaVisible(cliente.fechaConstitucion) : t('Fecha de constitución por verificar')}</Dato>
          )}
          <Dato etiqueta={t("Fecha de registro")}>{fechaVisible(cliente.fechaRegistro)}</Dato>
          <Dato etiqueta={t("Agencia de registro")}>
            {cliente.idAgenciaRegistro ? `${cliente.idAgenciaRegistro}${agencia ? ` · ${agencia.nombre}` : ''}` : t('Sin agencia registrada')}
          </Dato>
        </dl>
        {botonEditar(t('Editar datos de identidad'))}
        {fichaCompleta && verDocumentos && cliente.estado !== 'Eliminado' && (
          <CamposAdicionales recurso="clientes" idRecurso={id} />
        )}
      </Seccion>

      {verDocumentos && (
        <Seccion id="ficha-documentos" titulo={t("Documentos")}>
          <DocumentosCliente key={id} idCliente={id} editar={editarDocumentos && cliente.estado !== 'Eliminado'} />
        </Seccion>
      )}

      <Seccion id="ficha-contacto" titulo={t("Contacto")} conservar={false}>
        <dl className="grid gap-5 sm:grid-cols-2">
          {!permitidos.correos && cliente.email && (
            <Dato etiqueta={t("Correo electrónico")}>
              <CampoEnmascarado idCliente={id} campo="email" valor={cliente.email} etiqueta={t("el correo")} />
            </Dato>
          )}
          <Dato etiqueta={t("Celular")}>
            <CampoEnmascarado idCliente={id} campo="telefonoCelular" valor={cliente.telefonoCelular} etiqueta={t("el celular")} />
          </Dato>
          {cliente.telefonoConvencional && (
            <Dato etiqueta={t("Teléfono convencional")}>
              <CampoEnmascarado idCliente={id} campo="telefonoConvencional" valor={cliente.telefonoConvencional} etiqueta={t("el teléfono convencional")} />
            </Dato>
          )}
        </dl>
        {!permitidos.correos && contactoTutor && <div className="grid gap-1 rounded-xl border border-border bg-field px-4 py-3">
          <p className="text-sm text-muted-foreground">{t("Correo de contacto")}</p>
          {contactoTutor}
        </div>}
        {botonEditar(t('Editar teléfonos y correo principal'))}
        {permitidos.correos && <CorreosCliente key={id} cliente={cliente} puedeGestionar={permitidos.gestionarCorreos}
          contactoTutor={contactoTutor} />}
      </Seccion>

      {verDirecciones && (
        <Seccion id="ficha-direcciones" titulo={t("Direcciones")}>
          <GestionDirecciones
            idCliente={id}
            soloLectura={!gestion || cliente.estado === 'Eliminado'}
          />
        </Seccion>
      )}

      {fichaCompleta && <Seccion id="ficha-relacionados" titulo={t("Relacionados")}>
        {cliente.tipoCliente === 'Natural' && <TutorCliente
          key={`tutor-${id}`} id={id} titular={nombreVisible(cliente)} sinCorreoPropio={cliente.email === null}
          editable={editarFirmantes && cliente.estado !== 'Eliminado'}
        />}
        {cliente.tipoCliente === 'Juridico' && <RepresentacionCliente id={id} editable={editarFirmantes && cliente.estado !== 'Eliminado'} verArchivos={verArchivos} />}
        <FirmantesCliente key={id} id={id} editable={editarFirmantes && cliente.estado !== 'Eliminado'} />
        <VinculosPersonalesCliente key={`personales-${id}`} id={id} admiteConyuge={cliente.tipoCliente === 'Natural'}
          editable={editarFirmantes && cliente.estado !== 'Eliminado'} />
      </Seccion>}

      {verRiesgo && <Seccion id="riesgo-titulo">
        <GestionRiesgo key={`riesgo-${id}`} id={id} nombre={nombreVisible(cliente)} estado={cliente.estado} />
      </Seccion>}

      {verSituacion && (
        <Seccion id="ficha-situacion-financiera" titulo={t("Situación financiera")} conservar={false}>
          <SituacionFinanciera key={id} id={id} editable={editarSituacion} />
        </Seccion>
      )}

      {mostrarArchivos && (
        <Seccion id="ficha-archivos" titulo={t("Archivos")}>
          <ArchivosCliente key={`${id}-${verArchivos}-${subirArchivos}`} idCliente={id}
            puedeVer={verArchivos} puedeSubir={subirArchivos} />
        </Seccion>
      )}

      {consultarExternas && (
        <Seccion id="ficha-consultas-externas" titulo={t('Consultas externas')} conservar={false}>
          <ConsultasExternasCliente key={id} id={id} editable={editarExternas}
            verArchivos={verArchivos} juridico={cliente.tipoCliente !== 'Natural'}
            bloqueado={cliente.estado === 'Bloqueado'} />
        </Seccion>
      )}

      {verHabilitacion && (
        <Seccion id="ficha-productos" titulo={t("Productos")}>
          <IndicadorHabilitacion idCliente={id} />
        </Seccion>
      )}
      {verCartera && <Seccion id="ficha-cartera" titulo={t('Créditos y garantías')} conservar={false}>
        <CarteraCliente idCliente={id} />
      </Seccion>}
      </Tabs.Root>
    </div>
  )
}

function Seccion({ id, titulo, children, conservar = true }: {
  id: string; titulo?: string; children: ReactNode; conservar?: boolean
}) {
  const espanol = !['ficha-identidad', 'ficha-documentos', 'ficha-contacto', 'ficha-direcciones', 'ficha-archivos', 'ficha-consultas-externas', 'ficha-relacionados', 'ficha-cartera', 'riesgo-titulo', 'ficha-situacion-financiera', 'ficha-productos'].includes(id)

  return (
    <Tabs.Content value={id} forceMount={conservar ? true : undefined}
      className="flex min-w-0 flex-col gap-5 p-5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-[state=inactive]:hidden sm:p-6">
      {titulo && <h2 className="text-lg font-semibold text-heading">{titulo}</h2>}
      {espanol ? <TranslationScope.Provider value="es"><div lang="es" className="flex flex-col gap-5">{children}</div></TranslationScope.Provider> : children}
    </Tabs.Content>
  )
}

function Dato({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-muted-foreground">{etiqueta}</dt>
      <dd className="font-medium text-heading">{children}</dd>
    </div>
  )
}
