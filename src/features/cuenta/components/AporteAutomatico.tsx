import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import {
  aportesAutomaticosKey, consultarAportesAutomaticos, solicitarReversoAporte, suspenderAporteAutomatico,
  verificarAporteAutomatico, type AutorizacionAporte, type CobroAporte,
} from '@/features/cuenta/api/aportes-automaticos.api'
import { NuevoAporteAutomatico } from '@/features/cuenta/components/NuevoAporteAutomatico'
import { periodoLegible } from '@/features/cuenta/lib/aporte-automatico'
import { formatCurrency, formatDate } from '@/shared/i18n/formats'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { AvisoRequiereAprobacion, Button, Cargando, ErrorApi, Input, InsigniaEstado, Label, type TonoInsignia } from '@/shared/ui'

const ESTADOS = {
  PENDIENTE: ['Pendiente de verificación', 'advertencia'], ACTIVA: ['Activa', 'exito'], RECHAZADA: ['Rechazada', 'peligro'],
  SUSPENDIDA: ['Suspendida', 'neutro'], VENCIDA: ['Vencida', 'neutro'],
} as const satisfies Record<AutorizacionAporte['estado'], readonly [string, TonoInsignia]>
const COBROS = {
  PENDIENTE: ['Se reintentará', 'advertencia'], COBRADO: ['Cobrado', 'exito'], OMITIDO: ['No cobrado', 'peligro'],
  REVERSADO: ['Reversado', 'neutro'],
} as const satisfies Record<CobroAporte['estado'], readonly [string, TonoInsignia]>
const MOTIVOS = {
  SIN_FONDOS: 'La cuenta de ahorros no tiene fondos suficientes.',
  CUOTA_PENDIENTE: 'La cuota del crédito aún no está pagada.',
  AHORRO_SIN_DEBITOS: 'La cuenta de ahorros no admite débitos.',
  CUENTA_AHORRO_INVALIDA: 'La cuenta de ahorros ya no está disponible.',
  CUENTA_SIN_APORTES: 'La cuenta de certificados no admite aportes.',
  TOPE_APORTES_EXCEDIDO: 'El aporte supera el tope permitido para el cliente.',
} as const

/** GOB-I03 · Aporte periódico desde ahorros: autorización, doble control, suspensión y cobros */
export function AporteAutomatico({ idCuenta, idCliente }: { idCuenta: number; idCliente: number }) {
  const t = useTranslate()
  const language = useLanguage()
  const cache = useQueryClient()
  const roles = useAuthStore((s) => s.user?.roles)
  const tiene = (...permitidos: string[]) => roles?.some((rol) => permitidos.includes(rol)) ?? false
  const puedeRegistrar = usePuedeFuncion('cuentas.aporteAutomatico.registrar', tiene('ASESOR', 'ADMIN'))
  const puedeVerificar = usePuedeFuncion('cuentas.aporteAutomatico.verificar', tiene('SUPERVISOR', 'ADMIN'))
  const puedeSuspender = usePuedeFuncion('cuentas.aporteAutomatico.suspender', tiene('ASESOR', 'SUPERVISOR', 'ADMIN'))
  const puedeReversar = tiene('ASESOR', 'ADMIN')
  const [creando, setCreando] = useState(false)
  const [accion, setAccion] = useState<{ tipo: 'suspender' | 'reversar'; id: number } | null>(null)
  const aportes = useQuery({ queryKey: aportesAutomaticosKey(idCuenta), queryFn: () => consultarAportesAutomaticos(idCuenta) })
  const refrescar = () => cache.invalidateQueries({ queryKey: aportesAutomaticosKey(idCuenta) })
  const verificar = useMutation({
    mutationFn: ({ id, aprobada }: { id: number; aprobada: boolean }) => verificarAporteAutomatico(idCuenta, id, aprobada),
    onSettled: refrescar,
  })
  const enviar = useMutation({
    mutationFn: async ({ tipo, id, motivo }: { tipo: 'suspender' | 'reversar'; id: number; motivo: string }) => {
      if (tipo === 'reversar') return (await solicitarReversoAporte(idCuenta, id, motivo)).idSolicitud
      await suspenderAporteAutomatico(idCuenta, id, motivo)
      return null
    },
    onSuccess: () => setAccion(null),
    onSettled: refrescar,
  })

  if (aportes.isPending) return <Cargando texto={t('Consultando el aporte automático…')} />
  if (aportes.isError) return <ErrorApi error={aportes.error} reintentar={() => void aportes.refetch()} />

  const { autorizaciones, cobros } = aportes.data
  const enCurso = autorizaciones.some(({ estado }) => estado === 'PENDIENTE' || estado === 'ACTIVA')
  const usd = (monto: string) => formatCurrency(language, Number(monto), 'USD')
  const motivoCobro = (codigo: string) => codigo in MOTIVOS
    ? t(MOTIVOS[codigo as keyof typeof MOTIVOS]) : t('Hay un requisito pendiente; revísalo con un supervisor.')
  const abrir = (tipo: 'suspender' | 'reversar', id: number) => { enviar.reset(); setAccion({ tipo, id }) }
  const formulario = (tipo: 'suspender' | 'reversar', id: number) => accion?.tipo === tipo && accion.id === id && (
    <form className="grid w-full gap-2" onSubmit={(evento) => {
      evento.preventDefault()
      const motivo = String(new FormData(evento.currentTarget).get('motivo') ?? '').trim()
      if (motivo) enviar.mutate({ tipo, id, motivo })
    }}>
      <Label htmlFor={`motivo-${tipo}-${id}`}>{t('Motivo')}</Label>
      <Input id={`motivo-${tipo}-${id}`} name="motivo" required maxLength={300} />
      {enviar.isError && <ErrorApi error={enviar.error} />}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={enviar.isPending}>
          {tipo === 'suspender' ? t('Suspender ahora') : t('Enviar a aprobación')}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={enviar.isPending} onClick={() => setAccion(null)}>{t('Cancelar')}</Button>
      </div>
    </form>
  )

  return (
    <section className="space-y-4 border-t border-border pt-5" aria-labelledby="aporte-automatico">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="aporte-automatico" className="font-semibold text-heading">{t('Aporte automático')}</h2>
        {puedeRegistrar && !enCurso && !creando && (
          <Button type="button" variant="outline" onClick={() => setCreando(true)}>{t('Crear aporte automático')}</Button>
        )}
      </div>
      {typeof enviar.data === 'number' && <AvisoRequiereAprobacion idSolicitud={enviar.data} />}
      {verificar.isError && <ErrorApi error={verificar.error} />}
      {creando && !enCurso && (
        <NuevoAporteAutomatico idCuenta={idCuenta} idCliente={idCliente} onCerrar={() => setCreando(false)} />
      )}
      {autorizaciones.length === 0 && !creando && (
        <p className="text-sm text-muted-foreground">{t('Esta cuenta no tiene un aporte automático.')}</p>
      )}
      {autorizaciones.length > 0 && (
        <ul className="divide-y divide-border">
          {autorizaciones.map((a) => {
            const [estado, tono] = ESTADOS[a.estado]
            return (
              <li key={a.idAporteAutomatico} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="grid gap-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-heading">
                    <span className="tabular-nums">{usd(a.monto)}</span> <InsigniaEstado tono={tono}>{t(estado)}</InsigniaEstado>
                  </p>
                  <p>{a.modalidad === 'DIA_FIJO'
                    ? t('El día {dia} de cada mes', { dia: a.dia ?? '' })
                    : t('Junto con la cuota del crédito {credito}', { credito: a.idCredito ?? '' })}</p>
                  <p className="text-sm text-muted-foreground">
                    {t('Vigente del {desde} al {hasta}', { desde: formatDate(language, a.vigenciaDesde), hasta: formatDate(language, a.vigenciaHasta) })}
                    {' · '}{t('Documento {id}', { id: a.idArchivo })}
                  </p>
                  {a.motivoSuspension && <p className="text-sm text-muted-foreground">{t('Motivo')}: {a.motivoSuspension}</p>}
                  {a.estado === 'PENDIENTE' && a.registradaPorMi && puedeVerificar && (
                    <p className="text-sm text-muted-foreground">{t('Otra persona debe verificar la autorización firmada.')}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {a.estado === 'PENDIENTE' && puedeVerificar && !a.registradaPorMi && <>
                    <Button type="button" size="sm" disabled={verificar.isPending}
                      onClick={() => verificar.mutate({ id: a.idAporteAutomatico, aprobada: true })}>{t('Verificar')}</Button>
                    <Button type="button" size="sm" variant="outline" disabled={verificar.isPending}
                      onClick={() => verificar.mutate({ id: a.idAporteAutomatico, aprobada: false })}>{t('Rechazar')}</Button>
                  </>}
                  {(a.estado === 'PENDIENTE' || a.estado === 'ACTIVA') && puedeSuspender && (
                    <Button type="button" size="sm" variant="outline" onClick={() => abrir('suspender', a.idAporteAutomatico)}>{t('Suspender')}</Button>
                  )}
                </div>
                {formulario('suspender', a.idAporteAutomatico)}
              </li>
            )
          })}
        </ul>
      )}
      {cobros.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold text-heading">{t('Historial de cobros')}</h3>
          <ul className="divide-y divide-border">
            {cobros.map((c) => {
              const [estado, tono] = COBROS[c.estado]
              return (
                <li key={c.idCobro} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="grid gap-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold tabular-nums">{periodoLegible(c.periodo)}</span>
                      <span className="tabular-nums">{usd(c.monto)}</span>
                      <InsigniaEstado tono={tono}>{t(estado)}</InsigniaEstado>
                    </p>
                    {c.codigoMotivo && <p className="text-sm">{motivoCobro(c.codigoMotivo)}</p>}
                    <p className="text-sm text-muted-foreground">
                      {t('Último intento: {fecha} · Intentos: {intentos}', { fecha: formatDate(language, c.ultimoIntento), intentos: c.intentos })}
                    </p>
                  </div>
                  {c.estado === 'COBRADO' && puedeReversar && (
                    <Button type="button" size="sm" variant="outline" aria-label={t('Reversar el cobro de {periodo}', { periodo: periodoLegible(c.periodo) })}
                      onClick={() => abrir('reversar', c.idCobro)}>{t('Reversar')}</Button>
                  )}
                  {formulario('reversar', c.idCobro)}
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}
