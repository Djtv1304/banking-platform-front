import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { Button, EstadoPantalla, FechaInput, Input } from '@/shared/ui'
import { useBuscarClientes } from '@/features/clientes/hooks/useConsultaClientes'
import { formatearFecha, nombreVisible } from '@/features/clientes/lib/consulta'
import { agregarFirmante, finalizarFirmante, listarFirmantes, type Firmante } from '@/features/clientes/api/firmantes'
import { useTiposRelacion } from '@/features/clientes/api/tipos-relacion'
import { DialogoFicha } from '@/features/clientes/components/DialogoFicha'
import { Field, fieldClassName } from '@/features/clientes/components/form-fields'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'

type Edicion = 'alta' | Firmante
export type PersonaRelacionada = { id: number; nombre: string }

const personaRequerida = new Error('Selecciona una persona.')
const fechaEcuador = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Guayaquil' })

export function SelectorPersona({ titular, elegir, etiqueta }: {
  titular: number
  elegir: (persona: PersonaRelacionada | null) => void
  etiqueta?: string
}) {
  const [texto, setTexto] = useState('')
  const [nombre, setNombre] = useState('')
  const campo = useId()
  useEffect(() => {
    const timer = setTimeout(() => setNombre(texto.trim()), 300)
    return () => clearTimeout(timer)
  }, [texto])
  const t = useTranslate()
  const consulta = useBuscarClientes(nombre.length >= 3 ? { nombre, tipoCliente: 'Natural', estado: 'Activo' } : null)
  const mostrar = nombre.length >= 3 && texto.trim() === nombre && !consulta.isPlaceholderData
  const personas = consulta.data?.items.filter(p => p.idCliente !== titular) ?? []
  return <div className="grid gap-4">
    <Field id={campo} label={t('Buscar persona por nombre')}>
      <Input id={campo} className={fieldClassName} value={texto} maxLength={100}
        onChange={e => { setTexto(e.target.value); elegir(null) }} placeholder={t('Al menos tres caracteres')} />
    </Field>
    {mostrar && consulta.isPending && <p role="status">{t('Buscando personas…')}</p>}
    {mostrar && consulta.isError && <p role="alert">{t('No se pudo buscar.')} <Button type="button" variant="outline" onClick={() => void consulta.refetch()}>{t('Reintentar')}</Button><CodigoSoporte error={consulta.error} /></p>}
    {mostrar && consulta.isSuccess && (personas.length ? <Field id={`${campo}-resultado`} label={etiqueta ?? t('Persona firmante')}>
      <select id={`${campo}-resultado`} defaultValue="" key={nombre} className={`${fieldClassName} w-full border dark:scheme-dark`} onChange={e => {
        const persona = personas.find(p => p.idCliente === Number(e.target.value))
        elegir(persona ? { id: persona.idCliente, nombre: nombreVisible(persona) } : null)
      }}>
        <option value="" disabled hidden>{t('Selecciona una persona')}</option>
        {personas.map(p => <option key={p.idCliente} value={p.idCliente}>{nombreVisible(p)} · {p.identificacion}</option>)}
      </select></Field> : <p>{t('Sin coincidencias.')}</p>)}
  </div>
}

function Formulario({ id, edicion, disparador, cerrar, guardado }: {
  id: number; edicion: Edicion; disparador: RefObject<HTMLButtonElement | null>; cerrar: () => void; guardado: () => void
}) {
  const t = useTranslate()
  const locale = LOCALES[useLanguage()]
  const fechaVisible = (valor: string) => formatearFecha(valor, locale)
  const [persona, elegir] = useState<PersonaRelacionada | null>(null)
  const [alcance, setAlcance] = useState('')
  const [fecha, setFecha] = useState('')
  const [respaldo, setRespaldo] = useState('')
  const alta = edicion === 'alta'
  const mutacion = useMutation({
    mutationFn: async () => {
      if (edicion !== 'alta') return finalizarFirmante(id, edicion.idRelacion, fecha, respaldo.trim())
      if (!persona) throw personaRequerida
      await agregarFirmante(id, { idClienteRelacionado: persona.id, alcance: alcance.trim(), fechaInicio: fecha, respaldo: respaldo.trim() })
    }, onSuccess: guardado, retry: false,
  })
  const listo = (!alta || (persona && alcance.trim())) && respaldo.trim() && z.iso.date().safeParse(fecha).success
  return <DialogoFicha titulo={alta ? t('Agregar firmante') : t('Finalizar vínculo de {name}', { name: edicion.nombre })}
    descripcion={alta ? t('Selecciona a la persona e indica qué puede firmar.') : edicion.alcance ?? t('Alcance sin registrar')}
    disparador={disparador} cerrar={cerrar} ocupado={mutacion.isPending}>
    <form onSubmit={e => { e.preventDefault(); if (listo && !mutacion.isPending) mutacion.mutate() }}>
      <fieldset disabled={mutacion.isPending} className="grid min-w-0 gap-5">
        {alta && <>
          <SelectorPersona titular={id} elegir={elegir} />
          <Field id="firmante-alcance" label={t('¿Qué puede firmar?')}>
            <Input id="firmante-alcance" className={fieldClassName} value={alcance} maxLength={250} onChange={e => setAlcance(e.target.value)} />
          </Field>
        </>}
        <FechaInput id="fecha-firma" label={alta ? t('Puede firmar desde') : t('Deja de firmar desde')} value={fecha}
          onChange={setFecha} onBlur={() => {}} inputClassName={fieldClassName} required
          accion={alta && <Button type="button" variant="outline" size="form" className="w-full sm:w-auto"
            onClick={() => setFecha(fechaEcuador.format(new Date()))}>{t('Usar fecha de hoy')}</Button>} />
        <Field id="firmante-respaldo" label={alta ? t('Documento que autoriza la firma') : t('Documento que respalda el fin')}>
          <Input id="firmante-respaldo" className={fieldClassName} value={respaldo} maxLength={250}
            placeholder={t('Referencia o descripción del documento')} onChange={e => setRespaldo(e.target.value)} />
        </Field>
        {listo && <p>{alta
          ? t('{name} podrá firmar desde el {date}.', { name: persona?.nombre ?? '', date: fechaVisible(fecha) })
          : t('{name} dejará de firmar desde el {date}.', { name: edicion.nombre, date: fechaVisible(fecha) })}</p>}
        {mutacion.isError && <p role="alert">{mutacion.error === personaRequerida ? t('Selecciona una persona') : mutacion.error.message}<CodigoSoporte error={mutacion.error} /></p>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4"><Button type="button" variant="outline" onClick={cerrar}>{t('Cancelar')}</Button><Button type="submit" disabled={!listo || mutacion.isPending}>{alta ? t('Confirmar vínculo') : t('Confirmar fin')}</Button></div>
      </fieldset>
    </form>
  </DialogoFicha>
}

export function FirmantesCliente({ id, editable }: { id: number; editable: boolean }) {
  const t = useTranslate()
  const locale = LOCALES[useLanguage()]
  const fechaVisible = (valor: string) => formatearFecha(valor, locale)
  const cache = useQueryClient()
  const key = ['clientes', id, 'firmantes']
  const consulta = useQuery({ queryKey: key, queryFn: ({ signal }) => listarFirmantes(id, signal) })
  const tiposRelacion = useTiposRelacion(editable)
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const disparador = useRef<HTMLButtonElement>(null)
  const [aviso, setAviso] = useState<'' | 'Firmante agregado.' | 'Vínculo finalizado.'>('')
  const abrir = (valor: Edicion, boton: HTMLButtonElement) => {
    disparador.current = boton
    setAviso('')
    setEdicion(valor)
  }
  return <div className="grid gap-3">
    {consulta.isPending ? <p role="status">{t('Cargando firmantes…')}</p> : consulta.isError ? <p role="alert">{t('No pudimos consultar los firmantes.')} <Button variant="outline" onClick={() => void consulta.refetch()}>{t('Reintentar')}</Button><CodigoSoporte error={consulta.error} /></p> : <>
      <h3 className="font-semibold">{t('Historial de firmantes')}</h3>
      {consulta.data.length === 0 && <EstadoPantalla estado="vacio" titulo={t('No hay firmantes registrados.')} descripcion={t('Las personas autorizadas a firmar aparecerán aquí.')} />}
      {consulta.data.map(f => <article key={f.idRelacion} className="grid gap-1 rounded-xl border border-border p-4">
        <strong>{f.nombre} · {f.fechaFin ? t('Finalizado') : t('Vigente')}</strong>
        <p>{f.alcance ?? t('Alcance sin registrar')}</p><p>{t('Desde el {date} · Respaldo: {document}', { date: fechaVisible(f.fechaInicio), document: f.respaldoAlta ?? t('Sin referencia registrada') })}</p>
        {f.fechaFin && <p>{t('Dejó de firmar el {date} · {document}', { date: fechaVisible(f.fechaFin), document: f.respaldoFin ?? t('Sin referencia registrada') })}</p>}
        {editable && !f.fechaFin && <Button className="justify-self-start" variant="outline" onClick={e => abrir(f, e.currentTarget)}>{t('Finalizar vínculo')}</Button>}
      </article>)}
      {editable && tiposRelacion.isError && <Button className="justify-self-start" variant="outline" onClick={() => void tiposRelacion.refetch()}>{t('Reintentar')}</Button>}
      {editable && tiposRelacion.data?.includes('Firmante') && <Button className="justify-self-start" onClick={e => abrir('alta', e.currentTarget)}>{t('Agregar firmante')}</Button>}
    </>}
    {aviso && <p role="status">{t(aviso)}</p>}
    {editable && edicion && <Formulario id={id} edicion={edicion} disparador={disparador} cerrar={() => setEdicion(null)} guardado={() => {
      setAviso(edicion === 'alta' ? 'Firmante agregado.' : 'Vínculo finalizado.')
      setEdicion(null)
      void cache.invalidateQueries({ queryKey: key })
    }} />}
  </div>
}
