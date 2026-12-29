import { useTranslate } from '@/shared/i18n/use-translate'

/** Lo que el plan dice del vencimiento de cada cuota */
export type FechasCuota = {
  vencimiento: string
  /** Fecha que tocaba: solo llega si el vencimiento se movió por caer en día no hábil (PAR-I03) */
  vencimientoOriginal?: string | null
}

export function VencimientoCuota({ vencimiento, vencimientoOriginal }: FechasCuota) {
  const t = useTranslate()
  if (!vencimientoOriginal) return vencimiento
  return <>
    {vencimiento}
    <span className="block text-xs text-muted-foreground">{t("Movido desde el {fecha}", { fecha: vencimientoOriginal })}</span>
  </>
}
