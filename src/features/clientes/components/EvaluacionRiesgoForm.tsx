import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button, Checkbox, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Label } from '@/shared/ui'
import { Field } from '@/features/clientes/components/form-fields'
import { MAX_ANTECEDENTES, listarTiposAntecedente, riesgoCreateSchema, type RiesgoCreate, type TipoAntecedente } from '@/features/clientes/api/riesgo'
import { mensajeErrorRiesgo } from '@/features/clientes/components/riesgo-presentacion'
import type { Message } from '@/shared/i18n/catalog'
import { useTranslate } from '@/shared/i18n/use-translate'

/*
 * E5-06 · El personal solo declara lo que encontró: si el cliente es PEP y TODOS sus
 * antecedentes (lista de verificación). El nivel LAFT y el resultado los calcula el
 * backend al enviar; el formulario no los muestra ni los anticipa, así no se pueden
 * probar combinaciones. Enviada la evaluación, no se cambia: volver a evaluar exige
 * una reevaluación que autoriza un supervisor o administrador.
 */

interface Props {
  nombre: string
  ocupado: boolean
  error: Error | null
  guardar: (entrada: RiesgoCreate) => Promise<void>
  cancelar: () => void
  /** Se usa una reevaluación autorizada (solo cambia los textos) */
  reevaluacion?: boolean
  /** Paso del registro: enviar registra al cliente con esta verificación (solo cambia los textos) */
  alta?: boolean
  /** La verificación viaja en la solicitud de reincorporación (solo cambia los textos) */
  reincorporacion?: boolean
}

type Pep = '' | 'si' | 'no'

/** Antecedentes por grupo del COIP, en el orden del catálogo; los anteriores sin grupo al final */
function gruposAntecedentes(tipos: TipoAntecedente[]): [string | null, TipoAntecedente[]][] {
  const grupos = new Map<string | null, TipoAntecedente[]>()
  for (const tipo of tipos) {
    const grupo = tipo.grupoCoip ?? null
    grupos.set(grupo, [...(grupos.get(grupo) ?? []), tipo])
  }
  return [...grupos.entries()]
}

export function EvaluacionRiesgoForm({ nombre, ocupado, error, guardar, cancelar, reevaluacion = false, alta = false, reincorporacion = false }: Props) {
  const t = useTranslate()
  const [pep, setPep] = useState<Pep>('')
  const [marcados, setMarcados] = useState<number[]>([])
  const [ninguno, setNinguno] = useState(false)
  const [observaciones, setObservaciones] = useState('')
  const [errores, setErrores] = useState<Record<string, Message | ''>>({})
  const [confirmacion, setConfirmacion] = useState<RiesgoCreate | null>(null)
  const catalogo = useQuery({
    queryKey: ['catalogos', 'tipos-antecedente'],
    queryFn: ({ signal }) => listarTiposAntecedente(signal),
    staleTime: 60_000, refetchInterval: 60_000, refetchOnMount: 'always', retry: false,
  })
  const tipos = catalogo.data ?? []
  const bloqueado = ocupado || catalogo.isPending || catalogo.isError
  const nombreDe = (id: number) => tipos.find((tipo) => tipo.idTipoAntecedente === id)?.nombre ?? t('Tipo #{id}', { id })

  function alternar(id: number, marcado: boolean) {
    setNinguno(false)
    setMarcados((actual) => (marcado ? [...actual, id] : actual.filter((otro) => otro !== id)))
    setErrores((actual) => ({ ...actual, antecedentes: '' }))
  }

  function revisar(evento: FormEvent) {
    evento.preventDefault()
    const campos: Record<string, Message | ''> = {}
    if (!pep) campos.esPEP = 'Indica si es una persona expuesta políticamente.'
    if (!ninguno && marcados.length === 0) campos.antecedentes = 'Marca cada antecedente encontrado o "Ninguno".'
    if (!ninguno && marcados.some(id => !tipos.some(tipo => tipo.idTipoAntecedente === id))) {
      campos.antecedentes = 'Revisa los antecedentes seleccionados.'
      setMarcados(actual => actual.filter(id => tipos.some(tipo => tipo.idTipoAntecedente === id)))
    }
    const entrada = riesgoCreateSchema.safeParse({ esPEP: pep === 'si', antecedentes: ninguno ? [] : marcados, observaciones: observaciones.trim() || null })
    if (!entrada.success) {
      for (const issue of entrada.error.issues) {
        const campo = String(issue.path[0])
        campos[campo] ??= campo === 'observaciones'
          ? 'Usa hasta 250 caracteres.'
          : issue.code === 'too_big'
            ? 'Marca hasta {cantidad} antecedentes.'
            : issue.code === 'custom'
              ? 'Cada antecedente se marca una sola vez.'
              : 'Revisa los antecedentes seleccionados.'
      }
    }
    setErrores(campos)
    if (!Object.keys(campos).length && entrada.success) setConfirmacion(entrada.data)
  }

  async function confirmar() {
    if (!confirmacion || ocupado) return
    try { await guardar(confirmacion) } catch { setConfirmacion(null) }
  }

  const textoEnviar = reincorporacion ? 'Solicitar reincorporación' : alta ? 'Registrar cliente' : reevaluacion ? 'Enviar reevaluación' : 'Enviar evaluación'

  return (
    <>
      <form onSubmit={revisar} noValidate className="flex flex-col gap-5">
        <p className="text-sm text-muted-foreground">
          {t('Declara lo que encontró la verificación del cliente. El sistema calcula el nivel de riesgo y si el cliente puede registrarse.')}
        </p>
        <fieldset disabled={ocupado} className="grid min-w-0 gap-5">
          <fieldset aria-describedby={errores.esPEP ? 'riesgo-pep-error' : undefined} className="flex flex-col gap-2">
            <legend className="text-sm font-medium text-heading">{t('Persona expuesta políticamente (PEP)')}</legend>
            <div role="radiogroup" className="flex flex-wrap gap-6">
              {(['no', 'si'] as const).map((valor) => (
                <label key={valor} className="flex items-center gap-2 text-sm">
                  <input type="radio" name="riesgo-pep" value={valor} checked={pep === valor}
                    onChange={() => { setPep(valor); setErrores((actual) => ({ ...actual, esPEP: '' })) }}
                    className="size-4 accent-primary" aria-invalid={!!errores.esPEP} />
                  {valor === 'si' ? t('Sí') : t('No')}
                </label>
              ))}
            </div>
            {errores.esPEP && <p id="riesgo-pep-error" role="alert" className="text-sm text-destructive">{t(errores.esPEP)}</p>}
          </fieldset>

          <fieldset aria-describedby={errores.antecedentes ? 'riesgo-antecedentes-error' : 'riesgo-antecedentes-ayuda'} className="flex flex-col gap-3">
            <legend className="text-sm font-medium text-heading">{t('Antecedentes encontrados')}</legend>
            <p id="riesgo-antecedentes-ayuda" className="text-sm text-muted-foreground">{t('Marca todos los que correspondan.')}</p>
            {catalogo.isPending && <p role="status" className="text-sm text-muted-foreground">{t('Cargando el catálogo de antecedentes…')}</p>}
            {catalogo.isError && (
              <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">
                <p>{mensajeErrorRiesgo(catalogo.error, t)}<CodigoSoporte error={catalogo.error} /></p>
                <Button type="button" variant="outline" onClick={() => void catalogo.refetch()}>{t('Reintentar catálogo')}</Button>
              </div>
            )}
            {catalogo.isSuccess && (
              <ul className="grid gap-2 sm:grid-cols-2">
                <li className="flex items-start gap-3 rounded-xl border border-border bg-field px-3 py-2.5 sm:col-span-2">
                  <Checkbox id="riesgo-antecedente-ninguno" className="mt-0.5" checked={ninguno}
                    onCheckedChange={(valor) => {
                      setNinguno(valor === true)
                      if (valor === true) setMarcados([])
                      setErrores((actual) => ({ ...actual, antecedentes: '' }))
                    }} />
                  <Label htmlFor="riesgo-antecedente-ninguno" className="text-sm font-normal leading-snug">{t('Ninguno: el cliente no registra antecedentes')}</Label>
                </li>
                {/* Por grupo de delitos del COIP; la categoría no se muestra para no anticipar el resultado */}
                {gruposAntecedentes(tipos).map(([grupo, delGrupo]) => [
                  <li key={grupo === null ? 'grupo-sin-clasificar' : `grupo-coip-${grupo}`} className="pt-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase sm:col-span-2">{grupo ?? t('Otros antecedentes')}</li>,
                  ...delGrupo.map((tipo) => {
                    const idCampo = `riesgo-antecedente-${tipo.idTipoAntecedente}`
                    return (
                      <li key={tipo.idTipoAntecedente} className="flex items-start gap-3 rounded-xl border border-border bg-field px-3 py-2.5">
                        <Checkbox id={idCampo} className="mt-0.5" checked={marcados.includes(tipo.idTipoAntecedente)}
                          onCheckedChange={(valor) => alternar(tipo.idTipoAntecedente, valor === true)} />
                        <Label htmlFor={idCampo} className="text-sm font-normal leading-snug">{tipo.nombre}</Label>
                      </li>
                    )
                  }),
                ])}
              </ul>
            )}
            {errores.antecedentes && <p id="riesgo-antecedentes-error" role="alert" className="text-sm text-destructive">{t(errores.antecedentes, { cantidad: MAX_ANTECEDENTES })}</p>}
          </fieldset>

          <Field id="riesgo-observaciones" label={t('Observaciones')} optional error={errores.observaciones ? t(errores.observaciones) : undefined}>
            <textarea id="riesgo-observaciones" value={observaciones} onChange={(e) => setObservaciones(e.target.value)} maxLength={250} rows={3}
              className="w-full rounded-xl border border-border bg-field p-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-invalid={!!errores.observaciones} aria-describedby="riesgo-observaciones-ayuda" />
            <p id="riesgo-observaciones-ayuda" className="text-sm text-muted-foreground">
              {t('{cantidad}/250 caracteres. Incluye la fuente de la verificación.', { cantidad: observaciones.length })}
            </p>
          </Field>
        </fieldset>
        {error && <div role="alert" className="rounded-xl border border-destructive/40 p-4 text-sm text-destructive"><p>{mensajeErrorRiesgo(error, t, true)}<CodigoSoporte error={error} /></p></div>}
        <div className="flex flex-wrap justify-end gap-3">
          <Button type="button" variant="outline" size="form" disabled={ocupado} onClick={cancelar}>{t(alta ? 'Anterior' : 'Cancelar')}</Button>
          <Button type="submit" size="form" disabled={bloqueado}>{ocupado ? t('Enviando…') : t('Revisar y enviar')}</Button>
        </div>
      </form>
      <Dialog open={confirmacion !== null} onOpenChange={(abierto) => { if (!abierto && !ocupado) setConfirmacion(null) }}>
        <DialogContent showCloseButton={!ocupado}>
          <DialogHeader>
            <DialogTitle>{t('Confirmar la evaluación')}</DialogTitle>
            <DialogDescription>
              {reincorporacion
                ? t('La reincorporación y esta verificación se aprueban en una sola solicitud.')
                : alta ? t('Se registrará al cliente con esta verificación; el resultado decide si queda activo.') : t('Para {nombre}.', { nombre })}
              {' '}
              {t('Una vez enviada no se puede modificar.')}
            </DialogDescription>
          </DialogHeader>
          {confirmacion && (
            <dl className="grid gap-2 text-sm">
              <dt className="font-semibold">PEP</dt><dd>{confirmacion.esPEP ? t('Sí') : t('No')}</dd>
              <dt className="font-semibold">{t('Antecedentes')}</dt>
              <dd>{confirmacion.antecedentes.length ? <ul className="list-disc pl-5">{confirmacion.antecedentes.map((id) => <li key={id}>{nombreDe(id)}</li>)}</ul> : t('Ninguno')}</dd>
            </dl>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <Button type="button" variant="outline" size="form" disabled={ocupado} onClick={() => setConfirmacion(null)}>{t('Volver al formulario')}</Button>
            <Button type="button" size="form" disabled={ocupado} onClick={() => void confirmar()}>{t(ocupado ? 'Enviando…' : textoEnviar)}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
