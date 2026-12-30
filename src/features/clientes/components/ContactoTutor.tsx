import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useId, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Mail, UserRoundCheck } from 'lucide-react'
import { Badge, Button, Checkbox, Label } from '@/shared/ui'
import {
  confirmarContactoTutor, consultarContactoTutor, consultarCorreoTutor, revisarContactoTutor,
} from '@/features/clientes/api/tutores'
import { useTranslate } from '@/shared/i18n/use-translate'

export function OrigenCorreo({ delegado, cambiar }: {
  delegado: boolean
  cambiar: (delegado: boolean) => void
}) {
  const t = useTranslate()
  const nombre = useId()
  return <fieldset className="grid gap-2">
    <legend className="mb-2 text-sm font-semibold text-heading">{t('Correo de contacto')}</legend>
    <div className="grid gap-2 sm:grid-cols-2">
      {[
        { valor: false, titulo: 'Correo propio', Icono: Mail },
        { valor: true, titulo: 'Usar correo del tutor', Icono: UserRoundCheck },
      ].map(({ valor, titulo, Icono }) => (
        <label key={titulo} className="relative cursor-pointer">
          <input type="radio" name={nombre} value={String(valor)} className="peer sr-only"
            checked={delegado === valor} onChange={() => cambiar(valor)} />
          <span className="flex min-h-12 items-center gap-3 rounded-xl border border-border bg-field px-3 py-2 text-sm font-medium text-heading transition-colors hover:border-primary peer-checked:border-primary peer-checked:bg-primary/10 peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
            <Icono aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            {t(titulo as "Correo propio" | "Usar correo del tutor")}
            {delegado === valor && <span aria-hidden="true" className="ml-auto size-2 shrink-0 rounded-full bg-primary" />}
          </span>
        </label>
      ))}
    </div>
  </fieldset>
}

function RevisionCorreo({ correo, confirmado, cambiar }: {
  correo: string
  confirmado: boolean
  cambiar: (confirmado: boolean) => void
}) {
  const t = useTranslate()
  const id = useId()
  return <div className="grid gap-3 rounded-xl border border-border bg-muted/35 p-3 sm:p-4">
    <div className="flex items-start gap-3">
      <Mail aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0">
        <p className="text-sm font-medium text-heading">{t('Correo del tutor')}</p>
        <p className="break-all text-sm text-muted-foreground">{correo}</p>
      </div>
    </div>
    <div className="flex items-start gap-3 border-t border-border pt-3">
      <Checkbox id={id} checked={confirmado} aria-describedby={`${id}-ayuda`}
        onCheckedChange={valor => cambiar(valor === true)} className="mt-0.5 shrink-0" />
      <div className="grid gap-1">
        <Label htmlFor={id} className="cursor-pointer leading-snug">{t('Confirmar autorización del tutor')}</Label>
        <p id={`${id}-ayuda`} className="text-sm text-muted-foreground">{t('Marca esta opción si el tutor autorizó usar su correo para contactar al menor.')}</p>
      </div>
    </div>
  </div>
}

export function ConfirmacionCorreoTutor({ tutor, titular, revision, cambiar }: {
  tutor: number | null
  titular?: number
  revision: string | undefined
  cambiar: (revision: string | undefined) => void
}) {
  const t = useTranslate()
  const consulta = useQuery({
    queryKey: ['clientes', 'correo-delegado', tutor, titular],
    queryFn: ({ signal }) => consultarCorreoTutor(tutor!, signal, titular),
    enabled: tutor !== null,
    staleTime: 0,
  })

  if (tutor === null) return <p className="text-sm">{t('Selecciona al tutor del menor para revisar su correo.')}</p>
  if (consulta.isPending) return <p role="status">{t('Consultando correo del tutor…')}</p>
  if (consulta.isError) return <p role="alert">{consulta.error.message}{' '}
    <Button type="button" variant="outline" onClick={() => void consulta.refetch()}>{t('Reintentar')}</Button>
  <CodigoSoporte error={consulta.error} /></p>

  return <div className="grid gap-2">
    <RevisionCorreo correo={consulta.data.correo} confirmado={revision === consulta.data.revision}
      cambiar={confirmado => cambiar(confirmado ? consulta.data.revision : undefined)} />
    <Button type="button" variant="ghost" size="sm" className="w-fit"
      onClick={() => { cambiar(undefined); void consulta.refetch() }}>{t('Volver a consultar el correo')}</Button>
  </div>
}

export function ContactoTutorFicha({ id, editable }: { id: number; editable: boolean }) {
  const t = useTranslate()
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

  if (consulta.isPending) return <p role="status">{t('Consultando contacto…')}</p>
  if (consulta.isError) return <p role="alert">{t('No pudimos consultar el contacto.')}{' '}
    <Button type="button" variant="outline" onClick={() => void consulta.refetch()}>{t('Reintentar')}</Button><CodigoSoporte error={consulta.error} /></p>
  if (consulta.data.estado === 'Propio') return null
  if (consulta.data.estado === 'Tutor') return <div className="flex flex-wrap items-center gap-2">
    <span className="break-all font-medium text-heading">{consulta.data.correo}</span>
    <Badge variant="outline">{t('Correo del tutor')}</Badge>
  </div>

  return <div className="grid gap-2">
    <p>{t('Contacto pendiente de confirmar')}</p>
    {!consulta.data.admiteTutor && <p className="text-sm">{t('Registra un correo propio del cliente.')}</p>}
    {editable && consulta.data.admiteTutor && !revisar && <Button type="button" variant="outline" className="w-fit"
      onClick={() => setRevisar(true)}>{t('Revisar correo del tutor')}</Button>}
    {revisar && candidato.isPending && <p role="status">{t('Consultando tutor vigente…')}</p>}
    {revisar && candidato.isError && <p role="alert">{candidato.error.message}<CodigoSoporte error={candidato.error} /></p>}
    {revisar && candidato.data && !candidato.isError && <>
      <RevisionCorreo correo={candidato.data.correo} confirmado={revision === candidato.data.revision}
        cambiar={confirmado => setRevision(confirmado ? candidato.data.revision : undefined)} />
      <Button type="button" className="w-fit" disabled={mutacion.isPending || revision !== candidato.data.revision}
        onClick={() => {
          if (candidato.data) mutacion.mutate({ idRelacion: candidato.data.idRelacion, revision: candidato.data.revision })
        }}>{t('Confirmar contacto')}</Button>
    </>}
    {mutacion.isError && <p role="alert">{mutacion.error.message}{' '}
      <Button type="button" variant="outline" onClick={() => {
        setRevision(undefined); mutacion.reset(); void candidato.refetch()
      }}>{t('Volver a consultar el correo')}</Button><CodigoSoporte error={mutacion.error} /></p>}
    {revisar && <Button type="button" variant="outline" className="w-fit" disabled={mutacion.isPending}
      onClick={cerrar}>{t('Cancelar')}</Button>}
  </div>
}
