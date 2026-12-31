import { formatCurrency } from '@/shared/i18n/formats'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'

import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import { formatearFechaLarga } from '@/features/contabilidad/lib/fecha-contable'
import { apiClient, toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, ErrorApi, Input, Label } from '@/shared/ui'

const rutaControl = '/api/v1/contabilidad/redenciones-aportes/control-anual'
const claveControl = ['contabilidad', 'redenciones', 'control-anual']
const decimal = z.string().regex(/^-?\d+(?:\.\d+)?$/)
const controlAnual = z.object({
  anio: z.number().int(), fechaContable: z.iso.date(), cierreEjercicioAnterior: z.iso.date().nullable(),
  fechaAprobacionEstados: z.iso.date().nullable(), estadosAprobados: z.boolean(), aplicaTope: z.boolean().nullable(),
  capitalReferencia: decimal.nullable(), porcentaje: decimal.nullable(), topeAnual: decimal.nullable(),
  montoAsignado: decimal, montoUtilizado: decimal, saldoRestante: decimal.nullable(), saldoPorAsignar: decimal.nullable(),
  distribucionPorAgencia: z.array(z.object({ idAgencia: z.string(), solicitudes: z.number().int(), asignado: decimal, pagado: decimal })),
  bloqueos: z.array(z.object({ codigo: z.string(), detalle: z.string() })),
  /** GOB-I02 · Capital a la fecha contable frente al mínimo; ausente si el mínimo no está configurado */
  capitalSocial: z.object({
    capital: decimal.nullable(), minimo: decimal, estado: z.enum(['SUFICIENTE', 'BAJO_MINIMO', 'EXENTO', 'SIN_DATOS']),
  }).nullish(),
})
function useUsd() {
  const language = useLanguage()
  const t = useTranslate()
  return (valor: string | null) => valor === null ? t('No disponible') : formatCurrency(language, Number(valor), 'USD')
}

const asignacion = z.object({ anio: z.number().int(), solicitudes: z.number().int(), asignado: z.string() })

export function AprobacionEstados({ fechaContable }: { fechaContable: string }) {
  const t = useTranslate()
  const usuario = useAuthStore(state => state.user)
  const contador = usuario?.roles.includes('CONTADOR') ?? false
  const puedeRegistrar = usePuedeFuncion('contabilidad.cierreMensual.solicitar', contador)
  if (!usuario || (!contador && !usuario.roles.includes('ADMIN'))) return <Aviso>{t("La consulta de redenciones está disponible para Contabilidad.")}</Aviso>
  const alcance = [usuario.idUsuario, usuario.idOrganizacion, usuario.idAgencia]
  return <>
    <ResumenAnual alcance={alcance} fechaContable={fechaContable} />
    {contador && puedeRegistrar && <FormularioAprobacionEstados key={JSON.stringify(alcance)} fechaContable={fechaContable} />}
  </>
}

function ResumenAnual({ alcance, fechaContable }: { alcance: readonly (string | null)[]; fechaContable: string }) {
  const t = useTranslate()
  const language = useLanguage()
  const usd = useUsd()
  const control = useQuery({
    queryKey: [...claveControl, alcance, fechaContable],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<unknown>(rutaControl, { signal })
      return controlAnual.parse(data)
    },
    retry: false,
  })
  if (control.isPending) return <Cargando texto={t("Consultando el control anual…")} />
  if (control.isError) return <ErrorApi error={control.error}
    mensaje={toApiError(control.error).code === 'ACCESO_EXCLUSIVO_MATRIZ'
      ? t('Selecciona la agencia matriz para acceder a esta sección.') : undefined}
    reintentar={() => void control.refetch()} />
  const resumen = control.data
  const social = resumen.capitalSocial
  const datos = [
    [t('Año de redención'), resumen.anio], [t('Ejercicio contable requerido'), resumen.anio - 1],
    [t('Cierre del ejercicio'), resumen.cierreEjercicioAnterior ? formatearFechaLarga(resumen.cierreEjercicioAnterior, language) : t('Pendiente')],
    [t('Estados financieros'), resumen.estadosAprobados
      ? (resumen.fechaAprobacionEstados ? formatearFechaLarga(resumen.fechaAprobacionEstados, language) : t('Aprobados')) : t('Pendientes de aprobación')],
    [t('Capital de referencia'), usd(resumen.capitalReferencia)],
    [t('Porcentaje anual'), resumen.porcentaje === null ? t('No disponible') : resumen.porcentaje.replace('.', language === 'en' ? '.' : ',') + '%'],
    [t('Tope anual'), resumen.aplicaTope === false ? t('No aplica') : usd(resumen.topeAnual)],
    [t('Monto asignado'), usd(resumen.montoAsignado)], [t('Monto utilizado'), usd(resumen.montoUtilizado)],
    [t('Saldo restante'), usd(resumen.saldoRestante)], [t('Saldo por asignar'), usd(resumen.saldoPorAsignar)],
    ...(social ? [[t('Capital social a la fecha'), usd(social.capital)], [t('Capital social mínimo'), usd(social.minimo)]] : []),
  ]
  return <section className="mb-4 space-y-4 rounded-xl border border-border bg-card p-5">
    <h2 className="font-semibold text-heading">{t("Control anual de redenciones")}</h2>
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {datos.map(([etiqueta, valor]) => <div key={etiqueta}><dt className="text-sm text-muted-foreground">{etiqueta}</dt><dd>{valor}</dd></div>)}
    </dl>
    {social?.estado === 'BAJO_MINIMO' && <Aviso tono="error">{t('El capital social está por debajo del mínimo requerido.')}</Aviso>}
    {resumen.bloqueos.length > 0 && <Aviso tono="error"><ul className="list-disc pl-5">
      {resumen.bloqueos.map(b => <li key={b.codigo}>{b.detalle}</li>)}
    </ul></Aviso>}
    <h3 className="font-semibold">{t("Distribución por agencia")}</h3>
    {resumen.distribucionPorAgencia.length === 0 ? <p className="text-sm text-muted-foreground">{t("Aún no hay asignaciones por agencia.")}</p>
      : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead><tr>{(['Agencia', 'Solicitudes', 'Asignado', 'Pagado'] as const).map(columna => <th scope="col" className="p-2" key={columna}>{t(columna)}</th>)}</tr></thead>
        <tbody>{resumen.distribucionPorAgencia.map(f => <tr key={f.idAgencia} className="border-t border-border">
          <th scope="row" className="p-2">{f.idAgencia}</th><td className="p-2">{f.solicitudes}</td>
          <td className="p-2">{usd(f.asignado)}</td><td className="p-2">{usd(f.pagado)}</td>
        </tr>)}</tbody>
      </table></div>}
  </section>
}

function FormularioAprobacionEstados({ fechaContable }: { fechaContable: string }) {
  const t = useTranslate()
  const consulta = useQueryClient()
  const registrar = useMutation({
    mutationFn: (datos: { anioEjercicio: number; fechaAprobacion: string }) =>
      apiClient.post('/api/v1/contabilidad/aprobacion-estados', datos),
    onSuccess: () => consulta.invalidateQueries({ queryKey: claveControl }),
  })
  const distribuir = useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post<unknown>('/api/v1/contabilidad/redenciones-aportes/asignacion')
      return asignacion.parse(data)
    },
    onSuccess: () => Promise.all([
      consulta.invalidateQueries({ queryKey: ['cuentas', 'certificados'] }),
      consulta.invalidateQueries({ queryKey: claveControl }),
    ]),
  })

  const usd = useUsd()
  const ejercicioAnterior = Number(fechaContable.slice(0, 4)) - 1
  function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const valores = new FormData(evento.currentTarget)
    registrar.mutate({
      anioEjercicio: Number(valores.get('ejercicio')),
      fechaAprobacion: String(valores.get('fecha')),
    })
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5">
      <h2 className="font-semibold text-heading">{t("Redenciones de certificados de aportación")}</h2>
      <form className="space-y-3" onSubmit={guardar}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="ejercicio-asamblea">{t("Ejercicio aprobado por la asamblea")}</Label>
            <Input id="ejercicio-asamblea" name="ejercicio" type="number" inputMode="numeric" formatoNumerico="entero" min="2000"
              max={ejercicioAnterior} defaultValue={ejercicioAnterior} required />
          </div>
          <div>
            <Label htmlFor="fecha-asamblea">{t("Fecha de aprobación")}</Label>
            <Input id="fecha-asamblea" name="fecha" type="date" max={fechaContable} required />
          </div>
        </div>
        <Button type="submit" disabled={registrar.isPending}>{t("Registrar aprobación de estados")}</Button>
        {registrar.isSuccess && <p role="status">{t("Aprobación de estados registrada.")}</p>}
        {registrar.isError && <ErrorApi error={registrar.error} />}
      </form>
      <Button variant="outline" disabled={distribuir.isPending} onClick={() => distribuir.mutate()}>{t("Distribuir el tope anual")}
      </Button>
      {distribuir.data && <p role="status">{t('{cantidad} redenciones procesadas · {monto} asignados.', { cantidad: distribuir.data.solicitudes, monto: usd(distribuir.data.asignado) })}</p>}
      {distribuir.isError && <ErrorApi error={distribuir.error} />}
    </section>
  )
}
