import { useQuery } from '@tanstack/react-query'

import { listarCertificados, type CertificadoAportacion } from '@/features/cuenta/api/certificados.api'
import { BotonCertificado } from '@/features/cuenta/components/BotonCertificado'
import { formatCurrency, formatDate } from '@/shared/i18n/formats'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { Cargando, ErrorApi, InsigniaEstado, type TonoInsignia } from '@/shared/ui'

const ESTADOS = {
  VIGENTE: ['Vigente', 'exito'], ANULADO: ['Anulado', 'peligro'], REDIMIDO: ['Redimido', 'neutro'],
} as const satisfies Record<CertificadoAportacion['estado'], readonly [string, TonoInsignia]>
const MOVIMIENTOS = { EMISION: 'Emisión', ANULACION: 'Anulación', REDENCION: 'Redención' } as const
/** Tabla 33 de la SEPS, con el vocabulario de la aplicación */
const MOTIVOS = {
  NS: 'Cliente nuevo', CA: 'Aumento de aportes', RV: 'Retiro voluntario', PE: 'Exclusión',
  PF: 'Fallecimiento', PJ: 'Pérdida de personalidad jurídica',
} as const

/** GOB-I02 · Certificados emitidos por cada aporte, con lo que pasó con cada uno */
export function LibroCertificados({ idCuenta }: { idCuenta: number }) {
  const t = useTranslate()
  const language = useLanguage()
  const libro = useQuery({ queryKey: ['cuentas', 'certificados', idCuenta, 'libro'], queryFn: () => listarCertificados(idCuenta) })
  const motivo = (codigo: string) => codigo in MOTIVOS ? t(MOTIVOS[codigo as keyof typeof MOTIVOS]) : codigo

  if (libro.isPending) return <Cargando texto={t('Consultando certificados…')} />
  if (libro.isError) return <ErrorApi error={libro.error} reintentar={() => void libro.refetch()} />
  return (
    <section className="space-y-3 border-t border-border pt-5" aria-labelledby="libro-certificados">
      <h2 id="libro-certificados" className="font-semibold text-heading">{t('Certificados emitidos')}</h2>
      {libro.data.length === 0 ? <p className="text-sm text-muted-foreground">{t('Esta cuenta aún no tiene certificados emitidos.')}</p> : (
        <ul className="divide-y divide-border">
          {libro.data.map((certificado) => {
            const [estado, tono] = ESTADOS[certificado.estado]
            return (
              <li key={certificado.idCertificado} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="grid gap-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-heading">
                    {certificado.numero} <InsigniaEstado tono={tono}>{t(estado)}</InsigniaEstado>
                  </p>
                  <p className="tabular-nums">{formatCurrency(language, Number(certificado.monto), 'USD')} · {formatDate(language, certificado.fechaEmision)}</p>
                  <ol className="text-sm text-muted-foreground" aria-label={t('Historial')}>
                    {certificado.movimientos.map((m) => (
                      <li key={`${m.tipo}-${m.fechaUtc}`}>{t(MOVIMIENTOS[m.tipo])}{m.motivo && ` · ${motivo(m.motivo)}`}</li>
                    ))}
                  </ol>
                </div>
                {certificado.estado === 'VIGENTE' && (
                  <BotonCertificado idCuenta={idCuenta} idCertificado={certificado.idCertificado} numero={certificado.numero} compacto />
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
