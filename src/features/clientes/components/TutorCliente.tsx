import { useRef, useState, type RefObject } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { listarArchivos } from '@/features/clientes/api/archivos'
import { usePuedeFuncion, usePermisos } from '@/features/auth'
import { Button, FechaInput, Input } from '@/shared/ui'
import { DialogoFicha } from '@/features/clientes/components/DialogoFicha'
import { Field, fieldClassName } from '@/features/clientes/components/form-fields'
import { consultarTutor, guardarTutor, type AltaTutor, type Tutor } from '@/features/clientes/api/tutores'
import { SelectorPersona, type PersonaRelacionada } from '@/features/clientes/components/FirmantesCliente'
import { formatearFecha } from '@/features/clientes/lib/consulta'
import { ConfirmacionCorreoTutor } from '@/features/clientes/components/ContactoTutor'

const fechaEcuador = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Guayaquil' })
const registroEcuador = new Intl.DateTimeFormat('es-EC', {
  timeZone: 'America/Guayaquil', dateStyle: 'short', timeStyle: 'short',
})

function registro(valor: string, actor: number | null) {
  // SQL guarda UTC y devuelve timestamps sin zona en algunos entornos.
  const utc = /(?:Z|[+-]\d\d:\d\d)$/.test(valor) ? valor : `${valor}Z`
  const fecha = registroEcuador.format(new Date(utc))
  return actor === null ? fecha : `${fecha} · Usuario ${actor}`
}

function FormularioTutor({ id, titular, vigente, disparador, cancelar, guardado, sinCorreoPropio, fechaActual }: {
  id: number
  titular: string
  vigente?: Tutor
  disparador: RefObject<HTMLButtonElement | null>
  cancelar: () => void
  guardado: () => void
  sinCorreoPropio: boolean
  fechaActual?: string
}) {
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
    <DialogoFicha titulo={vigente ? 'Cambiar tutor' : 'Registrar tutor'} descripcion={titular}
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
            <dl className="grid gap-2 rounded-lg bg-muted p-4">
              <div><dt className="font-medium">Cliente</dt><dd>{titular}</dd></div>
              {vigente && <div><dt className="font-medium">Tutor anterior</dt><dd>{vigente.nombre}</dd></div>}
              <div><dt className="font-medium">Tutor nuevo</dt><dd>{persona.nombre}</dd></div>
              <div><dt className="font-medium">Representa desde</dt><dd>{formatearFecha(confirmacion.fechaEfectiva)}</dd></div>
              <div><dt className="font-medium">Respaldo</dt><dd>{confirmacion.tipoRespaldo} · {confirmacion.referenciaRespaldo}</dd></div>
              {sinCorreoPropio && <div><dt className="font-medium">Contacto</dt><dd>{confirmacion.revisionCorreoTutor
                ? 'Se usará el correo confirmado del nuevo tutor.' : 'Quedará pendiente de confirmar.'}</dd></div>}
            </dl>
          ) : (
            <>
              <SelectorPersona titular={id} elegir={seleccion => {
                if (seleccion?.id !== persona?.id) setRevisionCorreo(undefined)
                elegir(seleccion)
              }} etiqueta="Tutor" />
              {persona && <p>Tutor seleccionado: {persona.nombre}</p>}
              {sinCorreoPropio && persona && <ConfirmacionCorreoTutor tutor={persona.id} titular={id}
                revision={revisionCorreo} cambiar={setRevisionCorreo} />}
              <FechaInput id="tutor-fecha" label="Fecha efectiva del documento" value={fecha}
                onChange={setFecha} onBlur={() => {}} inputClassName={fieldClassName} required
                accion={<Button type="button" variant="outline" size="form" className="w-full sm:w-auto" onClick={() => setFecha(fechaHoy)}>Usar fecha de hoy</Button>} />
              {futura && <p role="alert">Podrás registrar el cambio a partir del {formatearFecha(fecha)}.</p>}
              <Field id="tutor-tipo-respaldo" label="Tipo de documento">
                <Input id="tutor-tipo-respaldo" className={fieldClassName} required value={tipo} maxLength={80}
                  onChange={e => setTipo(e.target.value)} placeholder="Ej. resolución judicial" />
              </Field>
              {verArchivos && <Field id="tutor-archivo-alta" label="Archivo de respaldo de alta">
                <select id="tutor-archivo-alta" className={fieldClassName} value={archivoAlta} onChange={e => setArchivoAlta(e.target.value)}>
                  <option value="">Sin archivo vinculado</option>
                  {respaldos.map(a => <option key={a.idArchivo} value={a.idArchivo}>{a.nombreOriginal} (v{a.version})</option>)}
                </select>
              </Field>}
              {verArchivos && vigente && <Field id="tutor-archivo-fin" label="Archivo de respaldo de relevo">
                <select id="tutor-archivo-fin" className={fieldClassName} value={archivoFin} onChange={e => setArchivoFin(e.target.value)}>
                  <option value="">Sin archivo vinculado</option>
                  {respaldos.map(a => <option key={a.idArchivo} value={a.idArchivo}>{a.nombreOriginal} (v{a.version})</option>)}
                </select>
              </Field>}
              <Field id="tutor-referencia" label="Referencia o descripción del documento">
                <Input id="tutor-referencia" className={fieldClassName} required value={referencia} maxLength={250}
                  onChange={e => setReferencia(e.target.value)} placeholder="Número o descripción si no tiene número" />
              </Field>
            </>
          )}
          {mutacion.isError && <p role="alert">{mutacion.error.message}</p>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button type="submit" disabled={mutacion.isPending || (!confirmacion && (!persona || !valida || !tipo.trim() || !referencia.trim()))}>
              {confirmacion ? 'Confirmar guardado' : 'Revisar cambio'}
            </Button>
            {confirmacion && <Button type="button" variant="outline" onClick={() => { mutacion.reset(); setConfirmacion(null) }}>
              Editar datos
            </Button>}
            <Button type="button" variant="outline" onClick={cancelar}>Cancelar</Button>
          </div>
        </fieldset>
      </form>
    </DialogoFicha>
  )
}

export function TutorCliente({ id, titular, editable, sinCorreoPropio = false, fechaActual }: {
  id: number; titular: string; editable: boolean; sinCorreoPropio?: boolean
  fechaActual?: string
}) {
  const cache = useQueryClient()
  const key = ['clientes', id, 'tutor']
  const consulta = useQuery({ queryKey: key, queryFn: ({ signal }) => consultarTutor(id, signal) })
  const [edicion, setEdicion] = useState<Tutor | 'alta' | null>(null)
  const disparador = useRef<HTMLButtonElement>(null)
  const [aviso, setAviso] = useState('')
  const datos = consulta.data
  const vigente = datos?.historial.find(item => item.idRelacion === datos.idVigente)

  if (consulta.isPending) return <p role="status">Consultando tutor…</p>
  if (consulta.isError) return (
    <p role="alert">No pudimos consultar el tutor. <Button variant="outline" onClick={() => void consulta.refetch()}>Reintentar</Button></p>
  )
  if (!datos || (!datos.admiteTutor && !datos.historial.length)) return null

  return (
    <section aria-labelledby="tutor-titulo" className="mb-5 grid gap-3">
      <h3 id="tutor-titulo" className="font-semibold">Tutor e historial</h3>
      {!datos.historial.length && <p>No hay un tutor registrado.</p>}
      {datos.historial.map(item => (
        <article key={item.idRelacion} className="grid gap-1 rounded-xl border border-border p-4">
          <strong>{item.nombre} · {item.idRelacion === datos.idVigente ? 'Vigente' : item.fechaFin ? 'Finalizado' : 'Programado'}</strong>
          <p>Vigencia desde el {formatearFecha(item.fechaInicio)}{item.fechaFin && ` hasta el ${formatearFecha(item.fechaFin)} inclusive`}</p>
          <p>Respaldo de alta: {[item.tipoRespaldoAlta, item.respaldoAlta].filter(Boolean).join(' · ') || 'Sin referencia registrada'}</p>
          <p>Alta registrada: {registro(item.fechaCreacion, item.creadoPor)}</p>
          {item.respaldoFin && <p>Respaldo de relevo: {[item.tipoRespaldoFin, item.respaldoFin].filter(Boolean).join(' · ')}</p>}
          {item.finalizadoEn && <p>Relevo registrado: {registro(item.finalizadoEn, item.finalizadoPor)}</p>}
        </article>
      ))}
      {aviso && <p role="status">{aviso}</p>}
      {editable && datos.admiteTutor && (
        <Button ref={disparador} className="justify-self-start" disabled={consulta.isFetching}
          onClick={() => { setAviso(''); setEdicion(vigente ?? 'alta') }}>
          {vigente ? 'Cambiar tutor' : 'Registrar tutor'}
        </Button>
      )}
      {editable && datos.admiteTutor && edicion && (
        <FormularioTutor id={id} titular={titular} vigente={edicion === 'alta' ? undefined : edicion} disparador={disparador}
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
