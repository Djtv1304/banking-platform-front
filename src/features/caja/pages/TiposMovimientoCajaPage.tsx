import { useTranslate } from '@/shared/i18n/use-translate'
import { CatalogoProducto } from '@/features/catalogos'

/** Caja · motivos de ingreso y egreso de efectivo que usan las cajas (antes en Catálogos) */
export function TiposMovimientoCajaPage() {
  const t = useTranslate()
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8">
      <header>
        <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">{t("Tipos de movimiento de caja")}</h1>
        <p className="mt-2 max-w-2xl text-base text-muted-foreground">
          {t("Motivos de ingreso y egreso de efectivo que usan las cajas. Nada se borra: se desactiva.")}
        </p>
      </header>
      <CatalogoProducto clave="tipos-movimiento-caja" />
    </div>
  )
}
