import { useMutation } from '@tanstack/react-query'
import { consultarAcumuladoRetiro } from '@/features/parametros/api/limites.api'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { formatCurrency } from '@/shared/i18n/formats'
import { Aviso, Button, Input, Label } from '@/shared/ui'

export function AcumuladoRetiros({ hoy }: { hoy: string }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const consulta = useMutation({ mutationFn: consultarAcumuladoRetiro })
  const resultado = consulta.data

  return (
    <section className="grid gap-4 rounded-3xl border border-border bg-card p-6" aria-label={t('Acumulado diario de retiros')}>
      <h2 className="text-lg font-semibold text-heading">{t('Acumulado diario de retiros')}</h2>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => {
        e.preventDefault()
        const campos = new FormData(e.currentTarget)
        consulta.mutate({
          idCuenta: String(campos.get('cuenta')),
          fecha: String(campos.get('fecha')),
          idCliente: String(campos.get('cliente') ?? '').trim() || undefined,
        })
      }}>
        <div className="grid gap-2">
          <Label htmlFor="acum-retiro-cuenta">{t('ID de cuenta')}</Label>
          <Input id="acum-retiro-cuenta" name="cuenta" inputMode="numeric" pattern="[1-9][0-9]*" required />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="acum-retiro-cliente">{t('ID del cliente (opcional)')}</Label>
          <Input id="acum-retiro-cliente" name="cliente" inputMode="numeric" pattern="[1-9][0-9]*" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="acum-retiro-fecha">{t('Fecha contable')}</Label>
          <Input id="acum-retiro-fecha" name="fecha" type="date" defaultValue={hoy} max={hoy} required />
        </div>
        <Button disabled={consulta.isPending} type="submit">{t('Consultar')}</Button>
      </form>
      {consulta.isError && <Aviso tono="error">{t('No se pudo consultar el acumulado de retiros.')}</Aviso>}
      {resultado && (
        <dl className="grid gap-3 sm:grid-cols-2" aria-live="polite">
          <div><dt>{t('Por cuenta')}</dt><dd>{formatCurrency(idioma, resultado.acumuladoCuenta, 'USD')}</dd></div>
          <div><dt>{t('Cliente {id}', { id: resultado.idCliente })}</dt><dd>{formatCurrency(idioma, resultado.acumuladoPersona, 'USD')}</dd></div>
        </dl>
      )}
    </section>
  )
}
