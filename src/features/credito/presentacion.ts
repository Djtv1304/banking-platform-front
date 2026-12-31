import { mensajePropio, toApiError } from '@/shared/api'
import type { Language } from '@/shared/i18n/language-store'
import type { Message } from '@/shared/i18n/catalog'
import { CRITERIOS, ORGANOS } from '@/features/credito/configuracion.campos'
import type { useTranslate } from '@/shared/i18n/use-translate'

type Translate = ReturnType<typeof useTranslate>
const estados = new Set<string>(["REGISTRADA","APROBADA","RECHAZADA","DESEMBOLSADA","PENDIENTE","APLICADA","VENCIDA","PAGADA","CANCELADA","Completada","PAGARE","CONTRATO","APROBAR","RECHAZAR","CUMPLIDO","FALTANTE","GARANTIA_CONSTITUIDA","PAGARE_FIRMADO","CONTRATO_FIRMADO","SEGURO_ACEPTADO"])
export function estadoCredito(t: Translate, code: string | null | undefined) {
  if (code === 'REVISION_MANUAL') return t('Revisión manual')
  if (code === 'PENDIENTE_APLICACION') return t('Pendiente de aplicación')
  if (code === 'PENDIENTE_VALIDACION') return t('Pendiente de validación')
  if (code === 'APROBACION_VIGENTE') return t('Aprobación vigente')
  return code != null && estados.has(code) ? t(code as Message) : code
}

export class ErrorInterfazCredito extends Error {
  readonly key: Message
  constructor(key: Message) {
    super(key)
    this.key = key
  }
}

export function errorCredito(t: Translate, error: unknown) {
  if (error instanceof ErrorInterfazCredito) return t(error.key)
  const api = toApiError(error)
  const propio = mensajePropio(api)
  return propio ? t(propio) : api.message
}

const MOTIVOS_NIVEL: Record<string, string> = {
  ...CRITERIOS,
  MONTO: 'Rango de monto',
  SOBRE_LIMITE_ADMINISTRACION: 'Supera el límite de la administración',
  RIESGO_SIN_EVALUAR: 'Riesgo sin evaluación vigente',
  NOVACION: 'Novación',
  REFINANCIAMIENTO: 'Refinanciamiento',
  REESTRUCTURACION: 'Reestructuración',
  ORIGINAL_CONSEJO: 'El Consejo de Administración aprobó el crédito original',
}
const conocido = (t: Translate, textos: Record<string, string>, codigo: string) =>
  Object.hasOwn(textos, codigo) ? t(textos[codigo] as Message) : codigo

/** Un código que esta versión no conoce se muestra tal cual, para no ocultar el motivo. */
export const motivoNivel = (t: Translate, codigo: string) => conocido(t, MOTIVOS_NIVEL, codigo)
export const organoCredito = (t: Translate, codigo: string) => conocido(t, ORGANOS, codigo)

export function dineroCreditoExacto(language: Language, value: string) {
  return `USD ${language === 'es' ? value.replace('.', ',') : value}`
}

export function relacionLaboralCredito(t: Translate, code: string | null) {
  switch (code) {
    case 'DEPENDIENTE': return t('Dependiente')
    case 'INDEPENDIENTE': return t('Independiente')
    case 'EMPRESARIAL': return t('Empresarial')
    default: return code
  }
}

/** Rechazos que dependen de quién decide: repetir el envío no sirve, así que se retira el formulario */
export const RECHAZOS_DE_PERSONA: ReadonlySet<string> = new Set([
  'SEPARACION_FUNCIONES_ENCARGO', 'APROBADOR_IGUAL_CREADOR', 'APROBADOR_ES_DEUDOR', 'APROBADOR_ES_GARANTE',
])
