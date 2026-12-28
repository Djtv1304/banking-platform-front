import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'

import { solicitarCambioLimite, solicitarLimite } from '@/features/parametros/api/limites.api'
import type { Limite, LimiteEntrada, LimiteParche } from '@/features/parametros/api/limites.contract'
import { formularioLimiteSchema, limiteAFormulario, mensajeErrorLimite, yaRige } from '@/features/parametros/lib/limites'
import { Aviso, Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Label, MontoInput } from '@/shared/ui'

export interface Opcion {
  valor: string
  texto: string
}

interface Props {
  abierto: boolean
  onCerrar: () => void
  /** Ausente: alta de un límite nuevo */
  limite?: Limite
  hoy: string
  tipos: readonly Opcion[]
  canales: readonly Opcion[]
  /** No se pudieron consultar los canales: se dice por qué el selector no tiene opciones */
  errorCanales?: string
  agencias: readonly Opcion[]
  /** Grupos que publica el backend; vacío si la institución no tiene ninguno */
  grupos: readonly Opcion[]
  /** No se pudieron consultar los grupos: se puede seguir sin grupo, pero se dice por qué no aparecen */
  errorGrupos?: string
  /** Describe el alcance del límite que se cambia */
  descripcion?: string
  onSolicitado: (idSolicitud: number) => void
}

const SELECT = 'h-10 w-full rounded-lg border border-input bg-field px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring'

function Campo({ id, etiqueta, ayuda, error, children }: { id: string; etiqueta: string; ayuda?: string; error?: string; children: ReactNode }) {
  const known = useTranslateKnown()
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{etiqueta}</Label>
      {children}
      {ayuda && !error && <p id={`${id}-ayuda`} className="text-xs text-muted-foreground">{ayuda}</p>}
      {error && <p id={`${id}-error`} className="text-sm text-destructive">{known(error)}</p>}
    </div>
  )
}

/**
 * E1-11 · Alta o cambio de un límite operativo. No se aplica al enviar: queda como solicitud PAR-EDITAR que otra
 * persona con `parametros:aprobar` aprueba en Aprobaciones.
 */
export function LimiteDialog({ abierto, onCerrar, limite, hoy, tipos, canales, errorCanales, agencias, grupos, errorGrupos, descripcion, onSolicitado }: Props) {
  const t = useTranslate()
  const known = useTranslateKnown()
  const queryClient = useQueryClient()
  const { register, control, handleSubmit, formState: { errors } } = useForm({
    defaultValues: limiteAFormulario(limite, hoy),
    resolver: zodResolver(formularioLimiteSchema(hoy, limite)),
  })
  const compartido = useWatch({ control, name: 'idCanal' }) === 'todos'
  const enviar = useMutation({
    mutationFn: (datos: LimiteEntrada | LimiteParche) =>
      limite ? solicitarCambioLimite(limite.idLimiteOperacion, datos) : solicitarLimite(datos as LimiteEntrada),
    onSuccess: (aceptada) => {
      onSolicitado(aceptada.idSolicitud)
      onCerrar()
    },
    // La solicitud no cambia los límites, pero otra pudo aplicarse mientras tanto
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['parametros', 'limites'] }),
  })
  const alEnviar = handleSubmit((datos) => {
    if (!enviar.isPending) enviar.mutate(datos)
  })
  const describir = (campo: keyof typeof errors, id: string) => (errors[campo] ? `${id}-error` : undefined)
  const sustituye = limite !== undefined && yaRige(limite, hoy)
  const titulo = !limite ? 'Nuevo límite operativo' : sustituye ? 'Programar cambio del límite' : 'Corregir límite programado'

  return (
    <Dialog open={abierto} onOpenChange={(abrir) => !abrir && !enviar.isPending && onCerrar()}>
      <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t(titulo)}</DialogTitle>
          <DialogDescription>
            {descripcion ? `${descripcion}. ` : ''}
            {sustituye ? t("El límite actual rige hasta el día anterior a la nueva vigencia.") + " " : ''}
            {t('El cambio se aplica cuando otra persona lo aprueba.')}
          </DialogDescription>
        </DialogHeader>
        <form noValidate aria-busy={enviar.isPending} onSubmit={alEnviar} className="grid gap-5">
          <fieldset disabled={enviar.isPending} className="grid min-w-0 gap-5">
            {!limite && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo id="limite-tipo" etiqueta={t("Tipo de transacción")} error={errors.codigoTipoTransaccion?.message}>
                  <select id="limite-tipo" className={SELECT} aria-invalid={!!errors.codigoTipoTransaccion} aria-describedby={describir('codigoTipoTransaccion', 'limite-tipo')} {...register('codigoTipoTransaccion')}>
                    <option value="">{t("Selecciona")}</option>
                    {tipos.map((t) => <option key={t.valor} value={t.valor}>{t.texto}</option>)}
                  </select>
                </Campo>
                <Campo id="limite-canal" etiqueta={t("Canal")} error={errors.idCanal?.message ?? errorCanales}>
                  <select id="limite-canal" className={SELECT} aria-invalid={!!errors.idCanal || !!errorCanales} aria-describedby={errors.idCanal || errorCanales ? 'limite-canal-error' : undefined} {...register('idCanal')}>
                    <option value="">{t("Selecciona")}</option>
                    <option value="todos">{t("Todos los canales (retiros)")}</option>
                    {canales.map((c) => <option key={c.valor} value={c.valor}>{c.texto}</option>)}
                  </select>
                </Campo>
                {compartido ? (
                  <Campo id="limite-persona" etiqueta={t('ID del cliente (opcional)')} ayuda={t('Si omites el cliente, el máximo diario aplica por cuenta.')} error={errors.idClienteLimite?.message}>
                    <Input id="limite-persona" inputMode="numeric" aria-invalid={!!errors.idClienteLimite} aria-describedby={errors.idClienteLimite ? 'limite-persona-error' : 'limite-persona-ayuda'} {...register('idClienteLimite')} />
                  </Campo>
                ) : <>
                <Campo id="limite-alcance" etiqueta={t("Alcance")} error={errors.idAgencia?.message}>
                  <select id="limite-alcance" className={SELECT} aria-invalid={!!errors.idAgencia} aria-describedby={describir('idAgencia', 'limite-alcance')} {...register('idAgencia')}>
                    <option value="">{t("Global: todas las agencias")}</option>
                    {agencias.map((a) => <option key={a.valor} value={a.valor}>{a.texto}</option>)}
                  </select>
                </Campo>
                <Campo
                  id="limite-grupo"
                  etiqueta={t("Grupo de usuarios (opcional)")}
                  ayuda={errorGrupos ?? (grupos.length ? t("Solo para los usuarios con los roles del grupo.") : t("La institución no tiene grupos configurados."))}
                  error={errors.grupoId?.message}
                >
                  <select id="limite-grupo" className={SELECT} disabled={grupos.length === 0} aria-invalid={!!errors.grupoId} aria-describedby={errors.grupoId ? 'limite-grupo-error' : 'limite-grupo-ayuda'} {...register('grupoId')}>
                    <option value="">{t("Sin grupo: todos los usuarios")}</option>
                    {grupos.map((g) => <option key={g.valor} value={g.valor}>{g.texto}</option>)}
                  </select>
                </Campo>
                </>}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-3">
              {([
                ['montoRequiereAprobacion', 'Pide aprobación desde', 'Desde este monto otra persona autoriza la operación.'],
                ['montoMaximoOperacion', 'Máximo por operación', 'Por encima se rechaza.'],
                ['montoMaximoDiario', 'Máximo diario', 'Tope del total de operaciones del día.'],
              ] as const).filter(([campo]) => !compartido || campo === 'montoMaximoDiario').map(([campo, etiqueta, ayuda]) => (
                <Controller
                  key={campo}
                  name={campo}
                  control={control}
                  render={({ field }) => (
                    <Campo id={`limite-${campo}`} etiqueta={known(etiqueta)} ayuda={known(ayuda)} error={errors[campo]?.message}>
                      <MontoInput
                        id={`limite-${campo}`}
                        {...field}
                        aria-invalid={!!errors[campo]}
                        aria-describedby={errors[campo] ? `limite-${campo}-error` : `limite-${campo}-ayuda`}
                      />
                    </Campo>
                  )}
                />
              ))}
            </div>
            <p className="text-sm text-muted-foreground">{compartido ? t('El máximo diario suma los retiros de todos los canales.') : t("Deja vacío el límite que no quieras fijar; al menos uno es obligatorio.")}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Campo id="limite-desde" etiqueta={t("Vigente desde")} error={errors.vigenciaDesde?.message}>
                <Input id="limite-desde" type="date" min={hoy} aria-invalid={!!errors.vigenciaDesde} aria-describedby={describir('vigenciaDesde', 'limite-desde')} {...register('vigenciaDesde')} />
              </Campo>
              <Campo id="limite-hasta" etiqueta={t("Vigente hasta (opcional)")} error={errors.vigenciaHasta?.message}>
                <Input id="limite-hasta" type="date" min={hoy} aria-invalid={!!errors.vigenciaHasta} aria-describedby={describir('vigenciaHasta', 'limite-hasta')} {...register('vigenciaHasta')} />
              </Campo>
            </div>
          </fieldset>
          {enviar.isError && <Aviso tono="error">{mensajeErrorLimite(enviar.error, false, known)}</Aviso>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={enviar.isPending} onClick={onCerrar}>{t("Cancelar")}</Button>
            <Button type="submit" disabled={enviar.isPending}>{enviar.isPending ? t("Enviando…") : t("Solicitar aprobación")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
