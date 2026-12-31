import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type SubmitEvent } from 'react'
import { z } from 'zod'

import { useAuthStore } from '@/features/auth'
import { CamposAdicionales } from '@/features/parametros/components/CamposAdicionales'
import { useCanales } from '@/features/catalogos/hooks/useCatalogos'
import { OperacionesCanal } from '@/features/catalogos/components/OperacionesCanal'
import { ProductosCanal } from '@/features/catalogos/components/ProductosCanal'
import { apiClient } from '@/shared/api'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando, Input } from '@/shared/ui'

const intervalo = z.object({
  diaIso: z.number().int().min(1).max(7),
  abreMinuto: z.number().int().min(0).max(1439).nullable(),
  cierraMinuto: z.number().int().min(1).max(1440).nullable(),
})
type Intervalo = z.infer<typeof intervalo>
const semana = [1, 2, 3, 4, 5, 6, 7]
const ruta = (idCanal: number) => `/api/v1/catalogos/canales/${idCanal}/horario`
const formato = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

function minutos(valor: FormDataEntryValue | null) {
  if (typeof valor !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(valor)) return NaN
  const [h, m] = valor.split(':').map(Number)
  return h * 60 + m
}

export function HorariosCanal({ puedeEditar }: { puedeEditar: boolean }) {
  const usuario = useAuthStore(s => s.user)
  if (!usuario?.idOrganizacion) return null
  const sesion = [usuario.idOrganizacion, usuario.idUsuario] as const
  return <SelectorCanal key={JSON.stringify(sesion)} sesion={sesion} puedeEditar={puedeEditar} />
}

function SelectorCanal({ sesion, puedeEditar }: { sesion: readonly [string, string]; puedeEditar: boolean }) {
  const t = useTranslate()
  const id = useId()
  const { data, isPending, isError } = useCanales()
  const [seleccion, seleccionar] = useState<string | null>(null)
  const valor = seleccion ?? (data.length === 1 ? String(data[0].idCanal) : '')
  const canal = data.find(c => String(c.idCanal) === valor)
  return (
    <section aria-labelledby={id} className="grid gap-3 rounded-xl border bg-card p-4">
      <h2 id={id} className="font-semibold text-heading">{t('Horarios por canal')}</h2>
      {isPending ? <Cargando texto={t('Consultando horarios…')} /> : isError
        ? <Aviso tono="error">{t('No se pudieron consultar los horarios.')}</Aviso>
        : <label className="grid gap-1 text-sm">
          {t('Canal')}
          <select className="rounded-lg border bg-field px-3 py-2" value={valor} onChange={e => seleccionar(e.target.value)}>
            <option value="">{t('Selecciona un canal')}</option>
            {data.map(c => <option key={c.idCanal} value={c.idCanal}>{c.nombreCanal}</option>)}
          </select>
        </label>}
      {canal && (
        <>
          <PanelHorario key={canal.idCanal} idCanal={canal.idCanal} sesion={sesion} puedeEditar={puedeEditar} />
          <ProductosCanal idCanal={canal.idCanal} />
          <OperacionesCanal key={canal.idCanal} idCanal={canal.idCanal} sesion={sesion} />
          <CamposAdicionales key={'campos-' + canal.idCanal} recurso="canales" idRecurso={canal.idCanal} />
        </>
      )}
    </section>
  )
}

function PanelHorario({ idCanal, sesion, puedeEditar }: { idCanal: number; sesion: readonly [string, string]; puedeEditar: boolean }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const cliente = useQueryClient()
  const clave = ['catalogos', 'horarios-canal', ...sesion, idCanal] as const
  const [dia, seleccionarDia] = useState(1)
  const [invalido, setInvalido] = useState(false)
  const consulta = useQuery({
    queryKey: clave, retry: false, gcTime: 0,
    queryFn: async ({ signal }) => intervalo.array().parse((await apiClient.get(ruta(idCanal), { signal })).data),
  })
  const guardar = useMutation({
    mutationFn: async ({ diaIso, ...datos }: Intervalo) => intervalo.parse((await apiClient.put(`${ruta(idCanal)}/${diaIso}`, datos)).data),
    onSuccess: () => cliente.invalidateQueries({ queryKey: clave, exact: true }),
  })
  if (consulta.isPending) return <Cargando texto={t('Consultando horarios…')} />
  if (consulta.isError) return <Aviso tono="error">{t('No se pudieron consultar los horarios.')}</Aviso>
  const hora = consulta.data.find(fila => fila.diaIso === dia)
  const diaTexto = new Intl.DateTimeFormat(idioma, { weekday: 'long', timeZone: 'UTC' })

  function enviar(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!puedeEditar || guardar.isPending) return
    const datos = new FormData(e.currentTarget)
    const cerrado = datos.has('cerrado')
    const abre = minutos(datos.get('abre'))
    const cierra = minutos(datos.get('cierra'))
    const error = !cerrado && !(abre < cierra)
    setInvalido(error)
    guardar.reset()
    if (!error) guardar.mutate({ diaIso: dia, abreMinuto: cerrado ? null : abre, cierraMinuto: cerrado ? null : cierra })
  }

  return (
    <>
      <label className="grid gap-1 text-sm">
        {t('Día de la semana')}
        <select className="rounded-lg border bg-field px-3 py-2" value={dia} disabled={guardar.isPending} onChange={e => { seleccionarDia(Number(e.target.value)); setInvalido(false); guardar.reset() }}>
          {semana.map(d => <option key={d} value={d}>{diaTexto.format(Date.UTC(2024, 0, d))}</option>)}
        </select>
      </label>
      <p className="text-sm">{hora ? hora.abreMinuto === null || hora.cierraMinuto === null
        ? t('Día cerrado') : `${formato(hora.abreMinuto)} – ${formato(hora.cierraMinuto)}`
        : t('Horario sin configurar')}</p>
      {puedeEditar && <form key={`${dia}:${hora?.abreMinuto}:${hora?.cierraMinuto}`} className="grid gap-2" onSubmit={enviar}>
        <div className="grid gap-2 sm:grid-cols-2">
          <label>{t('Apertura (HH:MM)')}<Input name="abre" placeholder="08:00" defaultValue={hora?.abreMinuto != null ? formato(hora.abreMinuto) : ''} /></label>
          <label>{t('Cierre (HH:MM)')}<Input name="cierra" placeholder="17:00" defaultValue={hora?.cierraMinuto != null ? formato(hora.cierraMinuto) : ''} /></label>
        </div>
        <label><input type="checkbox" name="cerrado" defaultChecked={hora?.abreMinuto === null} /> {t('Día cerrado')}</label>
        {invalido && <Aviso tono="error">{t('Revisa las horas de apertura y cierre.')}</Aviso>}
        {guardar.isError && <Aviso tono="error">{t('No se pudo guardar el horario.')}</Aviso>}
        {guardar.isSuccess && <p role="status">{t('Horario guardado.')}</p>}
        <Button type="submit" disabled={guardar.isPending}>{t('Guardar')}</Button>
      </form>}
    </>
  )
}
