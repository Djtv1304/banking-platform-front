import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import type { Arqueo } from '@/features/boveda/api/bovedas.contract'
import { EstadoBadge } from '@/features/boveda/components/EstadoBadge'
import { UsuarioOperacion } from '@/features/boveda/components/UsuarioOperacion'
import { formatearFechaHora, formatearMonto } from '@/features/boveda/lib/formato'
import { ETIQUETAS_RESOLUCION_NOVEDAD } from '@/features/boveda/lib/operaciones'

export function NovedadArqueo({ novedad }: { novedad: NonNullable<Arqueo['novedad']> }) {
  const language = useLanguage()
  const t = useTranslate()
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="font-semibold text-heading">{t("Novedad de cajero N.º")} {novedad.idNovedad}</h4>
        <EstadoBadge tono={novedad.estado === 'RESUELTA' ? 'exito' : novedad.estado === 'VENCIDA' ? 'rechazo' : 'pendiente'}>
          {t(({ PENDIENTE: 'Pendiente', VENCIDA: 'Vencida', RESUELTA: 'Resuelta' } as const)[novedad.estado])}
        </EstadoBadge>
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3 [&_dt]:text-muted-foreground [&_dd]:font-medium [&_dd]:text-heading">
        <div><dt>{t("Responsable")}</dt><dd><UsuarioOperacion idUsuario={novedad.idUsuarioResponsable} /></dd></div>
        <div><dt>{t("Monto")}</dt><dd>{formatearMonto(novedad.monto, language)}</dd></div>
        <div><dt>{t("Vencimiento")}</dt><dd>{formatearFechaHora(novedad.fechaVencimiento, language)}</dd></div>
        {novedad.tipoResolucion && <div><dt>{t("Resolución")}</dt><dd>{t(ETIQUETAS_RESOLUCION_NOVEDAD[novedad.tipoResolucion])}</dd></div>}
        {novedad.referenciaResolucion && <div><dt>{t("Respaldo")}</dt><dd>{novedad.referenciaResolucion}</dd></div>}
        {novedad.fechaResolucion && <div><dt>{t("Fecha de resolución")}</dt><dd>{formatearFechaHora(novedad.fechaResolucion, language)}</dd></div>}
        {novedad.idUsuarioResolucion != null && (
          <div><dt>{t("Resuelta por")}</dt><dd><UsuarioOperacion idUsuario={novedad.idUsuarioResolucion} /></dd></div>
        )}
        {novedad.idAsientoContable != null && <div><dt>{t("Asiento del faltante")}</dt><dd>{t('N.º')} {novedad.idAsientoContable}</dd></div>}
        {novedad.idAsientoResolucion != null && <div><dt>{t("Asiento de resolución")}</dt><dd>{t('N.º')} {novedad.idAsientoResolucion}</dd></div>}
        {novedad.idMovimientoReposicion != null && <div><dt>{t("Movimiento de reposición")}</dt><dd>{t('N.º')} {novedad.idMovimientoReposicion}</dd></div>}
      </dl>
      {novedad.observacionesResolucion && <p className="text-sm text-muted-foreground">{novedad.observacionesResolucion}</p>}
    </section>
  )
}
