import { toApiError } from '@/shared/api'
import { useTranslateKnown } from '@/shared/i18n/use-translate'
import { cambioSinConfirmar, mensajeErrorCambio } from '@/features/usuarios/api/usuarios.api'

const CODIGOS_PROPIOS = new Set(['SOLICITUD_YA_PENDIENTE', 'SIN_PERMISO', 'ADMIN_POR_SEPARADO', 'CORREO_DE_ADMINISTRADOR', 'REACTIVACION_DE_ADMINISTRADOR', 'APROBADOR_ES_SOLICITANTE', 'USUARIO_CON_JORNADA_ABIERTA', 'CAJERO_CON_JORNADA_ABIERTA', 'ULTIMO_ADMIN', 'USUARIO_EN_CONCILIACION', 'ASIGNACIONES_CAJA_OCUPADAS', 'APROBACION_REQUERIDA', 'USUARIO_PENDIENTE_DE_VINCULO', 'USUARIO_NO_HABILITADO', 'ROLES_DESINCRONIZADOS', 'NIVEL_INSUFICIENTE', 'ROLES_INCOMPATIBLES', 'CORREO_REQUIERE_CAMBIO_SEPARADO', 'POLITICA_ROLES_NO_CONFIGURADA', 'OPERACION_NO_CONFIGURADA', 'CORREO_EN_CONCILIACION', 'ROLES_PENDIENTES_CONFIRMACION', 'WORKOS_NO_DISPONIBLE'])

export function useMensajeErrorCambio() {
  const localize = useTranslateKnown()
  return (error: unknown) => {
    const e = toApiError(error)
    if (e.code === 'AUTOGESTION_NO_PERMITIDA') return e.message
    const propio = CODIGOS_PROPIOS.has(e.code) || [403, 404, 429].includes(e.status ?? 0) || cambioSinConfirmar(e) || (e.status === 422 && e.fields.length > 0)
    return propio && e.code !== 'AUTOGESTION_NO_PERMITIDA' ? localize(mensajeErrorCambio(e)) : e.message
  }
}
