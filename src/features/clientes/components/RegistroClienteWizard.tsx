import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useBlocker } from 'react-router'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { CircleCheck, UserPlus } from 'lucide-react'

import {
  Aviso, AvisoRequiereAprobacion, Button, Dialog, DialogContent, DialogDescription,
  DialogFooter, DialogHeader, DialogTitle,
} from '@/shared/ui'
import { toApiError } from '@/shared/api'
import { usePermisos, usePuedeFuncion } from '@/features/auth'
import { registrarCliente, reincorporarCliente, type ClienteRegistrado, type EvaluacionAlta } from '@/features/clientes/api/registro-cliente'
import type { RiesgoCreate } from '@/features/clientes/api/riesgo'
import { comprobarDocumento } from '@/features/clientes/api/documentos-identidad'
import { consultarRequisitosAlta } from '@/features/clientes/api/tutores'
import { clasesAltaTemporal, iniciarAltaTemporal, subirAdjuntoAlta } from '@/features/clientes/api/archivos'
import { buscarParecidas } from '@/features/clientes/api/fichas-repetidas'
import { FichasParecidas } from '@/features/clientes/components/FichasParecidas'
import { RegistroStepper, type Paso } from '@/features/clientes/components/RegistroStepper'
import { DatosClienteStep } from '@/features/clientes/components/steps/DatosClienteStep'
import { ConfirmacionCorreoTutor, OrigenCorreo } from '@/features/clientes/components/ContactoTutor'
import { DireccionesStep } from '@/features/clientes/components/steps/DireccionesStep'
import { ActividadEconomicaStep } from '@/features/clientes/components/steps/ActividadEconomicaStep'
import { EvaluacionRiesgoForm } from '@/features/clientes/components/EvaluacionRiesgoForm'
import { ConsentimientoEmpresa, type AltaEmpresa } from '@/features/clientes/components/ConsentimientoEmpresa'
import { TutorAltaCliente, type BorradorTutor } from '@/features/clientes/components/steps/TutorAltaCliente'
import { mensajeErrorReincorporacion } from '@/features/clientes/lib/estado-presentacion'
import { esEstadoCliente } from '@/features/clientes/lib/consulta'
import { datosParecidos } from '@/features/clientes/lib/fichas-repetidas'
import { MENSAJE_CLIENTE_ELIMINADO } from '@/features/clientes/lib/reincorporacion'
import {
  ACTIVIDAD_VACIA,
  actividadSchema,
  DATOS_CLIENTE_VACIOS,
  datosClienteSchema,
  DIRECCIONES_VACIAS,
  direccionesSchema,
  type ActividadData,
  type ActividadInput,
  type DatosClienteData,
  type DatosClienteInput,
  type DireccionesData,
  type DireccionesInput,
  type RegistroClienteData,
} from '@/features/clientes/schemas/registro-cliente.schema'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'

const TUTOR_VACIO: BorradorTutor = {
  idClienteRelacionado: null, documento: '', fechaEfectiva: '', tipoRespaldo: '', referenciaRespaldo: '',
  documentoConsulta: { tipo: 'CED', numero: '', pais: '' },
}

const PASOS = [
  { titulo: 'Documento', descripcion: 'Comprobación de identidad' },
  { titulo: 'Datos del cliente', descripcion: 'Identificación y contacto' },
  { titulo: 'Direcciones', descripcion: 'Principal y adicionales' },
  { titulo: 'Actividad económica', descripcion: 'Actividad y consentimiento' },
  { titulo: 'Antecedentes', descripcion: 'LAFT, PEP y antecedentes' },
] as const satisfies readonly Paso[]
const PASOS_EMPRESA = [...PASOS.slice(0, 4), { titulo: 'Representación', descripcion: 'Facultades, firmas y respaldo' }]
const PASO_ANTECEDENTES = 4

export interface RegistroClienteWizardProps {
  initialError?: unknown
  initialIdSolicitud?: number | null
  initialPayload?: RegistroClienteData | null
}

/**
 * Un formulario por paso. Los tres viven aquí (no en cada paso) para conservar lo escrito al ir
 * y volver entre pasos; cada paso valida solo su esquema antes de avanzar.
 */
export function RegistroClienteWizard({
  initialError,
  initialIdSolicitud = null,
  initialPayload = null,
}: RegistroClienteWizardProps = {}) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const permisos = usePermisos()
  const puedeAdjuntar = usePuedeFuncion('clientes.archivos.alta', permisos.includes('clientesArchivosGestionar'))
  const [paso, setPaso] = useState(0)
  const [alcanzado, setAlcanzado] = useState(0)
  const [registro, setRegistro] = useState<ClienteRegistrado | null>(null)
  const [errorExterno, setErrorExterno] = useState<unknown>(initialError)
  const [idSolicitudReincorporacion, setIdSolicitudReincorporacion] = useState<number | null>(initialIdSolicitud)
  const [ultimoPayload, setUltimoPayload] = useState<RegistroClienteData | null>(initialPayload)
  const [tutor, setTutor] = useState(TUTOR_VACIO)
  const [revisionCorreo, setRevisionCorreo] = useState<string>()
  const [errorTutor, setErrorTutor] = useState('')
  const [mostrarAdjuntos, setMostrarAdjuntos] = useState(false)
  const [tramite, setTramite] = useState<string>()
  const [adjuntos, setAdjuntos] = useState<{ id: string; nombre: string; clase: string }[]>([])
  const [respaldoTutor, setRespaldoTutor] = useState('')
  const [claseAdjunto, setClaseAdjunto] = useState('')
  const [archivoAdjunto, setArchivoAdjunto] = useState<File>()
  const catalogoAdjuntos = useQuery({
    queryKey: ['clientes', 'clases-alta-temporal'],
    queryFn: ({ signal }) => clasesAltaTemporal(signal),
    enabled: puedeAdjuntar && mostrarAdjuntos,
    retry: false,
  })
  const cargaAdjunto = useMutation({
    mutationFn: async ({ archivo, clase }: { archivo: File; clase: string }) => {
      const idTramite = tramite ?? await iniciarAltaTemporal()
      setTramite(idTramite)
      const id = await subirAdjuntoAlta(idTramite, archivo, clase)
      return { id, nombre: archivo.name, clase }
    },
    retry: false,
    onSuccess: (adjunto) => {
      setAdjuntos((actual) => [...actual, adjunto])
      setArchivoAdjunto(undefined)
    },
  })

  const consultaDocumento = useMutation({ mutationFn: comprobarDocumento, retry: false })
  const [modoReincorporacion, setModoReincorporacion] = useState(false)
  const [avisosDocumento, setAvisosDocumento] = useState<string[]>([])
  const [coincidencia, setCoincidencia] = useState<Awaited<ReturnType<typeof comprobarDocumento>> | null>(null)

  // CLI-I02 · Lo último que se comparó sin parecidos o que la persona decidió registrar igual
  const [parecidosRevisados, setParecidosRevisados] = useState('')
  const parecidas = useMutation({ mutationFn: buscarParecidas, retry: false })
  const olvidarParecidas = () => { setParecidosRevisados(''); parecidas.reset() }

  const cache = useQueryClient()
  const guardado = useMutation({
    mutationFn: ({ solicitud, respaldosRepresentantes }: {
      solicitud: RegistroClienteData; respaldosRepresentantes?: Record<number, string>
    }) => registrarCliente(
      solicitud, tramite && adjuntos.length > 0 ? {
        tramite, adjuntos: adjuntos.map((a) => a.id),
        respaldoTutor: solicitud.tutor ? respaldoTutor : undefined,
        respaldosRepresentantes,
      } : undefined,
    ),
    retry: false,
    onSuccess: async (cliente) => {
      cache.setQueryData(['clientes', 'detalle', cliente.idCliente], cliente)
      await cache.invalidateQueries({ queryKey: ['clientes', 'busqueda'] })
    },
  })

  const reincorporacion = useMutation({
    mutationFn: reincorporarCliente,
    retry: false,
    onSuccess: (solicitud) => {
      setIdSolicitudReincorporacion(solicitud.idSolicitud)
    },
  })

  const mensajeReincorporacion = reincorporacion.error
    ? mensajeErrorReincorporacion(reincorporacion.error, localize)
    : null
  const errorActivo = guardado.error ?? errorExterno
  const errorGuardado = errorActivo ? toApiError(errorActivo) : null
  const esClienteEliminado = errorGuardado?.code === 'CLIENTE_ELIMINADO'

  const inicioRef = useRef<HTMLDivElement>(null)

  const datosForm = useForm<DatosClienteInput, unknown, DatosClienteData>({
    resolver: zodResolver(datosClienteSchema),
    defaultValues: DATOS_CLIENTE_VACIOS,
  })
  const direccionesForm = useForm<DireccionesInput, unknown, DireccionesData>({
    resolver: zodResolver(direccionesSchema),
    defaultValues: DIRECCIONES_VACIAS,
  })
  const actividadForm = useForm<ActividadInput, unknown, ActividadData>({
    resolver: zodResolver(actividadSchema),
    defaultValues: ACTIVIDAD_VACIA,
  })
  const [tipoCliente, fechaNacimiento] = useWatch({
    control: datosForm.control, name: ['tipoCliente', 'fechaNacimiento'],
  })
  const requierePolitica = !modoReincorporacion && tipoCliente === 'NATURAL'
  const requisitos = useQuery({
    queryKey: ['clientes', 'requisitos-alta'],
    queryFn: ({ signal }) => consultarRequisitosAlta(signal),
    enabled: requierePolitica && paso >= 1 && !registro,
  })
  const politica = requisitos.data
  const edad = politica && fechaNacimiento
    ? Number(politica.fechaActual.slice(0, 4)) - Number(fechaNacimiento.slice(0, 4))
      - Number(politica.fechaActual.slice(5) < fechaNacimiento.slice(5))
    : null
  const esMenor = requierePolitica && politica && edad !== null && edad < politica.edadMayoria
  const usaCorreoTutor = useWatch({ control: datosForm.control, name: 'usaCorreoTutor' }) === true
  const [nombres, apellidos] = useWatch({ control: datosForm.control, name: ['nombres', 'apellidos'] })
  const nombreBorrador = [nombres, apellidos].filter(Boolean).join(' ') || t('el cliente')
  const puedeDelegar = Boolean(esMenor) && !modoReincorporacion
  const datosTutor = esMenor && tutor.idClienteRelacionado !== null && tutor.fechaEfectiva
    && tutor.fechaEfectiva >= fechaNacimiento && tutor.fechaEfectiva <= politica.fechaActual
    && tutor.tipoRespaldo.trim() && tutor.referenciaRespaldo.trim()
    ? {
      idClienteRelacionado: tutor.idClienteRelacionado, fechaEfectiva: tutor.fechaEfectiva,
      tipoRespaldo: tutor.tipoRespaldo.trim(), referenciaRespaldo: tutor.referenciaRespaldo.trim(),
      ...(usaCorreoTutor && revisionCorreo ? { revisionCorreoTutor: revisionCorreo } : {}),
    }
    : undefined
  const validarTutor = () => {
    if (requierePolitica && !politica) return false
    if (esMenor && !datosTutor) {
      setErrorTutor('Selecciona al tutor, indica su respaldo y usa una fecha entre el nacimiento del menor y hoy.')
      return false
    }
    if (usaCorreoTutor && (!puedeDelegar || !revisionCorreo)) {
      setErrorTutor('Confirma el correo del tutor en Contacto o selecciona Correo propio.')
      return false
    }
    return true
  }

  const irA = (indice: number) => {
    setPaso(indice)
    setAlcanzado((anterior) => Math.max(anterior, indice))
    inicioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  /** false si hay fichas parecidas por revisar: su aviso queda en el paso de datos */
  const parecidosResueltos = async (revisados = parecidosRevisados) => {
    const datos = modoReincorporacion ? null : datosParecidos(datosClienteSchema.parse(datosForm.getValues()))
    if (!datos || JSON.stringify(datos) === revisados) return true
    try {
      if ((await parecidas.mutateAsync(datos)).length > 0) return false
      setParecidosRevisados(JSON.stringify(datos))
      return true
    } catch {
      return false
    }
  }

  const continuarDatos = async (revisados?: string) => {
    if (validarTutor() && await parecidosResueltos(revisados)) irA(2)
  }

  /** Registra igual: si los datos cambiaron desde el aviso, se vuelven a comparar */
  const seguirConParecidas = () => {
    const revisados = JSON.stringify(parecidas.variables)
    setParecidosRevisados(revisados)
    void datosForm.handleSubmit(() => continuarDatos(revisados))()
  }

  const verificarDocumento = async (documento: Parameters<typeof comprobarDocumento>[0]) => {
    if (cargaAdjunto.isPending) return
    setTramite(undefined)
    setAdjuntos([])
    setArchivoAdjunto(undefined)
    setMostrarAdjuntos(false)
    cargaAdjunto.reset()
    setTutor(TUTOR_VACIO)
    setRevisionCorreo(undefined)
    datosForm.setValue('usaCorreoTutor', false)
    setErrorTutor('')
    olvidarParecidas()
    setCoincidencia(null)
    setModoReincorporacion(false)
    setAvisosDocumento([])
    try {
      const resultado = await consultaDocumento.mutateAsync(documento)
      if (resultado.existe || !resultado.valida) {
        setAlcanzado(0)
        setCoincidencia(resultado)
      }
      else {
        setAvisosDocumento(resultado.advertencias)
        irA(1)
      }
    } catch {
      // Los datos permanecen en el formulario para reintentar.
    }
  }

  /** true si el alta (o la solicitud de reincorporación) quedó registrada */
  const registrar = async (actividad: ActividadData, riesgo?: RiesgoCreate, empresa?: AltaEmpresa,
    respaldosRepresentantes?: Record<number, string>): Promise<boolean> => {
    if (guardado.isPending || reincorporacion.isPending || cargaAdjunto.isPending) return false
    // Si se editó un paso anterior desde el indicador, se vuelve a validar antes de enviar
    if (!(await datosForm.trigger())) { irA(1); return false }
    if (!validarTutor()) { irA(1); return false }
    if (!(await parecidosResueltos())) { irA(1); return false }
    if (!(await direccionesForm.trigger())) { irA(2); return false }

    const solicitud: RegistroClienteData = {
      cliente: { ...datosClienteSchema.parse(datosForm.getValues()), ...actividad },
      direcciones: direccionesSchema.parse(direccionesForm.getValues()).direcciones,
      ...(datosTutor ? { tutor: datosTutor } : {}),
      ...(empresa ? { empresa } : {}),
      ...(riesgo ? { riesgo } : {}),
    }
    setUltimoPayload(solicitud)
    setErrorExterno(null)
    setIdSolicitudReincorporacion(null)
    reincorporacion.reset()
    try {
      if (modoReincorporacion) {
        await reincorporacion.mutateAsync(solicitud)
        return true
      }
      const cliente = await guardado.mutateAsync({ solicitud, respaldosRepresentantes })
      setRegistro(cliente)
      irA(PASOS.length)
      return true
    } catch {
      // La mutación presenta el error sin limpiar los formularios.
      return false
    }
  }

  const registrarConAntecedentes = async (riesgo: RiesgoCreate) => {
    const actividad = actividadSchema.safeParse(actividadForm.getValues())
    if (!actividad.success) { irA(3); throw new Error('Revisa la actividad económica.') }
    // El formulario de antecedentes reabre su confirmación si el registro no se completó
    if (!(await registrar(actividad.data, riesgo))) throw new Error('No se registró el cliente.')
  }

  const solicitarReincorporacion = async () => {
    if (reincorporacion.isPending) return
    // Sin la verificación de antecedentes aún no hay solicitud: se completa en su paso
    if (!ultimoPayload?.riesgo && tipoCliente !== 'JURIDICO') {
      setErrorExterno(null)
      guardado.reset()
      setModoReincorporacion(true)
      irA(PASO_ANTECEDENTES)
      return
    }
    if (!ultimoPayload) return
    try {
      const solicitud = await reincorporacion.mutateAsync(ultimoPayload)
      setIdSolicitudReincorporacion(solicitud.idSolicitud)
    } catch {
      // El error de la reincorporación se muestra en pantalla.
    }
  }

  const nuevoRegistro = () => {
    setTutor(TUTOR_VACIO)
    setErrorTutor('')
    olvidarParecidas()
    datosForm.reset(DATOS_CLIENTE_VACIOS)
    direccionesForm.reset(DIRECCIONES_VACIAS)
    actividadForm.reset(ACTIVIDAD_VACIA)
    setRegistro(null)
    guardado.reset()
    reincorporacion.reset()
    setErrorExterno(null)
    setIdSolicitudReincorporacion(null)
    setUltimoPayload(null)
    setCoincidencia(null)
    setModoReincorporacion(false)
    consultaDocumento.reset()
    setAlcanzado(0)
    irA(0)
  }

  const ocupado = guardado.isPending || reincorporacion.isPending || consultaDocumento.isPending || parecidas.isPending
  const avisarParecidas = (parecidas.isError || Boolean(parecidas.data?.length))
    && JSON.stringify(parecidas.variables) !== parecidosRevisados
  const enviando = guardado.isPending || reincorporacion.isPending
  const { isDirty: datosPendientes } = datosForm.formState
  const { isDirty: direccionesPendientes } = direccionesForm.formState
  const { isDirty: actividadPendiente } = actividadForm.formState
  const tutorPendiente = Boolean(
    tutor.idClienteRelacionado !== null || tutor.fechaEfectiva || tutor.tipoRespaldo || tutor.referenciaRespaldo ||
    tutor.documentoConsulta.tipo !== TUTOR_VACIO.documentoConsulta.tipo ||
    tutor.documentoConsulta.numero || tutor.documentoConsulta.pais,
  )
  const protegerSalida = !registro && idSolicitudReincorporacion === null &&
    (datosPendientes || direccionesPendientes || actividadPendiente || tutorPendiente || enviando)
  const salida = useBlocker(({ currentLocation, nextLocation }) =>
    protegerSalida && currentLocation.pathname !== nextLocation.pathname,
  )

  useEffect(() => {
    if (!protegerSalida) return
    const avisar = (evento: BeforeUnloadEvent) => {
      evento.preventDefault()
      evento.returnValue = ''
    }
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [protegerSalida])

  useEffect(() => {
    if (!protegerSalida && salida.state === 'blocked') salida.reset()
  }, [protegerSalida, salida])

  return (
    <div ref={inicioRef} className="flex scroll-mt-6 flex-col gap-8">
      <fieldset disabled={ocupado} className="flex min-w-0 flex-col gap-8" aria-busy={ocupado}>
      <RegistroStepper pasos={tipoCliente === 'JURIDICO' ? PASOS_EMPRESA : PASOS} actual={paso} alcanzado={paso === 0 ? 0 : alcanzado} onSelect={(indice) => { if (paso !== 0 || indice === 0) irA(indice) }} />

      <section className="rounded-3xl border border-border bg-card p-6 not-dark:shadow-xl not-dark:shadow-brand-ink/5 sm:p-10">
        {paso === 0 && (
          <>
            <DatosClienteStep form={datosForm} soloDocumento verificar={verificarDocumento} onNext={() => irA(2)} />
            {consultaDocumento.isPending && <p role="status">{t('Comprobando documento…')}</p>}
            {consultaDocumento.isError && <Aviso tono="error" error={consultaDocumento.error}>{toApiError(consultaDocumento.error).message}</Aviso>}
            {coincidencia && (
              <Aviso tono="info">
                <p>{coincidencia.tipoCoincidencia === 'EQUIVALENCIA'
                  ? t('Encontramos una ficha por la equivalencia entre cédula y RUC.')
                  : coincidencia.mensaje}</p>
                {coincidencia.reincorporable && coincidencia.tipoCoincidencia === 'EXACTA' && (
                  <Button type="button" variant="outline" onClick={() => {
                    setModoReincorporacion(true)
                    irA(1)
                  }}>{t('Preparar reincorporación')}</Button>
                )}
                {coincidencia.idCliente && <Link className="text-link underline" to={'/clientes-busqueda/' + coincidencia.idCliente}>{t('Abrir ficha existente')}</Link>}
              </Aviso>
            )}
          </>
        )}
         {paso === 1 && (
          <>
            {avisosDocumento.length > 0 && <Aviso tono="info">{avisosDocumento.join(' ')}</Aviso>}
            {requierePolitica && requisitos.isPending && <p role="status">{t('Consultando requisitos del registro…')}</p>}
            {requierePolitica && requisitos.isError && <Aviso tono="error" error={requisitos.error}>
              {t('No se pudo consultar la mayoría de edad.')}
              <Button type="button" variant="outline" onClick={() => void requisitos.refetch()}>{t('Reintentar')}</Button>
            </Aviso>}
            <DatosClienteStep form={datosForm} onNext={() => void continuarDatos()}
              usaCorreoTutor={puedeDelegar && usaCorreoTutor}
              correoTutor={(puedeDelegar || usaCorreoTutor) && <div className="grid gap-3">
                {puedeDelegar && <OrigenCorreo delegado={usaCorreoTutor} cambiar={delegado => {
                  datosForm.setValue('usaCorreoTutor', delegado, { shouldDirty: true, shouldValidate: true })
                  setRevisionCorreo(undefined)
                }} />}
                {!puedeDelegar && usaCorreoTutor && <Button type="button" variant="outline" onClick={() => {
                  datosForm.setValue('usaCorreoTutor', false, { shouldDirty: true, shouldValidate: true })
                  setRevisionCorreo(undefined)
                }}>{t('Usar correo propio')}</Button>}
                {puedeDelegar && usaCorreoTutor && <ConfirmacionCorreoTutor
                  tutor={tutor.idClienteRelacionado} revision={revisionCorreo} cambiar={setRevisionCorreo} />}
              </div>}
              tutor={esMenor && politica && <>
                <TutorAltaCliente datos={tutor} fechaActual={politica.fechaActual}
                  invalidarCorreo={() => setRevisionCorreo(undefined)} cambiar={actualizar => {
                  setTutor(actualizar)
                  setErrorTutor('')
                }} />
              </>}
            />
            {errorTutor && <p role="alert" className="text-destructive">{localize(errorTutor)}</p>}
            {avisarParecidas && <FichasParecidas fichas={parecidas.data ?? []} error={parecidas.error}
              reintentar={() => void datosForm.handleSubmit(() => continuarDatos())()} seguir={seguirConParecidas} />}
          </>
        )}
        {paso === 2 && <DireccionesStep form={direccionesForm} onBack={() => irA(1)} onNext={() => irA(3)} />}
        {paso === 3 && <ActividadEconomicaStep form={actividadForm} onBack={() => irA(2)}
          submitLabel={tipoCliente === 'JURIDICO' ? 'Continuar a representación' : 'Continuar a antecedentes'}
          onSubmit={async () => irA(PASO_ANTECEDENTES)} />}
        {paso === PASO_ANTECEDENTES && puedeAdjuntar && !modoReincorporacion && (
          <section className="flex flex-col gap-3" aria-label={t('Documentos de respaldo')}>
            <Button type="button" variant="outline" onClick={() => setMostrarAdjuntos(true)} disabled={mostrarAdjuntos}>
              {t('Adjuntar documentos al alta')}
            </Button>
            {mostrarAdjuntos && (
              <>
                {catalogoAdjuntos.isPending && <p role="status">{t('Cargando clases de documento…')}</p>}
                {catalogoAdjuntos.isError && <p role="alert">{mensajeErrorReincorporacion(catalogoAdjuntos.error, localize)}<CodigoSoporte error={catalogoAdjuntos.error} /></p>}
                {catalogoAdjuntos.data && (
                  <>
                    <label className="flex flex-col gap-1">
                      {t('Clase de documento')}
                      <select value={claseAdjunto} onChange={(event) => setClaseAdjunto(event.target.value)}>
                        <option value="">{t('Selecciona una clase')}</option>
                        {catalogoAdjuntos.data.clases.map((c) => <option key={c.codigo} value={c.codigo}>{c.nombre}</option>)}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      {t('Archivo de respaldo')}
                      <input type="file" key={adjuntos.length} accept="application/pdf,image/jpeg,image/png" onChange={(event) => setArchivoAdjunto(event.target.files?.[0])} />
                    </label>
                    <Button type="button" variant="outline" disabled={!archivoAdjunto || !claseAdjunto || cargaAdjunto.isPending || guardado.isPending || adjuntos.length >= 32}
                      onClick={() => { if (archivoAdjunto) cargaAdjunto.mutate({ archivo: archivoAdjunto, clase: claseAdjunto }) }}>
                      {t(cargaAdjunto.isPending ? 'Analizando archivo…' : 'Cargar respaldo')}
                    </Button>
                    {cargaAdjunto.isError && <p role="alert">{mensajeErrorReincorporacion(cargaAdjunto.error, localize)}<CodigoSoporte error={cargaAdjunto.error} /></p>}
                    {adjuntos.length > 0 && <ul aria-label={t('Respaldos cargados')}>{adjuntos.map((a) => <li key={a.id}>{a.nombre}</li>)}</ul>}
                    {datosTutor && adjuntos.some(a => a.clase === 'RESPALDO_TUTOR') &&
                      <label className="flex flex-col gap-1">
                        {t('Respaldo del tutor')}
                        <select value={respaldoTutor} onChange={event => setRespaldoTutor(event.target.value)}>
                          <option value="">{t('Sin archivo vinculado')}</option>
                          {adjuntos.filter(a => a.clase === 'RESPALDO_TUTOR').map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                        </select>
                      </label>}
                  </>
                )}
              </>
            )}
          </section>
        )}
        {tipoCliente === 'JURIDICO' && !modoReincorporacion && (
          <div hidden={paso !== PASO_ANTECEDENTES}>
            <ConsentimientoEmpresa temporales={adjuntos.filter(a => a.clase === 'NOMBRAMIENTO')} volver={() => irA(3)} guardar={async (empresa, respaldos) => {
              const actividad = actividadSchema.safeParse(actividadForm.getValues())
              if (!actividad.success) { irA(3); return false }
              return registrar(actividad.data, undefined, empresa, respaldos)
            }} />
          </div>
        )}
        {paso === PASO_ANTECEDENTES && tipoCliente === 'NATURAL' && !(modoReincorporacion && idSolicitudReincorporacion !== null) && (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-xl font-semibold text-heading">{t('Verificación de antecedentes')}</h2>
              <p className="text-sm text-muted-foreground">
                {t('LAFT evalúa el riesgo de lavado de activos y financiamiento del terrorismo; PEP identifica a personas expuestas políticamente.')}{' '}
                {t(modoReincorporacion
                  ? 'Se envía junto con la reincorporación: una sola aprobación resuelve ambas.'
                  : 'El resultado decide si el cliente queda activo.')}
              </p>
            </div>
            <EvaluacionRiesgoForm alta reincorporacion={modoReincorporacion} nombre={nombreBorrador} ocupado={enviando}
              error={modoReincorporacion && mensajeReincorporacion !== null ? new Error(mensajeReincorporacion) : null}
              guardar={registrarConAntecedentes} cancelar={() => irA(3)} />
          </div>
        )}
        {guardado.isPending && <p role="status" className="mt-4 text-sm text-muted-foreground">{t('Guardando cliente…')}</p>}
        {reincorporacion.isPending && <p role="status" className="mt-4 text-sm text-muted-foreground">{t('Solicitando reincorporación…')}</p>}

        {idSolicitudReincorporacion !== null && (
          <div className="mt-6">
            <AvisoRequiereAprobacion idSolicitud={idSolicitudReincorporacion} />
            {modoReincorporacion && <Button type="button" variant="outline" className="mt-4" onClick={nuevoRegistro}>{t('Registrar otro cliente')}</Button>}
          </div>
        )}

        {esClienteEliminado && idSolicitudReincorporacion === null && (
          <div className="mt-6">
            <Aviso tono="info">
              <p>{t(MENSAJE_CLIENTE_ELIMINADO)}</p>
              <div>
                <Button
                  type="button"
                  onClick={solicitarReincorporacion}
                  disabled={ocupado}
                >
                  {t('Solicitar reincorporación')}
                </Button>
              </div>
            </Aviso>
            {reincorporacion.isError && (
              <div className="mt-4">
                <Aviso tono="error" error={reincorporacion.error}>{mensajeReincorporacion}</Aviso>
              </div>
            )}
          </div>
        )}

        {Boolean(errorActivo) && !esClienteEliminado && !registro && (
          <div className="mt-6">
            <Aviso tono="error" error={errorActivo}>
              {mensajeErrorReincorporacion(errorActivo, localize)}
              <Link to="/clientes-busqueda" className="font-semibold underline">
                {t('Consultar clientes')}
              </Link>
            </Aviso>
          </div>
        )}

        {registro && <RegistroCompletado registro={registro} conTutor={Boolean(ultimoPayload?.tutor)} onNuevo={nuevoRegistro} />}
      </section>
      </fieldset>
      {salida.state === 'blocked' && (
        <Dialog open onOpenChange={abierto => { if (!abierto) salida.reset() }}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>{enviando ? t('Guardado en curso') : t('Tienes datos sin guardar')}</DialogTitle>
              <DialogDescription>
                {enviando
                  ? t('Espera a que termine el envío antes de salir del registro.')
                  : t('Si sales del registro, se perderán los datos ingresados.')}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => salida.reset()}>{t('Seguir editando')}</Button>
              {!enviando && (
                <Button type="button" variant="destructive" onClick={() => salida.proceed()}>{t('Salir sin guardar')}</Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}

const MENSAJE_EVALUACION: Record<EvaluacionAlta['estado'], string> = {
  REGISTRADA: '',
  EN_REVISION: ' La verificación requiere la aprobación de un supervisor (PEP o antecedente alto); el cliente queda pendiente hasta entonces.',
  NO_REGISTRADA: ' No se pudo registrar la verificación de antecedentes: complétala desde la ficha del cliente; todavía no está activo.',
}

function mensajeEvaluacion(cliente: ClienteRegistrado) {
  const evaluacion = cliente.evaluacionRiesgo
  if (evaluacion.codigo === 'EVALUAR_DESDE_FICHA') return ' La empresa queda pendiente. Completa la verificación de antecedentes desde su ficha.'
  if (evaluacion.estado !== 'REGISTRADA') return MENSAJE_EVALUACION[evaluacion.estado]
  if (evaluacion.resultado === 'Rechazado') return ' La verificación de antecedentes no permite habilitar al cliente.'
  if (cliente.estado === 'Activo') return ' La verificación de antecedentes lo habilitó: el cliente queda activo.'
  return ' La verificación quedó registrada; el cliente aún no está activo (revisa sus documentos en la ficha).'
}

export function RegistroCompletado({ registro: cliente, conTutor, onNuevo }: { registro: ClienteRegistrado; conTutor: boolean; onNuevo: () => void }) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const { direcciones } = cliente
  const nombre = cliente.razonSocial ?? `${cliente.nombres} ${cliente.apellidos ?? ''}`
  const [confirmacion, cierre] = t('El backend confirmó el registro de {cliente}.').split('{cliente}')

  const resumen = [
    { label: cliente.tipoDocumento === 'P' ? t('Pasaporte') : cliente.tipoDocumento === 'C' ? t('Cédula') : cliente.tipoDocumento === 'R' ? t('RUC') : cliente.tipoDocumento, valor: cliente.identificacion },
    { label: t('Tipo de cliente'), valor: cliente.tipoCliente === 'Natural' ? t('Persona natural') : t('Persona jurídica') },
    { label: t('Estado'), valor: esEstadoCliente(cliente.estado) ? t(cliente.estado) : cliente.estado },
    { label: t('Correo'), valor: cliente.email ?? t('Correo del tutor') },
  ]

  return (
    <div role="status" className="flex flex-col items-center gap-6 py-6 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-primary/15 text-link">
        <CircleCheck className="size-8" />
      </span>
      <div className="flex flex-col gap-2">
        <h2 className="text-2xl font-bold text-heading">{t('Cliente registrado')}</h2>
        <p className="max-w-md text-muted-foreground">
          {confirmacion}<span className="font-semibold text-heading">{nombre}</span>{cierre}{' '}
          {localize(mensajeEvaluacion(cliente).trim())}
        </p>
        {conTutor && <p className="max-w-md font-medium text-heading">{t('Para que opere las cuentas del menor, autorízalo en cada cuenta (pestaña Autorizados).')}</p>}
      </div>

      <dl className="grid w-full max-w-lg gap-px overflow-hidden rounded-2xl border border-border bg-border text-left sm:grid-cols-2">
        {resumen.map(({ label, valor }) => (
          <div key={label} className="flex flex-col gap-0.5 bg-field px-4 py-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="truncate font-medium text-heading">{valor}</dd>
          </div>
        ))}
        <div className="flex flex-col gap-2 bg-field px-4 py-3 sm:col-span-2">
          <dt className="text-xs text-muted-foreground">{t('Direcciones')}</dt>
          <dd className="flex flex-col gap-2 text-heading">
            <span className="font-medium">{direcciones.length} {direcciones.length === 1 ? t('dirección') : t('direcciones')}</span>
            <ul className="flex flex-col gap-2 text-sm">
              {direcciones.map((direccion) => (
                <li key={direccion.idDireccion} className="wrap-break-word">
                  <span className="font-medium">
                    {direccion.tipoDireccion === 'Domicilio' || direccion.tipoDireccion === 'Trabajo' || direccion.tipoDireccion === 'Correspondencia' || direccion.tipoDireccion === 'Otra' ? t(direccion.tipoDireccion) : direccion.tipoDireccion}
                  </span>
                  {direccion.esPrincipal && <span className="font-medium">{' ' + t('(principal)')}</span>}
                  {' · '}{direccion.calleDireccion}
                  {direccion.sector && <span className="text-muted-foreground"> · {direccion.sector}</span>}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      </dl>

      <Button asChild className="h-[52px] rounded-xl px-8 text-base"><Link to={`/clientes-busqueda/${cliente.idCliente}`}>{t('Ver cliente registrado')}</Link></Button>
      <Button variant="outline" onClick={onNuevo} className="h-[52px] rounded-xl px-8 text-base font-semibold">
        <UserPlus />
        {t('Registrar otro cliente')}
      </Button>
    </div>
  )
}
