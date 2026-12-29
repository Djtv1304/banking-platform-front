import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type SubmitEvent } from 'react'
import { z } from 'zod'

import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import { DisenoComprobante } from '@/features/parametros/components/DisenoComprobante'
import { EditarTextosFichaCliente } from '@/features/parametros/components/TextosFichaCliente'
import { apiClient, toApiError } from '@/shared/api'
import { useLanguageStore } from '@/shared/i18n/language-store'
import { Aviso, Button, Input, Textarea } from '@/shared/ui'

const base = '/api/v1/parametros/personalizacion'
const pantalla = 'parametros'
const version = '1'
const claveManual = `${pantalla}-v${version}`
const etiquetas = z.array(z.object({ clave: z.string(), texto: z.string() }))
const ayuda = z.object({ texto: z.string(), manualClave: z.string().nullable() })

export function PersonalizacionParametros({ titulo }: { titulo: string }) {
  const usuario = useAuthStore(s => s.user)
  const puedeEditar = usePuedeFuncion('parametros.consultar', Boolean(usuario?.roles.includes('ADMIN')))
  const idioma = useLanguageStore(s => s.language)
  if (!usuario?.idOrganizacion) return <h1 className="text-4xl font-bold text-heading">{titulo}</h1>
  const sesion = [usuario.idOrganizacion, usuario.idUsuario] as const
  return <Contenido key={JSON.stringify([...sesion, idioma])} titulo={titulo} idioma={idioma}
    sesion={sesion} puedeEditar={puedeEditar && usuario.roles.includes('ADMIN')} />
}

function ManualParametros({ idioma }: { idioma: string }) {
  const en = idioma.startsWith('en')
  return (
    <details className="rounded-lg border border-border p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        {en ? `Parameters manual · Version ${version}` : `Manual de Parámetros · Versión ${version}`}
      </summary>
      <ol className="mt-2 list-decimal space-y-2 pl-5">
        <li>{en
          ? 'Use Customize this screen to change the title or contextual help for your cooperative.'
          : 'Usa Personalizar esta pantalla para cambiar el título o la ayuda contextual de tu cooperativa.'}</li>
        <li>{en
          ? 'In Additional fields, choose the applicable area, set the data type and give each role only the required access.'
          : 'En Campos adicionales, elige el ámbito, el tipo de dato y el acceso mínimo que necesita cada rol.'}</li>
        <li>{en
          ? 'Make a field required only when staff can provide that value in the appropriate record.'
          : 'Marca un campo como obligatorio cuando el personal pueda completar ese dato en la ficha correspondiente.'}</li>
      </ol>
    </details>
  )
}

function Contenido({ titulo, idioma, sesion, puedeEditar }: {
  titulo: string
  idioma: string
  sesion: readonly [string, string]
  puedeEditar: boolean
}) {
  const cache = useQueryClient()
  const claveEtiquetas = ['personalizacion', ...sesion, idioma, 'etiquetas'] as const
  const claveAyuda = ['personalizacion', ...sesion, idioma, pantalla, version] as const
  const consultaEtiquetas = useQuery({
    queryKey: claveEtiquetas, retry: false, gcTime: 0,
    queryFn: async ({ signal }) => etiquetas.parse((await apiClient.get(`${base}/etiquetas/${idioma}`, { signal })).data),
  })
  const rutaAyuda = `${base}/ayuda/${pantalla}/${version}/${idioma}`
  const consultaAyuda = useQuery({
    queryKey: claveAyuda, retry: false, gcTime: 0,
    queryFn: async ({ signal }) => {
      try {
        return ayuda.parse((await apiClient.get(rutaAyuda, { signal })).data)
      } catch (error) {
        if (toApiError(error).status === 404) return null
        throw error
      }
    },
  })
  const guardar = useMutation({
    mutationFn: async ({ tipo, texto, manual }: { tipo: 'etiqueta' | 'ayuda'; texto: string; manual: boolean }) => {
      if (tipo === 'etiqueta') await apiClient.put(`${base}/etiquetas/${pantalla}.titulo/${idioma}`, { texto })
      else {
        const anterior = consultaAyuda.data?.manualClave ?? null
        const manualClave = manual ? claveManual : anterior === claveManual ? null : anterior
        await apiClient.put(rutaAyuda, { texto, manualClave })
      }
    },
    onSuccess: (_, { tipo }) => cache.invalidateQueries({ queryKey: tipo === 'etiqueta' ? claveEtiquetas : claveAyuda, exact: true }),
  })
  function enviar(evento: SubmitEvent<HTMLFormElement>, tipo: 'etiqueta' | 'ayuda') {
    evento.preventDefault()
    if (!puedeEditar || guardar.isPending) return
    const datos = new FormData(evento.currentTarget)
    const texto = String(datos.get('texto') ?? '').trim()
    if (texto) guardar.mutate({ tipo, texto, manual: datos.has('manual') })
  }
  const tituloVisible = consultaEtiquetas.data?.find(e => e.clave === `${pantalla}.titulo`)?.texto ?? titulo
  return (
    <div className="grid gap-3">
      <h1 className="text-4xl font-bold tracking-tight text-heading">{tituloVisible}</h1>
      {consultaAyuda.data && <details className="rounded-lg border border-border p-3 text-sm">
        <summary className="cursor-pointer font-medium">Ayuda de Parámetros</summary>
        <p className="mt-2 whitespace-pre-wrap break-words">{consultaAyuda.data.texto}</p>
      </details>}
      {consultaAyuda.data?.manualClave === claveManual && <ManualParametros idioma={idioma} />}
      {puedeEditar && <EditarTextosFichaCliente />}
      {puedeEditar && <DisenoComprobante sesion={sesion} />}
      {puedeEditar && <details className="rounded-lg border border-border p-3 text-sm">
        <summary className="cursor-pointer font-medium">Personalizar esta pantalla</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <form className="grid gap-2" onSubmit={evento => enviar(evento, 'etiqueta')}>
            <label className="grid gap-1">Título
              <Input key={tituloVisible} name="texto" defaultValue={tituloVisible} maxLength={200} required />
            </label>
            <Button type="submit" className="w-fit" disabled={guardar.isPending}>Guardar título</Button>
          </form>
          <form className="grid gap-2" onSubmit={evento => enviar(evento, 'ayuda')}>
            <label className="grid gap-1">Texto de ayuda
              <Textarea key={consultaAyuda.data?.texto} name="texto" defaultValue={consultaAyuda.data?.texto} maxLength={2000} required />
            </label>
            <label className="flex items-center gap-2">
              <input key={consultaAyuda.data?.manualClave ?? 'sin-manual'} type="checkbox" name="manual"
                defaultChecked={consultaAyuda.data?.manualClave === claveManual} disabled={consultaAyuda.isPending || consultaAyuda.isError} />
              Mostrar el manual de esta versión
            </label>
            <Button type="submit" className="w-fit" disabled={guardar.isPending || consultaAyuda.isPending || consultaAyuda.isError}>Guardar ayuda</Button>
          </form>
        </div>
        {(consultaEtiquetas.isError || consultaAyuda.isError || guardar.isError) &&
          <Aviso tono="error">{toApiError(guardar.error ?? consultaEtiquetas.error ?? consultaAyuda.error).message}</Aviso>}
      </details>}
    </div>
  )
}
