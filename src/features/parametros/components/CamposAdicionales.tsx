import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type SubmitEvent } from 'react'

import { useAuthStore } from '@/features/auth'
import { AvisoOcultamiento, PanelRevelacion } from '@/features/clientes/components/CampoEnmascarado'
import { useDesafioRevelacion, usePuedeVerSensible } from '@/features/clientes/hooks/useRevelacion'
import {
  consultarCampos,
  consultarCamposPersonales,
  desafiarCampoPersonal,
  guardarCampos,
  guardarCamposPersonales,
  prefijoCampos,
  revelarCampoPersonal,
  valoresEditables,
  type CampoAdicional,
  type RecursoCampos,
  type ValoresCampos,
} from '@/features/parametros/api/campos-valores.api'
import { toApiError } from '@/shared/api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando, Input } from '@/shared/ui'

export function CamposAdicionales({ recurso, idRecurso }: { recurso: RecursoCampos; idRecurso: number | string }) {
  const t = useTranslate()
  const usuario = useAuthStore((s) => s.user)
  const [abierto, setAbierto] = useState(false)
  if (!usuario?.idOrganizacion) return null
  const sesion = [usuario.idOrganizacion, usuario.idUsuario] as const
  const claveEditor = JSON.stringify([...sesion, recurso, idRecurso])
  const esFichaCliente = recurso === 'clientes' || recurso === 'empresas'
  const verPanelPersonal = recurso !== 'garantias' || usuario.roles.some(rol => rol === 'ASESOR' || rol === 'ADMIN')

  return (
    <details onToggle={(evento) => setAbierto(evento.currentTarget.open)} className="rounded-2xl border bg-card p-4">
      <summary className="cursor-pointer font-semibold text-heading">{t(recurso === 'empresas' ? 'Campos adicionales de la empresa' : 'Campos adicionales')}</summary>
      {abierto && <EditorCampos key={claveEditor} recurso={recurso} idRecurso={idRecurso} sesion={sesion} />}
      {abierto && esFichaCliente && (
        <CamposPersonalesCliente key={`personales:${claveEditor}`} recurso={recurso} idRecurso={idRecurso} sesion={sesion} />
      )}
      {abierto && !esFichaCliente && verPanelPersonal && (
        <CamposPersonales key={`personales:${claveEditor}`} recurso={recurso} idRecurso={idRecurso} sesion={sesion} />
      )}
    </details>
  )
}

function EditorCampos({ recurso, idRecurso, sesion }: {
  recurso: RecursoCampos
  idRecurso: number | string
  sesion: readonly [string, string]
}) {
  const t = useTranslate()
  const cliente = useQueryClient()
  const clave = [...prefijoCampos(recurso, sesion), idRecurso] as const
  const consulta = useQuery({
    queryKey: clave, queryFn: ({ signal }) => consultarCampos(recurso, idRecurso, signal), retry: false, gcTime: 0,
  })
  const guardar = useMutation({
    mutationFn: (valores: ValoresCampos) => guardarCampos(recurso, idRecurso, valores),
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
    <form className="mt-4 grid gap-4" onSubmit={enviar}>
      <div className="grid gap-4 sm:grid-cols-2">
        {campos.map((campo) => <ControlCampo key={JSON.stringify([campo.clave, campo.tipo, campo.valor])}
          campo={campo} bloqueado={guardar.isPending} />)}
      </div>
      {guardar.isError && <Aviso tono="error">{toApiError(guardar.error).message}</Aviso>}
      {guardar.isSuccess && <Aviso>{t('Guardamos los campos adicionales.')}</Aviso>}
      {campos.some((campo) => campo.editable) && (
        <Button className="w-fit" type="submit" disabled={guardar.isPending}>{t('Guardar')}</Button>
      )}
    </form>
  )
}

function ControlCampo({ campo, bloqueado, permitirConservar = false }: {
  campo: CampoAdicional
  bloqueado: boolean
  permitirConservar?: boolean
}) {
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
        <select id={id} name={campo.clave} defaultValue={campo.valor ?? ''} required={campo.obligatorio && !permitirConservar}
          disabled={bloqueado} className="rounded-lg border bg-field px-3 py-2">
          <option value="">{t(permitirConservar ? 'Conservar el valor' : 'Sin valor')}</option>
          <option value="true">{t('Sí')}</option>
          <option value="false">{t('No')}</option>
        </select>
      ) : (
        <Input id={id} name={campo.clave} defaultValue={campo.valor ?? ''} type={campo.tipo === 'FECHA' ? 'date' : 'text'}
          inputMode={campo.tipo === 'ENTERO' ? 'numeric' : campo.tipo === 'DECIMAL' ? 'decimal' : undefined}
          maxLength={1000} required={campo.obligatorio && !permitirConservar} disabled={bloqueado} />
      )}
      {permitirConservar && !campo.obligatorio && (
        <label className="flex gap-2">
          <input type="checkbox" name={`borrar:${campo.clave}`} disabled={bloqueado} />
          {t('Eliminar el valor guardado')}
        </label>
      )}
      {permitirConservar && campo.obligatorio && <span className="text-muted-foreground">{t('Campo obligatorio')}</span>}
    </div>
  )
}

function CamposPersonalesCliente(props: Parameters<typeof CamposPersonales>[0]) {
  return usePuedeVerSensible() ? <CamposPersonales {...props} /> : null
}

function CamposPersonales({ recurso, idRecurso, sesion }: {
  recurso: RecursoCampos
  idRecurso: number | string
  sesion: readonly [string, string]
}) {
  const t = useTranslate()
  const titulo = useId()
  const consulta = useQuery({
    queryKey: [...prefijoCampos(recurso, sesion, true), idRecurso],
    queryFn: ({ signal }) => consultarCamposPersonales(recurso, idRecurso, signal),
    retry: false,
    gcTime: 0,
  })
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState<{ texto: string; error: boolean } | null>(null)
  const [version, setVersion] = useState(0)
  const campos = consulta.data ?? []
  const editables = campos.filter(campo => campo.editable)

  async function guardar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (guardando) return
    const formulario = evento.currentTarget
    const entradas = new FormData(formulario)
    const editados = valoresEditables(editables, entradas)
    const valores = Object.fromEntries(editables.flatMap<[string, ValoresCampos[string]]>(campo => {
      if (entradas.has(`borrar:${campo.clave}`) && !campo.obligatorio) return [[campo.clave, null]]
      return editados[campo.clave] == null ? [] : [[campo.clave, editados[campo.clave]]]
    }))
    setGuardando(true)
    setMensaje(null)
    try {
      await guardarCamposPersonales(recurso, idRecurso, valores)
      formulario.reset()
      setVersion(valor => valor + 1)
      setMensaje({ texto: t('Guardamos los campos personales.'), error: false })
    } catch (error) {
      setMensaje({ texto: toApiError(error).message, error: true })
    } finally {
      setGuardando(false)
    }
  }

  if (consulta.isError) return <Aviso tono="error">{toApiError(consulta.error).message}</Aviso>
  if (consulta.isPending) return <Cargando texto={t('Cargando campos personales…')} />
  if (campos.length === 0) return null

  return (
    <section className="mt-5 grid gap-4 border-t pt-4" aria-labelledby={titulo}>
      <h3 id={titulo} className="text-sm font-semibold">{t('Campos personales adicionales')}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        {campos.map(campo => <RevelarCampoPersonal key={`${campo.clave}:${version}`} recurso={recurso} idRecurso={idRecurso} campo={campo} />)}
      </div>
      {editables.length > 0 && (
        <form className="grid gap-4" onSubmit={evento => { void guardar(evento) }} autoComplete="off">
          <p className="text-sm text-muted-foreground">{t('Deja vacío un campo para conservar su valor.')}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {editables.map(campo => <ControlCampo key={campo.clave} campo={campo} bloqueado={guardando} permitirConservar />)}
          </div>
          <Button type="submit" className="w-fit" disabled={guardando}>{t('Guardar campos personales')}</Button>
        </form>
      )}
      {mensaje && <Aviso tono={mensaje.error ? 'error' : undefined}>{mensaje.texto}</Aviso>}
    </section>
  )
}

function RevelarCampoPersonal({ recurso, idRecurso, campo }: {
  recurso: RecursoCampos
  idRecurso: number | string
  campo: CampoAdicional
}) {
  const t = useTranslate()
  const id = useId()
  const control = useDesafioRevelacion(
    () => desafiarCampoPersonal(recurso, idRecurso, campo.clave),
    prueba => revelarCampoPersonal(recurso, idRecurso, campo.clave, prueba),
  )
  const { fase, datos } = control.estado
  const valor = campo.tipo === 'BOOLEANO' && datos?.valor != null ? t(datos.valor === 'true' ? 'Sí' : 'No') : datos?.valor

  return (
    <div className="grid gap-2 text-sm">
      <span className="font-medium">{campo.etiqueta}</span>
      {fase === 'cerrado' && (
        <Button type="button" size="sm" variant="outline" className="w-fit" onClick={control.abrir}
          aria-label={t('Mostrar valor completo: {etiqueta}').replace('{etiqueta}', campo.etiqueta)}>
          {t('Mostrar valor completo')}
        </Button>
      )}
      {fase === 'visible' && (
        <>
          <span className="break-all">{valor ?? t('Sin dato registrado')}</span>
          <Button type="button" size="sm" variant="outline" className="w-fit" onClick={control.ocultar}>{t('Ocultar')}</Button>
          <AvisoOcultamiento />
        </>
      )}
      <PanelRevelacion id={id} etiqueta={campo.etiqueta} control={control} />
    </div>
  )
}
