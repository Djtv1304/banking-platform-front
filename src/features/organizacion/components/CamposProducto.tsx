import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type SubmitEvent } from 'react'

import { useAuthStore } from '@/features/auth'
import {
  consultarCamposProducto,
  guardarCamposProducto,
  valoresEditables,
  type CampoProducto,
} from '@/features/organizacion/api/campos-producto.api'
import { toApiError } from '@/shared/api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando, Input } from '@/shared/ui'

export function CamposProducto({ idProducto }: { idProducto: number }) {
  const t = useTranslate()
  const usuario = useAuthStore((s) => s.user)
  const [abierto, setAbierto] = useState(false)
  if (!usuario?.idOrganizacion) return null

  return (
    <details onToggle={(evento) => setAbierto(evento.currentTarget.open)} className="rounded-2xl border bg-card p-4">
      <summary className="cursor-pointer font-semibold text-heading">{t('Campos adicionales')}</summary>
      {abierto && <EditorCampos key={`${usuario.idOrganizacion}:${usuario.idUsuario}:${idProducto}`}
        idProducto={idProducto} organizacion={usuario.idOrganizacion} usuario={usuario.idUsuario} />}
    </details>
  )
}

function EditorCampos({ idProducto, organizacion, usuario }: {
  idProducto: number
  organizacion: string
  usuario: string
}) {
  const t = useTranslate()
  const cliente = useQueryClient()
  const clave = ['productos', 'campos-adicionales', organizacion, usuario, idProducto] as const
  const consulta = useQuery({
    queryKey: clave, queryFn: ({ signal }) => consultarCamposProducto(idProducto, signal), retry: false, gcTime: 0,
  })
  const guardar = useMutation({
    mutationFn: guardarCamposProducto.bind(null, idProducto),
    onSuccess: () => cliente.invalidateQueries({ queryKey: clave, exact: true }),
  })
  if (consulta.isPending) return <Cargando texto={t('Cargando campos adicionales…')} />
  if (consulta.isError) return <Aviso tono="error">{toApiError(consulta.error).message}</Aviso>
  if (consulta.data.length === 0) return <Aviso>{t('No hay campos adicionales visibles.')}</Aviso>

  const campos = consulta.data
  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!guardar.isPending) guardar.mutate(valoresEditables(campos, new FormData(evento.currentTarget)))
  }
  return (
    <form className="mt-4 grid gap-4" key={consulta.dataUpdatedAt} onSubmit={enviar}>
      <div className="grid gap-4 sm:grid-cols-2">
        {campos.map((campo) => <ControlCampo key={campo.clave} campo={campo} bloqueado={guardar.isPending} />)}
      </div>
      {guardar.isError && <Aviso tono="error">{toApiError(guardar.error).message}</Aviso>}
      {guardar.isSuccess && <Aviso>{t('Guardamos los campos adicionales.')}</Aviso>}
      {campos.some((campo) => campo.editable) && (
        <Button className="w-fit" type="submit" disabled={guardar.isPending}>{t('Guardar')}</Button>
      )}
    </form>
  )
}

function ControlCampo({ campo, bloqueado }: { campo: CampoProducto; bloqueado: boolean }) {
  const t = useTranslate()
  const id = useId()
  if (!campo.editable) {
    const valor = campo.tipo === 'BOOLEANO' && campo.valor != null ? t(campo.valor === 'true' ? 'Sí' : 'No') : campo.valor
    return <div className="grid gap-1 text-sm"><span className="font-medium">{campo.etiqueta}</span><span>{valor ?? '—'}</span></div>
  }
  return (
    <div className="grid gap-1 text-sm">
      <label htmlFor={id} className="font-medium">{campo.etiqueta}</label>
      {campo.tipo === 'BOOLEANO' ? (
        <select id={id} name={campo.clave} defaultValue={campo.valor ?? ''} required={campo.obligatorio}
          disabled={bloqueado} className="rounded-lg border bg-field px-3 py-2">
          <option value="">{t('Sin valor')}</option>
          <option value="true">{t('Sí')}</option>
          <option value="false">{t('No')}</option>
        </select>
      ) : (
        <Input id={id} name={campo.clave} defaultValue={campo.valor ?? ''} type={campo.tipo === 'FECHA' ? 'date' : 'text'}
          inputMode={campo.tipo === 'ENTERO' ? 'numeric' : campo.tipo === 'DECIMAL' ? 'decimal' : undefined}
          maxLength={1000} required={campo.obligatorio} disabled={bloqueado} />
      )}
    </div>
  )
}
