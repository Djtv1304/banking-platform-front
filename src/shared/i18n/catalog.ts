import { verificacionMessages } from '@/shared/i18n/verificacion-messages'
import { oficinasMessages } from '@/shared/i18n/oficinas-messages'
import { organigramaMessages } from '@/shared/i18n/organigrama-messages'
import { gobiernoMessages } from '@/shared/i18n/gobierno-messages'
import { cierreMessages } from '@/shared/i18n/cierre-messages'
import { reportesMessages } from '@/shared/i18n/reportes-messages'
import { tareasMessages } from '@/shared/i18n/tareas-messages'
import { lotesMessages } from '@/shared/i18n/lotes-messages'
import { absorcionesMessages } from '@/shared/i18n/absorciones-messages'
import { notificacionesMessages } from '@/shared/i18n/notificaciones-messages'
import { alertasGestionMessages } from '@/shared/i18n/alertas-gestion-messages'
import { auditoriaMessages } from '@/shared/i18n/auditoria-messages'
import { atmMessages } from '@/shared/i18n/atm-messages'
import { transaccionesMessages } from '@/shared/i18n/transacciones-messages'
import { contabilidadMessages } from '@/shared/i18n/contabilidad-messages'
import { creditoMessages } from '@/shared/i18n/credito-messages'
import { tarjetasMessages } from '@/shared/i18n/tarjetas-messages'
import { cuentasMessages } from '@/shared/i18n/cuentas-messages'
import { bovedaMessages } from '@/shared/i18n/boveda-messages'
import { cajaAdminMessages } from '@/shared/i18n/caja-admin-messages'
import { confirmacionesMessages } from '@/shared/i18n/confirmaciones-messages'
import { cajaVentanillaMessages } from '@/shared/i18n/caja-ventanilla-messages'
import { productLocalizationMessages } from '@/shared/i18n/product-localization-messages'
import { validatedDependencyMessages } from '@/shared/i18n/validated-dependency-messages'
import { clientesEstadoLocalizationMessages } from '@/shared/i18n/clientes-estado-localization-messages'
import { clientesRelacionesLocalizationMessages } from '@/shared/i18n/clientes-relaciones-localization-messages'
import { clientesArchivosLocalizationMessages } from '@/shared/i18n/clientes-archivos-localization-messages'
import { clientesCorreosLocalizationMessages } from '@/shared/i18n/clientes-correos-localization-messages'
import { clientesDireccionesLocalizationMessages } from '@/shared/i18n/clientes-direcciones-localization-messages'
import { clientesRiesgoLocalizationMessages } from '@/shared/i18n/clientes-riesgo-localization-messages'
import { clientesConsultaLocalizationMessages } from '@/shared/i18n/clientes-consulta-localization-messages'
import { aprobacionesLocalizationMessages } from '@/shared/i18n/aprobaciones-localization-messages'
import { parametrosLocalizationMessages } from '@/shared/i18n/parametros-localization-messages'
import { directoriosLocalizationMessages } from '@/shared/i18n/directorios-localization-messages'
import { plataformaLocalizationMessages } from '@/shared/i18n/plataforma-localization-messages'
import { entidadLocalizationMessages } from '@/shared/i18n/entidad-localization-messages'
import { agenciasLocalizationMessages } from '@/shared/i18n/agencias-localization-messages'
import { usuariosLocalizationMessages } from '@/shared/i18n/usuarios-localization-messages'
import { adminWaveMessages } from '@/shared/i18n/wave-admin-messages'
import { catalogLocalizationMessages } from '@/shared/i18n/catalog-localization-messages'
import { commonLocalizationMessages } from '@/shared/i18n/common-localization-messages'
import { adminLocalizationMessages } from '@/shared/i18n/admin-localization-messages'
import { navigation } from '@/shared/i18n/navigation-messages'
import { interfaceMessages } from '@/shared/i18n/interface-messages'
import { registrationMessages } from '@/shared/i18n/registration-messages'
import { clientMergeMessages } from '@/shared/i18n/client-merge-messages'
import { clientSearchMessages } from '@/shared/i18n/client-search-messages'
import { clientProfileMessages } from '@/shared/i18n/client-profile-messages'
import { clientContactMessages } from '@/shared/i18n/client-contact-messages'
import { clientErrorMessages } from '@/shared/i18n/client-error-messages'
import { securityMessages } from '@/shared/i18n/security-messages'
import type { Language } from '@/shared/i18n/language-store'

export const messageCatalogs = [
  verificacionMessages,
  organigramaMessages,
  gobiernoMessages,
  oficinasMessages,
  cierreMessages,
  reportesMessages,
  tareasMessages,
  lotesMessages,
  absorcionesMessages,
  notificacionesMessages,
  alertasGestionMessages,
  auditoriaMessages,
  atmMessages,
  transaccionesMessages,
  contabilidadMessages,
  creditoMessages,
  tarjetasMessages,
  cuentasMessages,
  bovedaMessages,
  cajaAdminMessages,
  cajaVentanillaMessages,
  confirmacionesMessages,
  productLocalizationMessages,
  validatedDependencyMessages,
  clientesEstadoLocalizationMessages,
  clientesRelacionesLocalizationMessages,
  clientesArchivosLocalizationMessages,
  clientesCorreosLocalizationMessages,
  clientesDireccionesLocalizationMessages,
  clientesRiesgoLocalizationMessages,
  clientesConsultaLocalizationMessages,
  aprobacionesLocalizationMessages,
  parametrosLocalizationMessages,
  directoriosLocalizationMessages,
  entidadLocalizationMessages,
  plataformaLocalizationMessages,
  agenciasLocalizationMessages,
  usuariosLocalizationMessages,
  adminWaveMessages, navigation, interfaceMessages, registrationMessages,
  clientMergeMessages, clientSearchMessages, clientProfileMessages, clientContactMessages, clientErrorMessages, securityMessages, adminLocalizationMessages, commonLocalizationMessages, catalogLocalizationMessages,
] as const

export const english = {
  ...verificacionMessages,
  ...organigramaMessages,
  ...gobiernoMessages,
  ...oficinasMessages,
  ...cierreMessages,
  ...reportesMessages,
  ...tareasMessages,
  ...lotesMessages,
  ...absorcionesMessages,
  ...notificacionesMessages,
  ...alertasGestionMessages,
  ...auditoriaMessages,
  ...atmMessages,
  ...transaccionesMessages,
  ...contabilidadMessages,
  ...creditoMessages,
  ...tarjetasMessages,
  ...cuentasMessages,
  ...bovedaMessages,
  ...cajaAdminMessages,
  ...cajaVentanillaMessages,
  ...confirmacionesMessages,
  ...productLocalizationMessages,
  ...validatedDependencyMessages,
  ...clientesEstadoLocalizationMessages,
  ...clientesRelacionesLocalizationMessages,
  ...clientesArchivosLocalizationMessages,
  ...clientesCorreosLocalizationMessages,
  ...clientesDireccionesLocalizationMessages,
  ...clientesRiesgoLocalizationMessages,
  ...clientesConsultaLocalizationMessages,
  ...aprobacionesLocalizationMessages,
  ...parametrosLocalizationMessages,
  ...directoriosLocalizationMessages,
  ...entidadLocalizationMessages,
  ...plataformaLocalizationMessages,
  ...agenciasLocalizationMessages,
  ...usuariosLocalizationMessages,
  ...adminWaveMessages, ...navigation, ...interfaceMessages, ...registrationMessages,
  ...clientMergeMessages, ...clientSearchMessages, ...clientProfileMessages, ...clientContactMessages, ...clientErrorMessages, ...securityMessages, ...adminLocalizationMessages, ...commonLocalizationMessages, ...catalogLocalizationMessages,
} as const

export type Message = keyof typeof english
export type MessageValues = Readonly<Record<string, string | number>>

export function interpolate(message: string, values: MessageValues = {}) {
  return message.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g, (token, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : token,
  )
}

export function isMessage(source: string): source is Message {
  return Object.hasOwn(english, source)
}

export function translate(language: Language, source: Message, values?: MessageValues) {
  if (language === 'es') return interpolate(source, values)
  const translation = isMessage(source) ? english[source] : undefined
  if (!translation?.trim() && import.meta.env.DEV) console.warn('Missing English translation:', source)
  return interpolate(translation?.trim() ? translation : source, values)
}
