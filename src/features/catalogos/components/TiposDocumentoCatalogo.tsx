import { useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslate } from '@/shared/i18n/use-translate'
import { toApiError } from '@/shared/api'
import { Aviso, AvisoRequiereAprobacion, Button, Input } from '@/shared/ui'
import { solicitarTipo, useTiposIdentidad, type TipoIdentidad } from '@/features/clientes/api/documentos-identidad'

const FLAGS = [
  ['aplicaNatural', 'Persona natural'], ['aplicaJuridico', 'Persona jurídica'],
  ['requierePais', 'Requiere país emisor'], ['requiereVencimiento', 'Requiere vencimiento'],
  ['digitoVerificadorBloquea', 'Rechaza dígito verificador incorrecto'], ['permitePrincipal', 'Permite usarlo como principal'], ['activo', 'Tipo activo'],
] as const

export function TiposDocumentoCatalogo({ crear, editar }: { crear: boolean; editar: boolean }) {
  const t = useTranslate()
  const tipos = useTiposIdentidad(true)
  const cache = useQueryClient()
  const [seleccion, setSeleccion] = useState<TipoIdentidad | 'nuevo'>()
  const anterior = seleccion === 'nuevo' ? undefined : seleccion
  const admiteVigencia = tipos.data?.some((tipo) => tipo.admiteVigencia) ?? false
  const [solicitud, setSolicitud] = useState<number>()
  const guardar = useMutation({
    mutationFn: (form: FormData) => solicitarTipo({
      codigo: anterior?.codigo ?? String(form.get('codigo')).trim().toUpperCase(),
      nombre: String(form.get('nombre')).trim(),
      algoritmo: form.get('algoritmo') as TipoIdentidad['algoritmo'],
      patronCaracteres: form.get('patron') as TipoIdentidad['patronCaracteres'],
      longitudMinima: Number(form.get('minimo')),
      longitudMaxima: Number(form.get('maximo')),
      aplicaNatural: form.has('aplicaNatural'), aplicaJuridico: form.has('aplicaJuridico'),
      digitoVerificadorBloquea: form.has('digitoVerificadorBloquea'),
      requierePais: form.has('requierePais'), requiereVencimiento: form.has('requiereVencimiento'),
      permitePrincipal: form.has('permitePrincipal'), activo: form.has('activo'),
      accionAlVencer: form.get('vencimiento') as TipoIdentidad['accionAlVencer'],
      ...(admiteVigencia ? {
        vigenciaDesde: String(form.get('vigenciaDesde') ?? '') || null,
        vigenciaHasta: String(form.get('vigenciaHasta') ?? '') || null,
      } : {}),
      motivo: String(form.get('motivo')).trim(), version: anterior?.version,
    }),
    onSuccess: async (resultado) => {
      setSeleccion(undefined)
      setSolicitud(resultado.idSolicitud)
      await cache.invalidateQueries({ queryKey: ['catalogos', 'tipos-documento'] })
    },
  })
  const elegir = (valor: TipoIdentidad | 'nuevo') => {
    guardar.reset()
    setSolicitud(undefined)
    setSeleccion(valor)
  }
  const enviar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    guardar.mutate(new FormData(evento.currentTarget))
  }
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">{t('Tipos de documento')}</h2>
      {crear && <Button variant="outline" onClick={() => elegir('nuevo')}>{t('Nuevo tipo')}</Button>}
      {solicitud !== undefined && <AvisoRequiereAprobacion idSolicitud={solicitud} />}
      {tipos.isPending && <p role="status">{t('Cargando tipos…')}</p>}
      {tipos.isError && <Aviso tono="error"><Button variant="outline" onClick={() => void tipos.refetch()}>{t('Volver a cargar')}</Button></Aviso>}
      {tipos.data?.map((tipo) => (
        <div key={tipo.codigo} className="flex items-center justify-between gap-4 rounded-xl border border-border p-4">
          <div>
            <div>{tipo.nombre} ({tipo.codigo}) · {tipo.activo ? t('Activo') : t('Inactivo')}
              {tipo.vigente === false && <span> · {t('Fuera de vigencia')}</span>}
            </div>
            {tipo.vigenciaDesde && <div className="text-sm text-muted-foreground">{t('Vigente desde')} {tipo.vigenciaDesde}</div>}
            {tipo.vigenciaHasta && <div className="text-sm text-muted-foreground">{t('Vigente hasta')} {tipo.vigenciaHasta}</div>}
          </div>
          {editar && <Button variant="outline" onClick={() => elegir(tipo)}>{t('Editar')}</Button>}
        </div>
      ))}
      {seleccion && (
        <form key={anterior?.codigo ?? 'nuevo'} onSubmit={enviar} className="rounded-xl border border-border p-4">
          <fieldset disabled={guardar.isPending} className="grid gap-4 sm:grid-cols-2">
            <label>{t('Código')}<Input name="codigo" required pattern="[A-Za-z0-9]+" maxLength={10} defaultValue={anterior?.codigo} readOnly={!!anterior} /></label>
            <label>{t('Nombre')}<Input name="nombre" required maxLength={80} defaultValue={anterior?.nombre} /></label>
            <label>{t('Algoritmo')}
              <select name="algoritmo" className="ml-2 rounded border" defaultValue={anterior?.algoritmo ?? 'NINGUNO'}>
                <option value="NINGUNO">{t('Ninguno')}</option><option value="EC_CEDULA">{t('Cédula ecuatoriana')}</option><option value="EC_RUC">{t('RUC ecuatoriano')}</option>
              </select>
            </label>
            <label>{t('Caracteres')}
              <select name="patron" className="ml-2 rounded border" defaultValue={anterior?.patronCaracteres ?? 'ALFANUMERICO'}>
                <option value="ALFANUMERICO">{t('Letras y dígitos')}</option><option value="DIGITOS">{t('Solo dígitos')}</option>
              </select>
            </label>
            <label>{t('Longitud mínima')}<Input name="minimo" type="number" min={1} max={20} required defaultValue={anterior?.longitudMinima ?? 1} /></label>
            <label>{t('Longitud máxima')}<Input name="maximo" type="number" min={1} max={20} required defaultValue={anterior?.longitudMaxima ?? 20} /></label>
            {FLAGS.map(([campo, etiqueta]) => (
              <label key={campo} className="flex items-center gap-2">
                <input type="checkbox" name={campo} defaultChecked={anterior?.[campo] ?? (['aplicaNatural', 'activo', 'digitoVerificadorBloquea'].includes(campo))} />{t(etiqueta)}
              </label>
            ))}
            <label>{t('Al vencer')}
              <select name="vencimiento" className="ml-2 rounded border" defaultValue={anterior?.accionAlVencer ?? 'Avisar'}>
                <option value="Avisar">{t('Avisar')}</option><option value="Suspender">{t('Suspender')}</option>
              </select>
            </label>
            {admiteVigencia && <>
              <label>{t('Vigente desde')}<Input name="vigenciaDesde" type="date" defaultValue={anterior?.vigenciaDesde ?? ''} /></label>
              <label>{t('Vigente hasta')}<Input name="vigenciaHasta" type="date" defaultValue={anterior?.vigenciaHasta ?? ''} /></label>
            </>}
            <label>{t('Motivo')}<Input name="motivo" required maxLength={300} /></label>
            {guardar.isError && <Aviso tono="error">{toApiError(guardar.error).message}</Aviso>}
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit">{t('Enviar a aprobación')}</Button>
              <Button type="button" variant="outline" onClick={() => setSeleccion(undefined)}>{t('Cancelar')}</Button>
            </div>
          </fieldset>
        </form>
      )}
    </section>
  )
}
