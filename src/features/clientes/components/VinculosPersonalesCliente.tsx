import { useId, useRef, useState, type RefObject } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { Button, FechaInput } from '@/shared/ui'
import {
  agregarVinculoPersonal, finalizarVinculoPersonal, listarVinculosPersonales,
  type TipoVinculoPersonal, type VinculoPersonal,
} from '@/features/clientes/api/vinculos-personales'
import { DialogoFicha } from '@/features/clientes/components/DialogoFicha'
import { Field, fieldClassName } from '@/features/clientes/components/form-fields'
import { SelectorPersona, type PersonaRelacionada } from '@/features/clientes/components/FirmantesCliente'
import { formatearFecha } from '@/features/clientes/lib/consulta'

const ETIQUETAS: Record<TipoVinculoPersonal, string> = { Conyuge: 'Cónyuge', Referencia: 'Referencia' }
const fechaEcuador = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Guayaquil' })
type Edicion = 'alta' | VinculoPersonal

function FormularioVinculo({ id, edicion, admiteConyuge, disparador, cerrar, guardado }: {
  id: number
  edicion: Edicion
  admiteConyuge: boolean
  disparador: RefObject<HTMLButtonElement | null>
  cerrar: () => void
  guardado: () => void
}) {
  const [tipo, setTipo] = useState<TipoVinculoPersonal>(admiteConyuge ? 'Conyuge' : 'Referencia')
  const [persona, setPersona] = useState<PersonaRelacionada | null>(null)
  const [fecha, setFecha] = useState('')
  const campo = useId()
  const alta = edicion === 'alta'
  const hoy = fechaEcuador.format(new Date())
  const fechaValida = z.iso.date().safeParse(fecha).success && fecha <= hoy && (alta || fecha >= edicion.fechaInicio)
  const listo = fechaValida && (!alta || persona !== null)
  const mutacion = useMutation({
    mutationFn: async () => {
      if (edicion !== 'alta') return finalizarVinculoPersonal(id, edicion.idRelacion, fecha)
      if (!persona) throw new Error('Selecciona una persona.')
      await agregarVinculoPersonal(id, { tipo, idClienteRelacionado: persona.id, fechaInicio: fecha })
    },
    onSuccess: guardado,
    retry: false,
  })

  return <DialogoFicha
    titulo={alta ? 'Agregar vínculo' : `Finalizar vínculo de ${edicion.nombre}`}
    descripcion={alta ? 'Selecciona el tipo de vínculo y la persona relacionada.' : `El vínculo de ${ETIQUETAS[edicion.tipo].toLowerCase()} quedará en el historial.`}
    disparador={disparador} cerrar={cerrar} ocupado={mutacion.isPending}
  >
    <form onSubmit={e => { e.preventDefault(); if (listo && !mutacion.isPending) mutacion.mutate() }}>
      <fieldset disabled={mutacion.isPending} className="grid min-w-0 gap-5">
        {alta && <>
          <Field id={`${campo}-tipo`} label="Tipo de vínculo">
            <select id={`${campo}-tipo`} className={`${fieldClassName} w-full border dark:scheme-dark`} value={tipo}
              onChange={e => setTipo(e.target.value === 'Referencia' ? 'Referencia' : 'Conyuge')}>
              {admiteConyuge && <option value="Conyuge">Cónyuge</option>}
              <option value="Referencia">Referencia</option>
            </select>
          </Field>
          <SelectorPersona titular={id} elegir={setPersona} etiqueta="Persona relacionada" />
        </>}
        <FechaInput id={`${campo}-fecha`} label={alta ? 'Vigente desde' : 'Finaliza desde'} value={fecha}
          onChange={setFecha} onBlur={() => {}} inputClassName={fieldClassName} required
          accion={<Button type="button" variant="outline" size="form" className="w-full sm:w-auto"
            onClick={() => setFecha(hoy)}>Usar fecha de hoy</Button>} />
        {fecha && !fechaValida && <p role="alert" className="text-destructive">
          {alta ? 'Ingresa una fecha válida hasta hoy.' : 'Ingresa una fecha entre el inicio del vínculo y hoy.'}
        </p>}
        {listo && <p>{alta
          ? `${persona?.nombre} figurará como ${ETIQUETAS[tipo].toLowerCase()} desde el ${formatearFecha(fecha)}.`
          : `${edicion.nombre} dejará de figurar como ${ETIQUETAS[edicion.tipo].toLowerCase()} desde el ${formatearFecha(fecha)}.`}</p>}
        {mutacion.isError && <p role="alert" className="text-destructive">{mutacion.error.message}</p>}
        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" onClick={cerrar}>Cancelar</Button>
          <Button type="submit" disabled={!listo || mutacion.isPending}>{alta ? 'Confirmar vínculo' : 'Confirmar fin'}</Button>
        </div>
      </fieldset>
    </form>
  </DialogoFicha>
}

export function VinculosPersonalesCliente({ id, editable, admiteConyuge }: {
  id: number; editable: boolean; admiteConyuge: boolean
}) {
  const cache = useQueryClient()
  const queryKey = ['clientes', id, 'vinculos-personales']
  const consulta = useQuery({ queryKey, queryFn: ({ signal }) => listarVinculosPersonales(id, signal) })
  const [edicion, setEdicion] = useState<Edicion | null>(null)
  const [aviso, setAviso] = useState('')
  const disparador = useRef<HTMLButtonElement>(null)

  const abrir = (valor: Edicion, boton: HTMLButtonElement) => {
    disparador.current = boton
    setAviso('')
    setEdicion(valor)
  }

  return <div className="grid gap-3">
    <h3 className="font-semibold">{admiteConyuge ? 'Cónyuge y referencias' : 'Referencias'}</h3>
    {consulta.isPending ? <p role="status">Cargando vínculos…</p> : consulta.isError ? <p role="alert">
      No pudimos consultar los vínculos. <Button variant="outline" onClick={() => void consulta.refetch()}>Reintentar</Button>
    </p> : <>
      {consulta.data.length === 0 && <p>{admiteConyuge ? 'No hay cónyuge ni referencias registrados.' : 'No hay referencias registradas.'}</p>}
      {consulta.data.map(vinculo => <article key={vinculo.idRelacion} className="grid gap-1 rounded-xl border border-border p-4">
        <strong>{vinculo.nombre} · {ETIQUETAS[vinculo.tipo]}</strong>
        <p>{vinculo.fechaFin ? 'Finalizado' : 'Vigente'} · Desde el {formatearFecha(vinculo.fechaInicio)}</p>
        {vinculo.fechaFin && <p>Finalizó el {formatearFecha(vinculo.fechaFin)}</p>}
        {editable && !vinculo.fechaFin && <Button className="justify-self-start" variant="outline"
          onClick={e => abrir(vinculo, e.currentTarget)}>Finalizar vínculo</Button>}
      </article>)}
      {editable && <Button className="justify-self-start" onClick={e => abrir('alta', e.currentTarget)}>Agregar vínculo</Button>}
    </>}
    {aviso && <p role="status">{aviso}</p>}
    {editable && edicion && <FormularioVinculo id={id} edicion={edicion} admiteConyuge={admiteConyuge} disparador={disparador}
      cerrar={() => setEdicion(null)} guardado={() => {
        setAviso(edicion === 'alta' ? 'Vínculo agregado.' : 'Vínculo finalizado.')
        setEdicion(null)
        void cache.invalidateQueries({ queryKey })
      }} />}
  </div>
}
