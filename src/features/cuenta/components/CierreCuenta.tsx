import { useTranslate } from '@/shared/i18n/use-translate'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'

import { useAuthStore } from '@/features/auth'
import { consultarListaCierre, descargarCertificadoCierre, solicitarCierre, solicitarLiquidacionIntereses } from '@/features/cuenta/api/cierre.api'
import { claveIntereses } from '@/features/cuenta/api/intereses.api'
import { Badge, Button, Cargando, ErrorApi } from '@/shared/ui'

const estados = { Cumple: 'Cumple', Impide: 'Pendiente', NoVerificable: 'Por verificar' } as const

interface DatosCierre {
  idCuenta: number
  agencia: string
  cerrada: boolean
  puedeSolicitar: boolean
  puedeConsultarTarjetas: boolean
  puedeRetirar: boolean
  verRetenciones?: () => void
  verIntereses?: () => void
}

export function CierreCuenta({
  idCuenta, agencia, cerrada, puedeSolicitar, puedeConsultarTarjetas, puedeRetirar, verRetenciones, verIntereses,
}: DatosCierre) {
  const t = useTranslate()
  const cache = useQueryClient()
  const [motivo, setMotivo] = useState('')
  const [codigoMotivo, setCodigoMotivo] = useState('')
  const organizacion = useAuthStore(s => s.user?.idOrganizacion)
  const usuario = useAuthStore(s => s.user?.idUsuario)
  const clave = ['cuentas', 'cierre', idCuenta, agencia, organizacion, usuario]
  const lista = useQuery({ queryKey: clave, queryFn: () => consultarListaCierre(idCuenta), enabled: !cerrada, gcTime: 0 })
  const motivos = lista.data?.motivos ?? []
  const elegido = motivos.find(opcion => opcion.codigo === codigoMotivo)
  const solicitud = useMutation({
    mutationFn: (liquidar: boolean) => liquidar
      ? solicitarLiquidacionIntereses(idCuenta, motivo.trim())
      : solicitarCierre(idCuenta, elegido?.nombre ?? motivo.trim(), elegido?.codigo),
    onSuccess: async (respuesta, liquidar) => {
      setUltimaSolicitud({ id: respuesta.idSolicitud, liquidar })
      setMotivo('')
      setCodigoMotivo('')
      await cache.invalidateQueries({ queryKey: clave })
    },
    onError: () => void cache.invalidateQueries({ queryKey: clave }),
  })
  const [ultimaSolicitud, setUltimaSolicitud] = useState<{ id: number; liquidar: boolean }>()
  const certificado = useMutation({ mutationFn: () => descargarCertificadoCierre(idCuenta) })
  const liquidar = lista.data?.puedeLiquidarIntereses === true && !lista.data.puedeCerrar
  const motivoCompleto = (liquidar ? motivo.trim() : elegido?.nombre ?? motivo.trim()).length > 0
  const habilitado = puedeSolicitar && (lista.data?.puedeCerrar || liquidar) && !lista.isFetching
  const actualizar = () => {
    void cache.invalidateQueries({ queryKey: ['cuentas', 'detalle', idCuenta] })
    void cache.invalidateQueries({ queryKey: ['cuentas', 'saldo', idCuenta] })
    void cache.invalidateQueries({ queryKey: claveIntereses(idCuenta, agencia) })
    void lista.refetch()
  }

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-5" aria-label={t("Cierre de cuenta")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-heading">{t("Cierre de cuenta")}</h2>
        {!cerrada && <Button variant="outline" disabled={lista.isFetching} onClick={actualizar}>{t("Actualizar requisitos")}</Button>}
      </div>
      {cerrada ? (
        <>
          <Button onClick={() => certificado.mutate()} disabled={certificado.isPending}>{t("Descargar certificado de cierre")}</Button>
          {certificado.isError && <ErrorApi error={certificado.error} />}
        </>
      ) : (
        <>
          {lista.isPending && <Cargando texto={t("Consultando requisitos de cierre…")} />}
          {lista.isError && <ErrorApi error={lista.error} />}
          {lista.isSuccess && (
            <ul className="divide-y divide-border">
              {lista.data.verificaciones.map(({ codigo, resultado, detalle }) => (
                <li key={codigo} className="flex flex-wrap items-center gap-3 py-3">
                  <Badge variant={resultado === 'Cumple' ? 'secondary' : 'outline'}>{t(estados[resultado])}</Badge>
                  <span>{detalle}</span>
                  {resultado === 'Impide' && codigo === 'saldoCero' && puedeRetirar && <Link className="text-link underline" to="/caja/retiros">{t("Ir a retiros")}</Link>}
                  {resultado === 'Impide' && codigo === 'sinTarjetasVivas' && puedeConsultarTarjetas && <Link className="text-link underline" to="/tarjetas">{t("Consultar tarjetas")}</Link>}
                  {resultado === 'Impide' && codigo === 'sinRetencionesActivas' && verRetenciones && <Button size="sm" variant="link" onClick={verRetenciones}>{t("Ver retenciones")}</Button>}
                  {resultado !== 'Cumple' && codigo === 'sinInteresDevengadoImpago' && verIntereses && <Button size="sm" variant="link" onClick={verIntereses}>{t("Ver intereses")}</Button>}
                </li>
              ))}
            </ul>
          )}
          {solicitud.isError && <ErrorApi error={solicitud.error} />}
          {ultimaSolicitud && (
            <p role="status">
              {t("Solicitud")} <Link className="text-link underline" to={`/aprobaciones/${ultimaSolicitud.id}`}>#{ultimaSolicitud.id}</Link> {t("enviada a aprobación.")}
              {ultimaSolicitud.liquidar && " " + t("Cuando se acredite el interés, retire o transfiera el saldo antes de solicitar el cierre.")}
            </p>
          )}
          {habilitado && (
            <form className="space-y-3" onSubmit={evento => {
              evento.preventDefault()
              if (motivoCompleto && !solicitud.isPending) solicitud.mutate(liquidar)
            }}>
              {!liquidar && motivos.length > 0 && <label className="grid gap-2 font-medium">
                {t('Motivo de cierre del catálogo')}
                <select className="rounded-lg border border-border bg-field p-3" value={elegido?.codigo ?? ''}
                  disabled={solicitud.isPending} onChange={evento => setCodigoMotivo(evento.target.value)}>
                  <option value="">{t('Escribir otro motivo')}</option>
                  {motivos.map(opcion => <option key={opcion.codigo} value={opcion.codigo}>{opcion.nombre}</option>)}
                </select>
              </label>}
              {(liquidar || !elegido) && <label className="grid gap-2 font-medium">
                {liquidar ? t("Motivo de liquidación") : t("Motivo de cierre")}
                <textarea className="rounded-lg border border-border bg-field p-3" rows={2} maxLength={300} required value={motivo} onChange={evento => setMotivo(evento.target.value)} />
              </label>}
              <Button type="submit" disabled={!motivoCompleto || solicitud.isPending}>
                {liquidar ? t("Solicitar liquidación de intereses") : t("Solicitar cierre")}
              </Button>
            </form>
          )}
        </>
      )}
    </section>
  )
}
