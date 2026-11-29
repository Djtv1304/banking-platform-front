import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Button } from '@/shared/ui'
import {
  confirmarContactoTutor, consultarContactoTutor, consultarCorreoTutor, revisarContactoTutor,
} from '@/features/clientes/api/tutores'

export function ConfirmacionCorreoTutor({ tutor, titular, revision, cambiar }: {
  tutor: number | null
  titular?: number
  revision: string | undefined
  cambiar: (revision: string | undefined) => void
}) {
  const consulta = useQuery({
    queryKey: ['clientes', 'correo-delegado', tutor, titular],
    queryFn: ({ signal }) => consultarCorreoTutor(tutor!, signal, titular),
    enabled: tutor !== null,
    staleTime: 0,
  })

  if (tutor === null) return <p className="text-sm">Selecciona al tutor del menor para revisar su correo.</p>
  if (consulta.isPending) return <p role="status">Consultando correo del tutor…</p>
  if (consulta.isError) return <p role="alert">{consulta.error.message}{' '}
    <Button type="button" variant="outline" onClick={() => void consulta.refetch()}>Reintentar</Button>
  </p>

  return <div className="grid gap-2">
    <p className="break-all">Correo del tutor: {consulta.data.correo}</p>
    <label className="flex items-start gap-2 text-sm">
      <input type="checkbox" className="mt-0.5" checked={revision === consulta.data.revision}
        onChange={event => cambiar(event.target.checked ? consulta.data.revision : undefined)} />
      El tutor confirmó que podemos usar este correo para el menor
    </label>
    <Button type="button" variant="outline" className="w-fit"
      onClick={() => { cambiar(undefined); void consulta.refetch() }}>Volver a consultar el correo</Button>
  </div>
}

export function ContactoTutorFicha({ id, editable }: { id: number; editable: boolean }) {
  const [revisar, setRevisar] = useState(false)
  const [revision, setRevision] = useState<string>()
  const consulta = useQuery({
    queryKey: ['clientes', id, 'contacto-tutor'],
    queryFn: ({ signal }) => consultarContactoTutor(id, signal),
  })
  const candidato = useQuery({
    queryKey: ['clientes', id, 'contacto-tutor-revision'],
    queryFn: ({ signal }) => revisarContactoTutor(id, signal),
    enabled: editable && revisar,
    retry: false,
  })
  const mutacion = useMutation({
    mutationFn: (datos: { idRelacion: number; revision: string }) => confirmarContactoTutor(id, datos),
    onSuccess: () => { setRevisar(false); setRevision(undefined); void consulta.refetch() },
  })
  const cerrar = () => { setRevisar(false); setRevision(undefined); mutacion.reset() }

  if (consulta.isPending) return <p role="status">Consultando contacto…</p>
  if (consulta.isError) return <p role="alert">No pudimos consultar el contacto.{' '}
    <Button type="button" variant="outline" onClick={() => void consulta.refetch()}>Reintentar</Button></p>
  if (consulta.data.estado === 'Propio') return null
  if (consulta.data.estado === 'Tutor') return <p className="break-all">{consulta.data.correo} · Correo del tutor</p>

  return <div className="grid gap-2">
    <p>Contacto pendiente de confirmar</p>
    {!consulta.data.admiteTutor && <p className="text-sm">Registra un correo propio del cliente.</p>}
    {editable && consulta.data.admiteTutor && !revisar && <Button type="button" variant="outline" className="w-fit"
      onClick={() => setRevisar(true)}>Revisar correo del tutor</Button>}
    {revisar && candidato.isPending && <p role="status">Consultando tutor vigente…</p>}
    {revisar && candidato.isError && <p role="alert">{candidato.error.message}</p>}
    {revisar && candidato.data && !candidato.isError && <>
      <p className="break-all">Correo del tutor: {candidato.data.correo}</p>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5" checked={revision === candidato.data.revision}
          onChange={event => setRevision(event.target.checked ? candidato.data.revision : undefined)} />
        El tutor confirmó que podemos usar este correo para el menor
      </label>
      <Button type="button" className="w-fit" disabled={mutacion.isPending || revision !== candidato.data.revision}
        onClick={() => {
          if (candidato.data) mutacion.mutate({ idRelacion: candidato.data.idRelacion, revision: candidato.data.revision })
        }}>Confirmar contacto</Button>
    </>}
    {mutacion.isError && <p role="alert">{mutacion.error.message}{' '}
      <Button type="button" variant="outline" onClick={() => {
        setRevision(undefined); mutacion.reset(); void candidato.refetch()
      }}>Volver a consultar el correo</Button></p>}
    {revisar && <Button type="button" variant="outline" className="w-fit" disabled={mutacion.isPending}
      onClick={cerrar}>Cancelar</Button>}
  </div>
}
