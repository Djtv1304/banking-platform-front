import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useRef, useState, type RefObject } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { listarArchivos } from '@/features/clientes/api/archivos'
import { usePuedeFuncion, usePermisos } from '@/features/auth'
import { Button, FechaInput, Input } from '@/shared/ui'
import { DialogoFicha } from '@/features/clientes/components/DialogoFicha'
import { Field, fieldClassName } from '@/features/clientes/components/form-fields'
import { consultarTutor, guardarTutor, type AltaTutor, type Tutor } from '@/features/clientes/api/tutores'
import { useTiposRelacion } from '@/features/clientes/api/tipos-relacion'
import { SelectorPersona, type PersonaRelacionada } from '@/features/clientes/components/FirmantesCliente'
import { formatearFecha } from '@/features/clientes/lib/consulta'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { ConfirmacionCorreoTutor } from '@/features/clientes/components/ContactoTutor'

const fechaEcuador = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Guayaquil' })
const formatosRegistro = {
  'es-EC': new Intl.DateTimeFormat('es-EC', { timeZone: 'America/Guayaquil', dateStyle: 'short', timeStyle: 'short' }),
  'en-US': new Intl.DateTimeFormat('en-US', { timeZone: 'America/Guayaquil', dateStyle: 'short', timeStyle: 'short' }),
}

function registro(valor: string, locale: keyof typeof formatosRegistro) {
  // SQL guarda UTC y devuelve timestamps sin zona en algunos entornos.
  const utc = /(?:Z|[+-]\d\d:\d\d)$/.test(valor) ? valor : `${valor}Z`
  const fecha = new Date(utc)
  return Number.isNaN(fecha.getTime()) ? valor : formatosRegistro[locale].format(fecha)
}

const conDocumento = (nombre: string, documento?: string | null) => documento ? `${nombre} · ${documento}` : nombre

/** Última revisión antes de guardar: con el documento, dos personas homónimas no se confunden */
export function ResumenCambioTutor({ titular, documento, anterior, nuevo, datos, sinCorreoPropio }: {
  titular: string
  documento?: string
  anterior?: Tutor
  nuevo: PersonaRelacionada
  datos: AltaTutor
  sinCorreoPropio: boolean
}) {
  const t = useTranslate()
  const locale = LOCALES[useLanguage()]
  return (
    <dl className="grid gap-2 rounded-lg bg-muted p-4">
      <div><dt className="font-medium">{t('Cliente')}</dt><dd>{conDocumento(titular, documento)}</dd></div>
      {anterior && <div><dt className="font-medium">{t('Tutor anterior')}</dt><dd>{conDocumento(anterior.nombre, anterior.identificacion)}</dd></div>}
      <div><dt className="font-medium">{t('Tutor nuevo')}</dt><dd>{conDocumento(nuevo.nombre, nuevo.identificacion)}</dd></div>
      <div><dt className="font-medium">{t('Representa desde')}</dt><dd>{formatearFecha(datos.fechaEfectiva, locale)}</dd></div>
      <div><dt className="font-medium">{t('Respaldo')}</dt><dd>{datos.tipoRespaldo} · {datos.referenciaRespaldo}</dd></div>
      {sinCorreoPropio && <div><dt className="font-medium">{t('Contacto')}</dt><dd>{datos.revisionCorreoTutor
        ? t('Se usará el correo confirmado del nuevo tutor.') : t('Quedará pendiente de confirmar.')}</dd></div>}
    </dl>
  )
}

function FormularioTutor({ id, titular, documento, vigente, disparador, cancelar, guardado, sinCorreoPropio, fechaActual }: {
  id: number
  titular: string
  documento?: string
  vigente?: Tutor
  disparador: RefObject<HTMLButtonElement | null>
  cancelar: () => void
  guardado: () => void
  sinCorreoPropio: boolean
  fechaActual?: string
}) {
  const t = useTranslate()
  const locale = LOCALES[useLanguage()]
  const fechaVisible = (valor: string) => formatearFecha(valor, locale)
  const [persona, elegir] = useState<PersonaRelacionada | null>(null)
  const [revisionCorreo, setRevisionCorreo] = useState<string>()
  const [fecha, setFecha] = useState('')
  const [tipo, setTipo] = useState('')
  const [referencia, setReferencia] = useState('')
  const [archivoAlta, setArchivoAlta] = useState('')
  const [archivoFin, setArchivoFin] = useState('')
  const permisos = usePermisos()
  const verArchivos = usePuedeFuncion('clientes.archivos.consultar', permisos.includes('clientesArchivosConsultar'))
  const archivos = useQuery({ queryKey: ['clientes', id, 'archivos'], queryFn: ({ signal }) => listarArchivos(id, signal), enabled: verArchivos })
  const respaldos = archivos.data?.archivos.filter(a => a.claseDocumento === 'RESPALDO_TUTOR' && a.estadoAnalisis === 'Limpio') ?? []
  const [confirmacion, setConfirmacion] = useState<AltaTutor | null>(null)
  const mutacion = useMutation({
    mutationFn: (datos: AltaTutor) => guardarTutor(id, datos, vigente?.idRelacion ?? null, archivoFin ? Number(archivoFin) : undefined),
    onSuccess: guardado,
    retry: false,
  })
  const fechaHoy = fechaActual ?? fechaEcuador.format(new Date())
  const futura = fecha > fechaHoy
  const valida = z.iso.date().safeParse(fecha).success && !futura
  return (
    <DialogoFicha titulo={vigente ? t('Cambiar tutor') : t('Registrar tutor')} descripcion={titular}
      disparador={disparador} cerrar={cancelar} ocupado={mutacion.isPending}>
      <form onSubmit={e => {
        e.preventDefault()
        if (confirmacion) {
          if (!mutacion.isPending) mutacion.mutate(confirmacion)
        } else if (persona && valida && tipo.trim() && referencia.trim()) {
          setConfirmacion({
            idClienteRelacionado: persona.id,
            fechaEfectiva: fecha,
            tipoRespaldo: tipo.trim(),
            referenciaRespaldo: referencia.trim(),
            ...(archivoAlta ? { idArchivoSoporteAlta: Number(archivoAlta) } : {}),
            ...(revisionCorreo ? { revisionCorreoTutor: revisionCorreo } : {}),
          })
        }
      }}>
        <fieldset disabled={mutacion.isPending} className="grid min-w-0 gap-5">
          {confirmacion && persona ? (
            <ResumenCambioTutor titular={titular} documento={documento} anterior={vigente} nuevo={persona}
              datos={confirmacion} sinCorreoPropio={sinCorreoPropio} />
          ) : (
            <>
              <SelectorPersona titular={id} elegir={seleccion => {
                if (seleccion?.id !== persona?.id) setRevisionCorreo(undefined)
                elegir(seleccion)
              }} etiqueta={t('Tutor')} />
              {persona && <p>{t('Tutor seleccionado: {name}', { name: persona.nombre })}</p>}
              {sinCorreoPropio && persona && <ConfirmacionCorreoTutor tutor={persona.id} titular={id}
                revision={revisionCorreo} cambiar={setRevisionCorreo} />}
              <FechaInput id="tutor-fecha" label={t('Fecha efectiva del documento')} value={fecha}
                onChange={setFecha} onBlur={() => {}} inputClassName={fieldClassName} required
                accion={<Button type="button" variant="outline" size="form" className="w-full sm:w-auto" onClick={() => setFecha(fechaHoy)}>{t('Usar fecha de hoy')}</Button>} />
              {futura && <p role="alert">{t('Podrás registrar el cambio a partir del {date}.', { date: fechaVisible(fecha) })}</p>}
              <Field id="tutor-tipo-respaldo" label={t('Tipo de documento')}>
                <Input id="tutor-tipo-respaldo" className={fieldClassName} required value={tipo} maxLength={80}
                  onChange={e => setTipo(e.target.value)} placeholder={t('Ej. resolución judicial')} />
              </Field>
              {verArchivos && <Field id="tutor-archivo-alta" label={t('Archivo de respaldo de alta')}>
                <select id="tutor-archivo-alta" className={fieldClassName} value={archivoAlta} onChange={e => setArchivoAlta(e.target.value)}>
                  <option value="">{t('Sin archivo vinculado')}</option>
                  {respaldos.map(a => <option key={a.idArchivo} value={a.idArchivo}>{a.nombreOriginal} (v{a.version})</option>)}
                </select>
              </Field>}
              {verArchivos && vigente && <Field id="tutor-archivo-fin" label={t('Archivo de respaldo de relevo')}>
                <select id="tutor-archivo-fin" className={fieldClassName} value={archivoFin} onChange={e => setArchivoFin(e.target.value)}>
                  <option value="">{t('Sin archivo vinculado')}</option>
                  {respaldos.map(a => <option key={a.idArchivo} value={a.idArchivo}>{a.nombreOriginal} (v{a.version})</option>)}
                </select>
              </Field>}
              <Field id="tutor-referencia" label={t('Referencia o descripción del documento')}>
                <Input id="tutor-referencia" className={fieldClassName} required value={referencia} maxLength={250}
                  onChange={e => setReferencia(e.target.value)} placeholder={t('Número o descripción si no tiene número')} />
              </Field>
            </>
          )}
          {mutacion.isError && <p role="alert">{mutacion.error.message}<CodigoSoporte error={mutacion.error} /></p>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button type="submit" disabled={mutacion.isPending || (!confirmacion && (!persona || !valida || !tipo.trim() || !referencia.trim()))}>
              {confirmacion ? t('Confirmar guardado') : t('Revisar cambio')}
            </Button>
            {confirmacion && <Button type="button" variant="outline" onClick={() => { mutacion.reset(); setConfirmacion(null) }}>
              {t('Editar datos')}
            </Button>}
            <Button type="button" variant="outline" onClick={cancelar}>{t('Cancelar')}</Button>
          </div>
        </fieldset>
      </form>
    </DialogoFicha>
  )
}

export function TutorCliente({ id, titular, documento, editable, sinCorreoPropio = false, fechaActual }: {
  id: number; titular: string; documento?: string; editable: boolean; sinCorreoPropio?: boolean
  fechaActual?: string
}) {
  const t = useTranslate()
  const locale = LOCALES[useLanguage()]
  const fechaVisible = (valor: string) => formatearFecha(valor, locale)
  const registroVisible = (valor: string, actor: number | null) => actor === null
    ? registro(valor, locale)
    : `${registro(valor, locale)} · ${t('Usuario {id}', { id: actor })}`
  const cache = useQueryClient()
  const key = ['clientes', id, 'tutor']
  const consulta = useQuery({ queryKey: key, queryFn: ({ signal }) => consultarTutor(id, signal) })
  const tiposRelacion = useTiposRelacion(editable)
  const [edicion, setEdicion] = useState<Tutor | 'alta' | null>(null)
  const disparador = useRef<HTMLButtonElement>(null)
  const [aviso, setAviso] = useState<'' | 'Tutor registrado.' | 'Relevo guardado.'>('')
  const datos = consulta.data
  const vigente = datos?.historial.find(item => item.idRelacion === datos.idVigente)

  if (consulta.isPending) return <p role="status">{t('Consultando tutor…')}</p>
  if (consulta.isError) return (
    <p role="alert">{t('No pudimos consultar el tutor.')} <Button variant="outline" onClick={() => void consulta.refetch()}>{t('Reintentar')}</Button><CodigoSoporte error={consulta.error} /></p>
  )
  if (!datos || (!datos.admiteTutor && !datos.historial.length)) return null

  return (
    <section aria-labelledby="tutor-titulo" className="mb-5 grid gap-3">
      <h3 id="tutor-titulo" className="font-semibold">{t('Tutor e historial')}</h3>
      {!datos.historial.length && <p>{t('No hay un tutor registrado.')}</p>}
      {datos.historial.map(item => (
        <article key={item.idRelacion} className="grid gap-1 rounded-xl border border-border p-4">
          <strong>{item.nombre} · {item.idRelacion === datos.idVigente ? t('Vigente') : item.fechaFin ? t('Finalizado') : t('Programado')}</strong>
          <p>{item.fechaFin
            ? t('Vigencia desde el {start} hasta el {end} inclusive', { start: fechaVisible(item.fechaInicio), end: fechaVisible(item.fechaFin) })
            : t('Vigencia desde el {start}', { start: fechaVisible(item.fechaInicio) })}</p>
          <p>{t('Respaldo de alta: {document}', { document: [item.tipoRespaldoAlta, item.respaldoAlta].filter(Boolean).join(' · ') || t('Sin referencia registrada') })}</p>
          <p>{t('Alta registrada: {entry}', { entry: registroVisible(item.fechaCreacion, item.creadoPor) })}</p>
          {item.respaldoFin && <p>{t('Respaldo de relevo: {document}', { document: [item.tipoRespaldoFin, item.respaldoFin].filter(Boolean).join(' · ') })}</p>}
          {item.finalizadoEn && <p>{t('Relevo registrado: {entry}', { entry: registroVisible(item.finalizadoEn, item.finalizadoPor) })}</p>}
        </article>
      ))}
      {aviso && <p role="status">{t(aviso)} {t('Para que opere las cuentas del menor, autorízalo en cada cuenta (pestaña Autorizados).')}</p>}
      {editable && datos.admiteTutor && tiposRelacion.isError && <Button variant="outline" onClick={() => void tiposRelacion.refetch()}>{t('Reintentar')}</Button>}
      {editable && datos.admiteTutor && tiposRelacion.data?.includes('Tutor') && (
        <Button ref={disparador} className="justify-self-start" disabled={consulta.isFetching}
          onClick={() => { setAviso(''); setEdicion(vigente ?? 'alta') }}>
          {vigente ? t('Cambiar tutor') : t('Registrar tutor')}
        </Button>
      )}
      {editable && datos.admiteTutor && edicion && (
        <FormularioTutor id={id} titular={titular} documento={documento} vigente={edicion === 'alta' ? undefined : edicion} disparador={disparador}
          sinCorreoPropio={sinCorreoPropio}
          fechaActual={fechaActual}
          cancelar={() => setEdicion(null)} guardado={() => {
          setAviso(edicion === 'alta' ? 'Tutor registrado.' : 'Relevo guardado.')
          setEdicion(null)
          void cache.invalidateQueries({ queryKey: key })
          void cache.invalidateQueries({ queryKey: ['clientes', id, 'contacto-tutor'] })
        }} />
      )}
    </section>
  )
}
