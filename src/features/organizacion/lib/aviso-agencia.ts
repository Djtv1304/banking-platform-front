import type { Message, MessageValues } from '@/shared/i18n/catalog'
import type { AccionEstado } from '@/features/organizacion/lib/agencias'

export type AvisoAgencia = { tipo: 'creada'; codigo: string; id: string } | { tipo: 'editada'; codigo: string; id: string } | { tipo: 'estado'; accion: AccionEstado; codigo: string }
export function presentarAvisoAgencia(aviso: AvisoAgencia, t: (key: Message, values?: MessageValues) => string) {
  if (aviso.tipo === 'creada') return t('Creamos la agencia {codigo} (ID {id}).', { codigo: aviso.codigo, id: aviso.id })
  if (aviso.tipo === 'editada') return t('Guardamos los cambios de la agencia {codigo}.', { codigo: aviso.codigo })
  const keys = { activar: 'Activamos la agencia {codigo}.', desactivar: 'Desactivamos la agencia {codigo}.', eliminar: 'Eliminamos la agencia {codigo}.', restaurar: 'Restauramos la agencia {codigo}.' } as const
  return t(keys[aviso.accion], { codigo: aviso.codigo })
}
