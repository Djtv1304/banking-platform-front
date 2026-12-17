import { useTranslate } from '@/shared/i18n/use-translate'
import type { AgenciaOpcion } from '@/features/parametros/lib/alcance'

export function useEtiquetaAlcance() {
  const t = useTranslate()
  return (id: string | null, agencias: AgenciaOpcion[]) => {
    if (id === null) return t('Global')
    const agencia = agencias.find(a => a.idAgencia === id)
    if (!agencia) return t('Agencia {id}', { id })
    return agencia.esMatriz
      ? t('Agencia {codigo} ({id}) · Matriz', { codigo: agencia.codigo, id })
      : t('Agencia {codigo} ({id})', { codigo: agencia.codigo, id })
  }
}

