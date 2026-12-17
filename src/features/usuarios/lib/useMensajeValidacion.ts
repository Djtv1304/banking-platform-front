import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'

/** Solo se usa para mensajes generados por los esquemas locales. */
export function useMensajeValidacion() {
  const t = useTranslate()
  const known = useTranslateKnown()
  return (message: string) => {
    const limite = /^Usa hasta (\d+) caracteres\.$/.exec(message)
    return limite ? t('Usa hasta {limite} caracteres.', { limite: Number(limite[1]) }) : known(message)
  }
}
