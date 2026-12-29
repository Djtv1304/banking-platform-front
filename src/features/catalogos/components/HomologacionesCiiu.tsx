import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useRef, useState, type SubmitEvent } from 'react'

import { useAuthStore } from '@/features/auth'
import type { ActividadEconomica } from '@/features/catalogos/api/catalogos.contract'
import {
  altaHomologacionSchema,
  consultarHomologacionesCiiu,
  registrarHomologacionCiiu,
  sistemasHomologacionCiiu,
} from '@/features/catalogos/api/homologaciones-ciiu.api'
import { ApiError } from '@/shared/api'
import type { Message } from '@/shared/i18n/catalog'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando, Input } from '@/shared/ui'

type Actividad = Pick<ActividadEconomica, 'idActividadEconomica' | 'codigoCiiu' | 'descripcion'>
type ClaveConsulta = readonly ['catalogos', 'homologaciones-ciiu', string, string, number]

type Props = {
  actividad: Actividad
  puedeConsultar: boolean
  puedeCrear: boolean
}

export function HomologacionesCiiu({ actividad, puedeConsultar, puedeCrear }: Props) {
  const usuario = useAuthStore(s => s.user)
  if (!puedeConsultar || !usuario?.idOrganizacion) return null
  const clave: ClaveConsulta = ['catalogos', 'homologaciones-ciiu', usuario.idOrganizacion, usuario.idUsuario, actividad.idActividadEconomica]

  return <PanelHomologaciones key={JSON.stringify(clave)} actividad={actividad} puedeCrear={puedeCrear} clave={clave} />
}

function mensajeError(error: unknown, guardando = false): Message {
  const estado = error instanceof ApiError ? error.status : null
  switch (estado) {
    case 403: return 'No tienes permiso para esta operación.'
    case 404: return 'La actividad económica no está vigente.'
    case 409: return 'Ya existe una equivalencia para ese sistema en las fechas indicadas.'
    case 422: return 'Revisa el código y las fechas de vigencia.'
    default: return guardando ? 'No se pudo registrar la equivalencia.' : 'No se pudieron consultar las equivalencias.'
  }
}

function PanelHomologaciones({ actividad, puedeCrear, clave }: {
  actividad: Actividad
  puedeCrear: boolean
  clave: ClaveConsulta
}) {
  const t = useTranslate()
  const idTitulo = useId()
  const cliente = useQueryClient()
  const envioPendiente = useRef(false)
  const [entradaInvalida, setEntradaInvalida] = useState(false)
  const [anio, consultarAnio] = useState<number>()
  const idActividad = actividad.idActividadEconomica
  const consulta = useQuery({
    queryKey: anio === undefined ? clave : [...clave, anio],
    queryFn: ({ signal }) => consultarHomologacionesCiiu(idActividad, signal, anio),
    gcTime: 0,
    retry: false,
  })
  const alta = useMutation({
    mutationFn: registrarHomologacionCiiu.bind(null, idActividad),
    retry: false,
    onSuccess: () => cliente.invalidateQueries({ queryKey: clave }),
  })

  function mostrarAnio(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    const valor = Number(new FormData(evento.currentTarget).get('anio'))
    if (Number.isInteger(valor) && valor >= 1900 && valor <= 9998) consultarAnio(valor)
  }

  async function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!puedeCrear || !consulta.isSuccess || envioPendiente.current) return
    const formulario = evento.currentTarget
    const campos = new FormData(formulario)
    const resultado = altaHomologacionSchema.safeParse({
      sistema: campos.get('sistema'),
      codigoExterno: campos.get('codigoExterno'),
      vigenciaDesde: campos.get('vigenciaDesde'),
      vigenciaHasta: campos.get('vigenciaHasta') || null,
    })
    setEntradaInvalida(!resultado.success)
    alta.reset()
    if (!resultado.success) return

    envioPendiente.current = true
    try {
      await alta.mutateAsync(resultado.data)
      formulario.reset()
    } catch {
      // El error se presenta desde el estado de la mutación.
    } finally {
      envioPendiente.current = false
    }
  }

  return (
    <section aria-labelledby={idTitulo} className="space-y-4 rounded-xl border border-border p-4">
      <h3 id={idTitulo} className="font-semibold">{t('Equivalencias CIIU')}</h3>
      <p className="text-sm text-muted-foreground">{[actividad.codigoCiiu, actividad.descripcion].filter(Boolean).join(' · ')}</p>
      <form onSubmit={mostrarAnio} className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-sm">
          <span>{t('Año del historial de equivalencias')}</span>
          <Input type="number" name="anio" required min={1900} max={9998} defaultValue={new Date().getFullYear()} />
        </label>
        <Button type="submit" variant="secondary">{t('Consultar año')}</Button>
        {anio !== undefined && <Button type="button" variant="ghost" onClick={() => consultarAnio(undefined)}>{t('Consultar equivalencias vigentes')}</Button>}
      </form>
      {anio !== undefined && <p className="text-sm" role="status">{t('Equivalencias del año {anio}', { anio })}</p>}
      {consulta.isPending && <Cargando texto={t('Consultando equivalencias…')} />}
      {consulta.isError && (
        <Aviso tono="error">
          <span>{t(mensajeError(consulta.error))}</span>
          <Button type="button" size="sm" variant="secondary" onClick={() => void consulta.refetch()}>{t('Volver a cargar')}</Button>
        </Aviso>
      )}
      {consulta.isSuccess && (
        consulta.data.length === 0
          ? <Aviso>{t(anio === undefined ? 'No hay equivalencias vigentes.' : 'No hay equivalencias para ese año.')}</Aviso>
          : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm" aria-labelledby={idTitulo}>
                <thead>
                  <tr className="border-b border-border">
                    <th scope="col" className="p-2">{t('Sistema externo')}</th>
                    <th scope="col" className="p-2">{t('Código externo')}</th>
                    <th scope="col" className="p-2">{t('Vigencia desde')}</th>
                    <th scope="col" className="p-2">{t('Vigencia hasta')}</th>
                  </tr>
                </thead>
                <tbody>
                  {consulta.data.map(fila => (
                    <tr key={fila.idHomologacion} className="border-b border-border">
                      <td className="p-2">{fila.sistema}</td>
                      <td className="p-2">{fila.codigoExterno}</td>
                      <td className="p-2"><time dateTime={fila.vigenciaDesde}>{fila.vigenciaDesde}</time></td>
                      <td className="p-2">{fila.vigenciaHasta ? <time dateTime={fila.vigenciaHasta}>{fila.vigenciaHasta}</time> : t('Sin fecha de fin')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
      )}
      {puedeCrear && anio === undefined && alta.isSuccess && <Aviso>{t('Equivalencia registrada. La lista muestra las vigentes a la fecha.')}</Aviso>}
      {puedeCrear && anio === undefined && alta.isError && <Aviso tono="error">{t(mensajeError(alta.error, true))}</Aviso>}
      {puedeCrear && anio === undefined && consulta.isSuccess && (
        <form onSubmit={enviar} className="space-y-3 border-t border-border pt-4">
          {entradaInvalida && <Aviso tono="error">{t('Revisa el código y las fechas de vigencia.')}</Aviso>}
          <fieldset disabled={alta.isPending} className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span>{t('Sistema externo')}</span>
              <select defaultValue="" name="sistema" required className="block w-full rounded-lg border border-border bg-field p-2">
                <option value="" disabled>{t('Elige una opción.')}</option>
                {sistemasHomologacionCiiu.map(sistema => <option key={sistema} value={sistema}>{sistema}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span>{t('Código externo')}</span>
              <Input name="codigoExterno" required />
            </label>
            <label className="space-y-1 text-sm">
              <span>{t('Vigencia desde')}</span>
              <Input type="date" name="vigenciaDesde" required />
            </label>
            <label className="space-y-1 text-sm">
              <span>{t('Vigencia hasta')}</span>
              <Input type="date" name="vigenciaHasta" />
            </label>
          </fieldset>
          <Button type="submit" disabled={alta.isPending}>{t('Registrar equivalencia')}</Button>
        </form>
      )}
    </section>
  )
}
