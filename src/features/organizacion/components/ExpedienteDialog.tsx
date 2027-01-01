import { useState, type FormEventHandler, type ReactNode } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Controller, useForm, useWatch } from 'react-hook-form'

import { anularDocumento, anularParentesco, declarar, leerDocumento, registrarParentesco, subirDocumento } from '@/features/organizacion/api/expediente.api'
import { MOTIVOS_DECLARACION, NIVELES, VINCULOS, type Documento, type Expediente, type TipoExpediente } from '@/features/organizacion/api/expediente.contract'
import { inputClassName } from '@/features/organizacion/components/CampoAgencia'
import { ConfirmarAnulacion } from '@/features/organizacion/components/DialogosGobierno'
import { Campo, Fecha, Seleccion } from '@/features/organizacion/components/FormularioOrganigrama'
import { PreguntasImpedimentos } from '@/features/organizacion/components/PreguntasImpedimentos'
import { useComites } from '@/features/organizacion/hooks/useComites'
import { useExpediente } from '@/features/organizacion/hooks/useExpediente'
import { useEscrituraGobierno, useGobierno } from '@/features/organizacion/hooks/useGobierno'
import { NOMBRE_FUNCION } from '@/features/organizacion/lib/comites'
import { detalleCampos } from '@/features/organizacion/lib/errores-campo'
import {
  conGrado, cuerpoDocumento, cuerpoParentesco, esquemaDocumento, esquemaParentesco, NOMBRE_CLASE, NOMBRE_GRAVEDAD, NOMBRE_MOTIVO, NOMBRE_NIVEL, NOMBRE_VINCULO,
  FALTANTE, NO_COMPROBADO, PREGUNTA, revisarRespuestas, TIPOS_DOCUMENTO, type Respuestas,
} from '@/features/organizacion/lib/expediente'
import { mensajeGobierno, NOMBRE_CARGO } from '@/features/organizacion/lib/gobierno'
import { campo, textoFecha } from '@/features/organizacion/lib/organigrama'
import { toApiError } from '@/shared/api'
import type { Message } from '@/shared/i18n/catalog'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { fechaEcuador } from '@/shared/lib'
import { descargarArchivo } from '@/shared/lib/descarga'
import { Button, Cargando, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, ErrorApi, Input } from '@/shared/ui'

interface Persona {
  tipo: TipoExpediente
  id: number
}
interface Apartado extends Persona {
  expediente: Expediente
  esAdmin: boolean
}

/** Un código que la pantalla no conoce nunca se muestra solo. */
function useNombre() {
  const t = useTranslate()
  return (nombres: Readonly<Record<string, Message>>, codigo: string) => (Object.hasOwn(nombres, codigo) ? t(nombres[codigo]) : t('Dato sin descripción ({codigo})', { codigo }))
}

export function ExpedienteDialog({ tipo, id, nombre, esAdmin, onCerrar }: Persona & { nombre: string; esAdmin: boolean; onCerrar: () => void }) {
  const t = useTranslate()
  const consulta = useExpediente(tipo, id)
  // Se abre sin `DialogTrigger`: el foco vuelve a mano a lo que lo tenía
  const [origen] = useState(() => (typeof document === 'undefined' ? null : document.activeElement as HTMLElement | null))
  const apartado = consulta.data && { tipo, id, esAdmin, expediente: consulta.data }

  return (
    <Dialog open onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent onCloseAutoFocus={(e) => { e.preventDefault(); if (origen?.isConnected) origen.focus() }} className="max-h-[90svh] gap-5 overflow-y-auto p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t('Expediente de {nombre}', { nombre })}</DialogTitle>
          <DialogDescription>{t('Papeles, declaración de impedimentos y parentescos.')}</DialogDescription>
        </DialogHeader>
        {consulta.isPending && <Cargando texto={t('Cargando el expediente…')} />}
        {consulta.isError && <ErrorApi error={consulta.error} reintentar={() => void consulta.refetch()} />}
        {apartado && <>
          <Resumen expediente={apartado.expediente} />
          <Papeles {...apartado} />
          <Declaracion {...apartado} />
          <Parentescos {...apartado} />
        </>}
      </DialogContent>
    </Dialog>
  )
}

export function Resumen({ expediente: { completo, faltantes, noComprobado } }: { expediente: Expediente }) {
  const t = useTranslate()
  const nombrar = useNombre()
  const falta = ({ codigo, detalle }: Expediente['faltantes'][number]) => {
    const plantilla = Object.hasOwn(FALTANTE, codigo) ? FALTANTE[codigo] : undefined
    if (plantilla && (detalle || !plantilla.includes('{detalle}'))) return t(plantilla, { detalle: detalle ?? '' })
    return detalle || t('Dato sin descripción ({codigo})', { codigo })
  }
  return (
    <div className="flex flex-col gap-2 text-sm text-heading">
      {completo === true && <p>{t('El expediente está completo.')}</p>}
      {completo === false && <p className="font-semibold">{t('Al expediente le falta:')}</p>}
      {faltantes.length > 0 && <ul className="list-disc pl-5">{faltantes.map((f) => <li key={`${f.codigo}-${f.detalle}`}>{falta(f)}</li>)}</ul>}
      {noComprobado.length > 0 && <p>{t('No se pudo comprobar: {lista}', { lista: noComprobado.map((codigo) => nombrar(NO_COMPROBADO, codigo)).join(', ') })}</p>}
    </div>
  )
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t border-border pt-4">
      <h3 className="text-base font-semibold text-heading">{titulo}</h3>
      {children}
    </section>
  )
}

function Rechazo({ error }: { error: unknown }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  if (!error) return null
  const propio = mensajeGobierno(error)
  return <ErrorApi error={error} mensaje={detalleCampos(toApiError(error), tKnown) ?? (propio && t(propio))} />
}

function Formulario({ onSubmit, guardando, error, accion, children }: { onSubmit: FormEventHandler<HTMLFormElement>; guardando: boolean; error: unknown; accion: string; children: ReactNode }) {
  const t = useTranslate()
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {children}
      <Rechazo error={error} />
      <Button type="submit" size="lg" disabled={guardando} className="self-start font-semibold">{guardando ? t('Guardando…') : accion}</Button>
    </form>
  )
}

/** Confirma la anulación de un registro; el rechazo se explica en su fila. */
export function AnulacionDeFila({ etiqueta, version, anular, onCerrar, onRechazo }: {
  etiqueta: string
  version: number
  anular: (body: { motivo: string; version: number }) => Promise<unknown>
  onCerrar: () => void
  onRechazo: (error: unknown) => void
}) {
  const t = useTranslate()
  const anulacion = useEscrituraGobierno((motivo: string) => anular({ motivo, version }), 0)
  return (
    <ConfirmarAnulacion
      descripcion={t('{nombre} deja de contar en el expediente. No se puede deshacer y queda en la bitácora.', { nombre: etiqueta })}
      procesando={anulacion.isPending}
      onCerrar={onCerrar}
      onConfirmar={(motivo) => anulacion.mutate(motivo, { onSuccess: () => onCerrar(), onError: (error) => { onRechazo(error); onCerrar() } })}
    />
  )
}

/** Un registro con su botón de anular. */
function Fila({ titulo, detalle, etiqueta, version, anular, children }: {
  titulo: string
  detalle: string
  etiqueta: string
  version: number
  anular?: (body: { motivo: string; version: number }) => Promise<unknown>
  children?: ReactNode
}) {
  const t = useTranslate()
  const [confirmando, setConfirmando] = useState(false)
  const [rechazo, setRechazo] = useState<unknown>(null)
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="break-all text-sm font-medium text-heading">{titulo}</p>
        <p className="text-sm text-muted-foreground">{detalle}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {children}
        {anular && <Button type="button" size="sm" variant="outline" aria-label={t('Anular {nombre}', { nombre: etiqueta })} onClick={() => { setRechazo(null); setConfirmando(true) }}>{t('Anular')}</Button>}
      </div>
      <div className="w-full empty:hidden"><Rechazo error={rechazo} /></div>
      {confirmando && anular && <AnulacionDeFila etiqueta={etiqueta} version={version} anular={anular} onCerrar={() => setConfirmando(false)} onRechazo={setRechazo} />}
    </li>
  )
}

export function Papeles({ tipo, id, esAdmin, expediente }: Apartado) {
  const t = useTranslate()
  const nombrar = useNombre()
  const idioma = useLanguage()
  const descarga = useMutation({
    mutationFn: async (documento: Documento) => descargarArchivo(documento.nombre, await leerDocumento(documento.idDocumento)),
    gcTime: 0,
  })
  const detalle = (d: Documento) => [
    nombrar(NOMBRE_CLASE, d.clase), textoFecha(d.fecha, idioma), d.horas != null && t('{horas} horas', { horas: d.horas }),
    d.nivel && nombrar(NOMBRE_NIVEL, d.nivel), d.afin && t('Afín al cargo'),
  ].filter(Boolean).join(' · ')

  return (
    <Seccion titulo={t('Papeles')}>
      {expediente.documentos.length === 0 ? <p className="text-sm text-muted-foreground">{t('Aún no hay papeles.')}</p> : (
        <ul className="divide-y divide-border">
          {expediente.documentos.map((d) => (
            <Fila key={d.idDocumento} titulo={d.nombre} detalle={detalle(d)} etiqueta={d.nombre} version={d.version} anular={esAdmin ? (body) => anularDocumento(d.idDocumento, body) : undefined}>
              <Button type="button" size="sm" variant="outline" aria-label={t('Descargar {nombre}', { nombre: d.nombre })} disabled={descarga.isPending} onClick={() => descarga.mutate(d)}>{t('Descargar')}</Button>
            </Fila>
          ))}
        </ul>
      )}
      <Rechazo error={descarga.error} />
      {esAdmin && <SubirDocumento tipo={tipo} id={id} clases={expediente.clasesDocumento} />}
    </Seccion>
  )
}

export function SubirDocumento({ tipo, id, clases }: Persona & { clases: string[] }) {
  const t = useTranslate()
  const nombrar = useNombre()
  const [intento, setIntento] = useState(0)
  const { register, handleSubmit, control, reset, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaDocumento),
    defaultValues: { clase: '', archivo: undefined as unknown as File, fecha: '', horas: '', nivel: '', afin: false },
  })
  const clase = useWatch({ control, name: 'clase' })
  const guardar = useEscrituraGobierno((v: Parameters<typeof cuerpoDocumento>[0]) => subirDocumento(tipo, id, cuerpoDocumento(v)), 0)

  return (
    <Formulario
      accion={t('Subir documento')} guardando={guardar.isPending} error={guardar.error}
      onSubmit={handleSubmit((v) => guardar.mutate(v, { onSuccess: () => { reset(); setIntento((n) => n + 1) } }))}
    >
      <Campo id="documento-clase" label={t('Clase de documento')} error={errors.clase?.message}>
        <Seleccion {...campo('documento-clase', errors.clase?.message)} {...register('clase')}>
          <option value="">{t('Elige una opción.')}</option>
          {clases.map((c) => <option key={c} value={c}>{nombrar(NOMBRE_CLASE, c)}</option>)}
        </Seleccion>
      </Campo>
      <Campo id="documento-archivo" label={t('Archivo PDF, JPG o PNG')} error={errors.archivo?.message}>
        <Controller control={control} name="archivo" render={({ field }) => (
          <Input
            key={intento} {...campo('documento-archivo', errors.archivo?.message)} className={inputClassName} type="file" accept={[...TIPOS_DOCUMENTO, '.pdf', '.jpg', '.jpeg', '.png'].join()}
            onChange={(e) => field.onChange(e.currentTarget.files?.[0])}
          />
        )} />
      </Campo>
      <Campo id="documento-fecha" label={t('Fecha del documento')} error={errors.fecha?.message}>
        <Fecha {...campo('documento-fecha', errors.fecha?.message)} max={fechaEcuador()} {...register('fecha')} />
      </Campo>
      {clase === 'Capacitacion' && <Campo id="documento-horas" label={t('Horas de capacitación')} error={errors.horas?.message}>
        <Input {...campo('documento-horas', errors.horas?.message)} className={inputClassName} inputMode="numeric" maxLength={4} autoComplete="off" {...register('horas')} />
      </Campo>}
      {clase === 'Titulo' && <>
        <Campo id="documento-nivel" label={t('Nivel del título')} error={errors.nivel?.message}>
          <Seleccion {...campo('documento-nivel', errors.nivel?.message)} {...register('nivel')}>
            <option value="">{t('Elige una opción.')}</option>
            {NIVELES.map((n) => <option key={n} value={n}>{t(NOMBRE_NIVEL[n])}</option>)}
          </Seleccion>
        </Campo>
        <label className="flex items-center gap-2 text-sm font-semibold text-heading">
          <input type="checkbox" className="size-4" {...register('afin')} />
          {t('El título es afín al cargo')}
        </label>
      </>}
    </Formulario>
  )
}

export function Declaracion({ tipo, id, esAdmin, expediente }: Apartado) {
  const t = useTranslate()
  const nombrar = useNombre()
  const idioma = useLanguage()
  const { declaracion, codigosImpedimento } = expediente
  const dia = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? textoFecha(iso, idioma) : iso)

  return (
    <Seccion titulo={t('Declaración')}>
      {declaracion ? (
        <div className="flex flex-col gap-2 text-sm text-heading">
          <p>{t('Última declaración: {fecha}', { fecha: dia(declaracion.fecha) })} · {nombrar(NOMBRE_MOTIVO, declaracion.motivo)}</p>
          <ul className="flex flex-col gap-1">
            {declaracion.impedimentos.map((i) => <li key={i.codigo}>
              {nombrar(PREGUNTA, i.codigo)} <strong>{i.declarado ? t('Sí') : t('No')}</strong>
              {[i.fechaHecho && dia(i.fechaHecho), i.gravedad && nombrar(NOMBRE_GRAVEDAD, i.gravedad), i.referencia].filter(Boolean).map((parte) => ` · ${parte}`)}
            </li>)}
          </ul>
        </div>
      ) : <p className="text-sm text-muted-foreground">{t('Aún no hay declaración.')}</p>}
      {esAdmin && codigosImpedimento.length > 0 && <NuevaDeclaracion tipo={tipo} id={id} codigos={codigosImpedimento} />}
    </Seccion>
  )
}

export function NuevaDeclaracion({ tipo, id, codigos }: Persona & { codigos: string[] }) {
  const t = useTranslate()
  const [errores, setErrores] = useState<Record<string, Message>>({})
  const { register, handleSubmit, control, reset, formState: { errors } } = useForm({ defaultValues: { motivo: '', respuestas: {} as Respuestas } })
  const guardar = useEscrituraGobierno((body: Parameters<typeof declarar>[2]) => declarar(tipo, id, body), 0)

  return (
    <Formulario
      accion={t('Guardar declaración')} guardando={guardar.isPending} error={guardar.error}
      onSubmit={handleSubmit(({ motivo, respuestas }) => {
        const revision = revisarRespuestas(codigos, respuestas)
        setErrores(revision.errores)
        if (revision.impedimentos) guardar.mutate({ motivo, impedimentos: revision.impedimentos }, { onSuccess: () => reset() })
      })}
    >
      <Campo id="declaracion-motivo" label={t('Motivo de la declaración')} error={errors.motivo?.message}>
        <Seleccion {...campo('declaracion-motivo', errors.motivo?.message)} {...register('motivo', { required: 'Elige una opción.' })}>
          <option value="">{t('Elige una opción.')}</option>
          {MOTIVOS_DECLARACION.map((m) => <option key={m} value={m}>{t(NOMBRE_MOTIVO[m])}</option>)}
        </Seleccion>
      </Campo>
      <Controller control={control} name="respuestas" render={({ field }) => <PreguntasImpedimentos codigos={codigos} valor={field.value} onCambiar={field.onChange} errores={errores} />} />
    </Formulario>
  )
}

export function Parentescos({ tipo, id, esAdmin, expediente }: Apartado) {
  const t = useTranslate()
  const nombrar = useNombre()
  return (
    <Seccion titulo={t('Parentescos')}>
      {expediente.parentescos.length === 0 ? <p className="text-sm text-muted-foreground">{t('No hay parentescos registrados.')}</p> : (
        <ul className="divide-y divide-border">
          {expediente.parentescos.map((p) => {
            const persona = p.persona ?? t('Sin nombre disponible')
            const detalle = [
              nombrar(NOMBRE_VINCULO, p.vinculo), p.grado != null && t('Grado {grado}', { grado: p.grado }),
              p.referenciaAutorizacion && t('Autorizado: {referencia}', { referencia: p.referenciaAutorizacion }),
            ].filter(Boolean).join(' · ')
            return <Fila key={p.idParentesco} titulo={persona} detalle={detalle} etiqueta={t('el parentesco con {nombre}', { nombre: persona })} version={p.version} anular={esAdmin ? (body) => anularParentesco(p.idParentesco, body) : undefined} />
          })}
        </ul>
      )}
      {esAdmin && <NuevoParentesco tipo={tipo} id={id} />}
    </Seccion>
  )
}

export function NuevoParentesco({ tipo, id }: Persona) {
  const t = useTranslate()
  const hoy = fechaEcuador()
  const gobierno = useGobierno(hoy)
  const comites = useComites(hoy)
  const personas = [
    ...(gobierno.data?.miembros ?? []).filter((m) => m.idMiembro !== null && m.fechaCese === null)
      .map((m) => ({ tipo: 'miembros', id: m.idMiembro, texto: `${m.nombre} · ${t(NOMBRE_CARGO[m.cargo])}` })),
    ...(comites.data?.integrantes ?? []).filter((i) => i.fechaCese === null)
      .map((i) => ({ tipo: 'integrantes', id: i.idIntegrante, texto: `${i.nombre ?? t('Sin nombre disponible')} · ${t(NOMBRE_FUNCION[i.funcion])}` })),
  ].filter((p) => p.tipo !== tipo || p.id !== id)
  const { register, handleSubmit, control, reset, formState: { errors } } = useForm({
    resolver: zodResolver(esquemaParentesco),
    defaultValues: { persona: '', vinculo: '' as never, grado: '', referenciaAutorizacion: '' },
  })
  const vinculo: string = useWatch({ control, name: 'vinculo' }) ?? ''
  const guardar = useEscrituraGobierno((v: Parameters<typeof cuerpoParentesco>[0]) => registrarParentesco(tipo, id, cuerpoParentesco(v)), 0)
  const fallo = gobierno.error ?? comites.error

  return (
    <Formulario accion={t('Añadir parentesco')} guardando={guardar.isPending} error={guardar.error} onSubmit={handleSubmit((v) => guardar.mutate(v, { onSuccess: () => reset() }))}>
      {fallo && <ErrorApi error={fallo} reintentar={() => { void gobierno.refetch(); void comites.refetch() }} />}
      <Campo id="parentesco-persona" label={t('Pariente')} error={errors.persona?.message}>
        <Seleccion {...campo('parentesco-persona', errors.persona?.message)} {...register('persona')}>
          <option value="">{t('Elige una persona')}</option>
          {personas.map((p) => <option key={`${p.tipo}:${p.id}`} value={`${p.tipo}:${p.id}`}>{p.texto}</option>)}
        </Seleccion>
      </Campo>
      <Campo id="parentesco-vinculo" label={t('Parentesco')} error={errors.vinculo?.message}>
        <Seleccion {...campo('parentesco-vinculo', errors.vinculo?.message)} {...register('vinculo')}>
          <option value="">{t('Elige una opción.')}</option>
          {VINCULOS.map((v) => <option key={v} value={v}>{t(NOMBRE_VINCULO[v])}</option>)}
        </Seleccion>
      </Campo>
      {conGrado(vinculo) && <Campo id="parentesco-grado" label={t('Grado')} error={errors.grado?.message}>
        <Seleccion {...campo('parentesco-grado', errors.grado?.message)} {...register('grado')}>
          <option value="">{t('Elige una opción.')}</option>
          {[1, 2, 3, 4].map((g) => <option key={g} value={g}>{g}</option>)}
        </Seleccion>
      </Campo>}
      <Campo id="parentesco-autorizacion" label={t('Resolución que lo autoriza (opcional)')} error={errors.referenciaAutorizacion?.message}>
        <Input {...campo('parentesco-autorizacion', errors.referenciaAutorizacion?.message)} className={inputClassName} maxLength={120} autoComplete="off" {...register('referenciaAutorizacion')} />
      </Campo>
    </Formulario>
  )
}
