import { useTranslate } from '@/shared/i18n/use-translate'
import { AperturaCuentaForm } from '@/features/cuenta/components/AperturaCuentaForm'

export function AbrirCuentaPage() {
  const t = useTranslate()
  return (
    <div className="mx-auto w-full max-w-4xl">
      <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t("Abrir cuenta")}</h1>
      <p className="mt-2 text-base text-muted-foreground">
        {t("Abre una cuenta de ahorro o corriente con saldo cero. Queda pendiente del primer depósito.")}
      </p>

      <div className="mt-8">
        <AperturaCuentaForm />
      </div>
    </div>
  )
}
