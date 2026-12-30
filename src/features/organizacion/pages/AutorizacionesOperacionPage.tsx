import { toApiError } from '@/shared/api'
import { detalleCampos } from '@/features/organizacion/lib/errores-campo'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router'
import { ArrowLeft, LoaderCircle, Send } from 'lucide-react'

import { hasAnyRole, useAuthStore, usePuedeFuncion } from '@/features/auth'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { LOCALES } from '@/shared/i18n/language-store'
import { fechaEcuador } from '@/shared/lib/fecha-partes'
import { etiquetaTipo } from '@/shared/lib/tipos-transaccion'
import { Aviso, AvisoRequiereAprobacion, Button, Cargando, ErrorApi, Input, Label } from '@/shared/ui'
import { useAutorizacionesOperacion, useRegistrarAutorizacion, useTransaccionesInterbancarias } from '@/features/organizacion/hooks/useAgenciasAdmin'
import { TRANSACCIONES_MATRIZ } from '@/features/organizacion/lib/actividades'
import { autorizacionSchema, mensajeAutorizacion, type AutorizacionForm } from '@/features/organizacion/lib/autorizaciones'

const selectClass = 'block h-9 w-full rounded-md border border-input bg-field px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring'
const SEGMENTOS = [1, 2, 3, 4, 5]

/** PAR-I01 · Operaciones que el organismo de control autorizó o suspendió a cada segmento. Rigen cuando las aprueba otra persona */
export function AutorizacionesOperacionPage() {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const idioma = useLanguage()
  const roles = useAuthStore((s) => s.user?.roles) ?? []
  const puedeEditar = usePuedeFuncion('agencias.editar', hasAnyRole(roles, ['ADMIN']))
  const autorizaciones = useAutorizacionesOperacion()
  const fecha = (valor: string) => new Date(`${valor}T12:00:00Z`).toLocaleDateString(LOCALES[idioma], { timeZone: 'UTC' })

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <Button asChild variant="ghost" className="-ml-2.5 w-fit text-muted-foreground">
        <Link to="/organizacion/agencias"><ArrowLeft aria-hidden /> {t('Volver a agencias')}</Link>
      </Button>
      <header>
        <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">{t('Autorizaciones por segmento')}</h1>
        <p className="mt-2 text-base text-muted-foreground">{t('Operaciones autorizadas o suspendidas a la cooperativa según su segmento. Sin registros no hay restricción.')}</p>
      </header>
      {puedeEditar && <Formulario />}
      <section aria-label={t('Autorizaciones registradas')} className="rounded-3xl border border-border bg-card p-6">
        <h2 className="mb-3 text-lg font-semibold text-heading">{t('Autorizaciones registradas')}</h2>
        {autorizaciones.isError ? <ErrorApi error={autorizaciones.error} reintentar={() => void autorizaciones.refetch()} />
          : autorizaciones.isPending ? <Cargando texto={t('Cargando autorizaciones…')} />
            : autorizaciones.data.length === 0 ? <p className="text-sm text-muted-foreground">{t('No hay autorizaciones registradas.')}</p>
              : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <caption className="sr-only">{t('Autorizaciones registradas')}</caption>
                    <thead className="bg-muted/50"><tr>{[t('Segmento'), t('Transacción'), t('Estado'), t('Rige desde'), t('Motivo')].map((c) => <th key={c} scope="col" className="p-3">{c}</th>)}</tr></thead>
                    <tbody>
                      {/* El contrato no trae identificador y una operación puede repetirse el mismo día */}
                      {autorizaciones.data.map((a, i) => (
                        <tr key={i} className="border-t border-border">
                          <td className="p-3">{a.segmento}</td>
                          <th scope="row" className="p-3 font-medium">{tKnown(etiquetaTipo(a.codigoTransaccion))}</th>
                          <td className="p-3">{a.permitida ? t('Autorizada') : t('Suspendida')}</td>
                          <td className="p-3">{fecha(a.vigenteDesde)}</td>
                          <td className="max-w-xs break-words p-3">{a.motivo}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
      </section>
    </div>
  )
}

function Formulario() {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const interbancarias = useTransaccionesInterbancarias()
  const registrar = useRegistrarAutorizacion()
  const [hoy] = useState(() => fechaEcuador())
  const { register, handleSubmit, formState: { errors } } = useForm<AutorizacionForm>({
    resolver: zodResolver(autorizacionSchema(hoy)),
    defaultValues: { segmento: '', codigoTransaccion: '', vigenteDesde: hoy, motivo: '' },
  })
  // Solo las que el backend contrasta antes de operar: suspender otra no detendría nada
  const codigos = [...new Set<string>([...TRANSACCIONES_MATRIZ, ...(interbancarias.data ?? [])])]
  const enviar = handleSubmit((v) => registrar.mutate({ ...v, segmento: Number(v.segmento), permitida: v.permitida === 'si' }))
  const a11y = (campo: keyof AutorizacionForm) => ({ 'aria-invalid': Boolean(errors[campo]), 'aria-describedby': errors[campo] ? `autorizacion-${campo}-error` : undefined })
  const error = (campo: keyof AutorizacionForm) => errors[campo]?.message && <p id={`autorizacion-${campo}-error`} role="alert" className="text-sm text-destructive">{tKnown(errors[campo].message)}</p>

  return (
    <form noValidate onSubmit={enviar} aria-label={t('Nueva autorización')} className="grid gap-4 rounded-3xl border border-border bg-card p-6 sm:grid-cols-2">
      <h2 className="text-lg font-semibold text-heading sm:col-span-2">{t('Nueva autorización')}</h2>
      <div className="space-y-2">
        <Label htmlFor="autorizacion-segmento">{t('Segmento')}</Label>
        <select id="autorizacion-segmento" className={selectClass} {...a11y('segmento')} {...register('segmento')}>
          <option value="">{t('Elige el segmento.')}</option>
          {SEGMENTOS.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        {error('segmento')}
      </div>
      <div className="space-y-2">
        <Label htmlFor="autorizacion-transaccion">{t('Transacción')}</Label>
        <select id="autorizacion-transaccion" className={selectClass} {...a11y('codigoTransaccion')} {...register('codigoTransaccion')}>
          <option value="">{t('Elige la transacción')}</option>
          {codigos.map((codigo) => <option key={codigo} value={codigo}>{tKnown(etiquetaTipo(codigo))}</option>)}
        </select>
        {error('codigoTransaccion')}
        {interbancarias.isError && <ErrorApi error={interbancarias.error} mensaje={t('No pudimos cargar las transferencias interbancarias.')} reintentar={() => void interbancarias.refetch()} />}
      </div>
      <fieldset className="space-y-2" {...a11y('permitida')}>
        <legend className="text-sm font-medium">{t('Decisión del organismo de control')}</legend>
        <label className="flex items-center gap-2 text-sm"><input type="radio" value="si" className="size-4" {...register('permitida')} />{t('Autorizar')}</label>
        <label className="flex items-center gap-2 text-sm"><input type="radio" value="no" className="size-4" {...register('permitida')} />{t('Suspender')}</label>
        {error('permitida')}
      </fieldset>
      <div className="space-y-2">
        <Label htmlFor="autorizacion-desde">{t('Rige desde')}</Label>
        <Input id="autorizacion-desde" type="date" min={hoy} {...a11y('vigenteDesde')} {...register('vigenteDesde')} />
        {error('vigenteDesde')}
      </div>
      <div className="space-y-2 sm:col-span-2">
        <Label htmlFor="autorizacion-motivo">{t('Motivo')}</Label>
        <Input id="autorizacion-motivo" maxLength={300} autoComplete="off" {...a11y('motivo')} {...register('motivo')} />
        {error('motivo')}
      </div>
      {registrar.isError && <div className="sm:col-span-2"><Aviso tono="error" error={registrar.error}>{detalleCampos(toApiError(registrar.error), tKnown) ?? tKnown(mensajeAutorizacion(registrar.error))}</Aviso></div>}
      {registrar.isSuccess && <div className="sm:col-span-2"><AvisoRequiereAprobacion idSolicitud={registrar.data.idSolicitud} /></div>}
      <Button type="submit" className="w-fit justify-self-end sm:col-span-2" disabled={registrar.isPending}>
        {registrar.isPending ? <LoaderCircle className="animate-spin" /> : <Send />}
        {t('Solicitar aprobación de la autorización')}
      </Button>
    </form>
  )
}
