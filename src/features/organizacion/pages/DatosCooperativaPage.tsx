import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Building2, CircleAlert, LoaderCircle, Pencil, Plus } from 'lucide-react'

import { hasAnyRole, usePuedeFuncion, useAuthStore, usePermisos } from '@/features/auth'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import type { Message } from '@/shared/i18n/catalog'
import { Button } from '@/shared/ui'
import {
  accesoEntidad,
  ENTIDAD_KEY,
  mensajeErrorEntidad,
  esEntidadAusente,
  type Entidad,
  type EntidadPatch,
  type OperacionTerceros,
} from '@/features/organizacion/api/entidad'
import { PARAMETROS_ROLES } from '@/features/parametros/api/parametros.contract'
import { EncabezadoEntidad } from '@/features/organizacion/components/EncabezadoEntidad'
import { EntidadForm } from '@/features/organizacion/components/EntidadForm'
import { SolicitudTerceros } from '@/features/organizacion/components/SolicitudTerceros'
import { useActualizarEntidad, useEntidad } from '@/features/organizacion/hooks/useEntidad'
import { segmentoVigente, useSegmentos } from '@/features/organizacion/hooks/useSegmentos'
import { SegmentosEntidad } from '@/features/organizacion/components/SegmentosEntidad'
import { useCrearEntidad } from '@/features/organizacion/hooks/useCrearEntidad'
import { datosCrearEntidad, fechaEntidad, type EntidadForm as Valores } from '@/features/organizacion/lib/entidad-form'

export function DatosCooperativaPage() {
  const t = useTranslate()
  const language = useLanguage()
  const roles = useAuthStore((store) => store.user?.roles)
  const anterior = accesoEntidad(roles ?? [], usePermisos())
  const acceso = { consulta: usePuedeFuncion('entidad.consultar', anterior.consulta), edicion: usePuedeFuncion('entidad.editar', anterior.edicion) }
  const puedeCrear = usePuedeFuncion('entidad.crear', anterior.edicion)
  const cache = useQueryClient()
  const [baseEdicion, setBaseEdicion] = useState<Entidad | null>(null)
  const editando = baseEdicion !== null
  const [creando, setCreando] = useState(false)
  const [aviso, setAviso] = useState<Message | null>(null)
  const [terceros, setTerceros] = useState<Omit<OperacionTerceros, 'motivo'> | null>(null)
  const consulta = useEntidad(acceso.consulta, editando || creando)
  const segmentos = useSegmentos(acceso.consulta && !!consulta.data)
  const edicion = useActualizarEntidad()
  const alta = useCrearEntidad()
  const sinEntidad = !consulta.data && esEntidadAusente(consulta.error)

  async function crear(datos: Valores) {
    const resultado = await alta.registrar(datosCrearEntidad(datos))
    setCreando(false)
    setAviso(resultado === 'creada'
      ? 'La cooperativa se creó correctamente.'
      : 'La cooperativa ya está registrada. Mostramos sus datos actuales; no se ha creado otra ni se han sustituido sus datos.')
  }

  async function guardar(cambios: EntidadPatch) {
    if (!Object.keys(cambios).length) {
      setBaseEdicion(null)
      setAviso('No había cambios para guardar.')
      return
    }

    const { tipoCooperativa, referenciaAutorizacionTerceros, ...directos } = cambios
    if (Object.keys(directos).length) {
      await edicion.mutateAsync(directos)
      setAviso('Los datos de la cooperativa se guardaron correctamente.')
    }
    if (tipoCooperativa !== undefined || referenciaAutorizacionTerceros !== undefined) {
      setTerceros({
        tipoCooperativa: tipoCooperativa !== undefined ? tipoCooperativa : baseEdicion?.tipoCooperativa ?? null,
        referenciaAutorizacionTerceros: referenciaAutorizacionTerceros !== undefined
          ? referenciaAutorizacionTerceros
          : baseEdicion?.referenciaAutorizacionTerceros ?? null,
      })
    }
    setBaseEdicion(null)
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">
            {t('Datos de la cooperativa')}
          </h1>
          <p className="mt-2 text-base text-muted-foreground">
            {t('Consulta la información institucional y mantén actualizados sus datos.')}
          </p>
        </div>
        {acceso.consulta && hasAnyRole(roles ?? [], PARAMETROS_ROLES) && (
          <Button asChild variant="outline"><Link to="/parametros">{t('Parámetros')}</Link></Button>
        )}
        {acceso.edicion && consulta.isSuccess && consulta.data && !editando && !creando && (
          <Button
            className="min-h-11 rounded-xl"
            onClick={() => {
              void cache.cancelQueries({ queryKey: ENTIDAD_KEY })
              edicion.reset()
              setAviso(null)
              setTerceros(null)
              setBaseEdicion(consulta.data!)
            }}
          >
            <Pencil />
            {t('Editar datos')}
          </Button>
        )}
      </header>

      {terceros && <SolicitudTerceros cambio={terceros} cerrar={() => setTerceros(null)} />}

      {!acceso.consulta ? (
        <p role="alert" className="rounded-2xl border border-border bg-card p-6">
          {t('No tienes permiso para consultar los datos de la cooperativa.')}
        </p>
      ) : creando && puedeCrear ? (
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-8">
          <h2 className="mb-2 text-xl font-semibold text-heading">{t('Crear cooperativa')}</h2>
          <p className="mb-6 text-sm text-muted-foreground">
            {t('Registra la información institucional. Este paso se realiza una sola vez.')}
          </p>
          <EntidadForm
            modo="creacion"
            pendiente={alta.pendiente}
            error={alta.error}
            guardar={crear}
            cancelar={() => { setCreando(false); alta.reset() }}
          />
        </section>
      ) : consulta.isPending ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-border bg-card p-6 text-muted-foreground"
        >
          <LoaderCircle className="size-5 animate-spin" />
          {t('Cargando datos de la cooperativa…')}
        </p>
      ) : !editando && consulta.isError ? (
        <section
          role={sinEntidad ? 'status' : 'alert'}
          className="flex flex-col items-start gap-4 rounded-2xl border border-border bg-card p-6"
        >
          <Building2 className="size-8 text-muted-foreground" />
          <h2 className="text-xl font-semibold text-heading">
            {sinEntidad ? t('Configura tu cooperativa') : t('No pudimos cargar los datos')}
          </h2>
          <p className="text-sm text-muted-foreground">
            {sinEntidad
              ? (puedeCrear
                ? t('Todavía no se ha registrado la información institucional. Crea la cooperativa para consultar y actualizar sus datos.')
                : t('Todavía no se ha registrado la cooperativa. Solicita a un administrador que complete la configuración inicial.'))
              : mensajeErrorEntidad(consulta.error, false, language)}
          <CodigoSoporte error={sinEntidad ? null : consulta.error} /></p>
          {sinEntidad ? puedeCrear && (
            <Button
              className="min-h-11 rounded-xl"
              onClick={() => { alta.reset(); setAviso(null); setCreando(true) }}
            >
              <Plus />{t('Crear cooperativa')}
            </Button>
          ) : <Button
            variant="outline"
            disabled={consulta.isFetching}
            onClick={() => void consulta.refetch()}
          >
            {t('Reintentar')}
          </Button>}
        </section>
      ) : consulta.data && (
        <>
          {aviso && (
            <p role="status" className="rounded-xl border border-border bg-muted p-4 text-sm text-heading">
              {t(aviso)}
            </p>
          )}
          {editando && acceso.edicion ? (
            <section className="rounded-2xl border border-border bg-card p-5 sm:p-8">
              <h2 className="mb-5 text-xl font-semibold text-heading">
                {t('Editar información institucional')}
              </h2>
              <EntidadForm
                entidad={baseEdicion ?? consulta.data}
                segmentoFijado={segmentoVigente(segmentos.data) !== undefined}
                pendiente={edicion.isPending}
                error={edicion.error}
                guardar={guardar}
                cancelar={() => {
                  setBaseEdicion(null)
                  edicion.reset()
                }}
              />
            </section>
          ) : (
            <>
              <FichaEntidad entidad={consulta.data} />
              <SegmentosEntidad puedeRegistrar={acceso.edicion} />
            </>
          )}
        </>
      )}
    </div>
  )
}

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section
      aria-label={titulo}
      className="rounded-2xl border border-border bg-card p-5 sm:p-6"
    >
      <h2 className="mb-5 border-b border-border pb-3 text-lg font-semibold text-heading">
        {titulo}
      </h2>
      <dl className="grid gap-5 sm:grid-cols-2">{children}</dl>
    </section>
  )
}

function Dato({ label, valor }: { label: string; valor?: string | number | null }) {
  const t = useTranslate()
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-words text-base font-medium text-heading">
        {valor === null || valor === undefined || valor === '' ? t('Sin especificar') : valor}
      </dd>
    </div>
  )
}

function FichaEntidad({ entidad: e }: { entidad: Entidad }) {
  const t = useTranslate()
  const language = useLanguage()
  return (
    <>
      <EncabezadoEntidad entidad={e} />
      {e.estado === 'I' && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-border bg-muted p-4 text-sm"
        >
          <CircleAlert className="size-5 shrink-0" />
          {t('La cooperativa figura como inactiva en el registro institucional.')}
        </p>
      )}
      <Bloque titulo={t('Identificación institucional')}>
        <Dato label="RUC" valor={e.ruc} />
        <Dato label={t('Razón social')} valor={e.razonSocial} />
        <Dato label={t('Nombre comercial')} valor={e.nombreComercial} />
        <Dato label={t('Tipo de organización')} valor={e.tipoOrganizacion} />
        <Dato label={t('Código interno')} valor={e.codigoInterno} />
      </Bloque>
      <Bloque titulo={t('Información institucional')}>
        <Dato label={t('Segmento')} valor={e.segmento} />
        <Dato label={t('Número de resolución SEPS')} valor={e.numeroResolucionSeps} />
        <Dato label={t('Fecha de constitución')} valor={fechaEntidad(e.fechaConstitucion, language)} />
        <Dato label={t('Cooperativa abierta o cerrada')} valor={e.tipoCooperativa && t(e.tipoCooperativa)} />
        <Dato label={t('Autorización para operar con terceros')} valor={e.referenciaAutorizacionTerceros} />
      </Bloque>
      <Bloque titulo={t('Representación legal')}>
        <Dato label={t('Representante legal')} valor={e.representanteLegal} />
        <Dato label={t('Identificación del representante')} valor={e.identificacionRepresentante} />
      </Bloque>
      <Bloque titulo={t('Contacto')}>
        <Dato label={t('Dirección')} valor={e.direccion} />
        <Dato label={t('Teléfono')} valor={e.telefono} />
        <Dato label={t('Correo electrónico')} valor={e.email} />
        <Dato label={t('Sitio web')} valor={e.sitioWeb} />
      </Bloque>
      {([['Códigos por ente de control', e.codigosControl], ['Datos adicionales', e.datosAdicionales]] as const).map(([titulo, datos]) => datos && Object.keys(datos).length > 0 && (
        <Bloque key={titulo} titulo={t(titulo)}>
          {Object.entries(datos).map(([clave, valor]) => <Dato key={clave} label={clave} valor={valor} />)}
        </Bloque>
      ))}
      <section
        aria-label={t('Información del registro')}
        className="rounded-2xl border border-border bg-card p-5 sm:p-6"
      >
        <h2 className="mb-5 text-lg font-semibold text-heading">{t('Información del registro')}</h2>
        <dl className="grid gap-5 sm:grid-cols-2">
          <Dato label={t('Fecha de registro')} valor={fechaEntidad(e.fechaRegistro, language)} />
          <Dato label={t('Último modificador')} valor={t('Usuario interno #{id}', { id: e.modificadoPor })} />
        </dl>
      </section>
    </>
  )
}
