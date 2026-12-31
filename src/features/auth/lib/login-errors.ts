import { z } from 'zod'
import type { LoginErrorCode, MotivoCierre } from '@/features/auth/api/auth.contract'

export interface AvisoLogin {
  mensaje: string
  /** Aclaración opcional bajo el mensaje */
  nota?: string
  bloqueoHasta?: number
}

const LOGIN_ERROR_MESSAGES: Record<LoginErrorCode, AvisoLogin> = {
  LOGIN_CANCELADO: { mensaje: 'Cancelaste el inicio de sesión. Puedes intentarlo nuevamente cuando quieras.' },
  SOLICITUD_INVALIDA: { mensaje: 'Tu solicitud de ingreso caducó o no es válida. Vuelve a iniciar sesión.' },
  CREDENCIALES_INVALIDAS: { mensaje: 'No pudimos verificar tus credenciales. Inténtalo nuevamente.' },
  BLOQUEO_TEMPORAL: { mensaje: 'Acceso bloqueado temporalmente' },
  AUTENTICACION_NO_DISPONIBLE: {
    mensaje: 'El servicio de acceso no está disponible en este momento. Inténtalo nuevamente en unos minutos.',
  },
  USUARIO_NO_HABILITADO: { mensaje: 'Tu usuario no está habilitado para ingresar. Contacta al administrador.' },
  SESION_ABIERTA: {
    mensaje:
      'Ya tienes una sesión abierta en otro dispositivo. Ciérrala allí para iniciar aquí. Si no la reconoces, contacta al administrador.',
    nota: 'Si cerraste el navegador sin cerrar sesión, podrás entrar en unos 15 minutos.',
  },
}

const FALLBACK: AvisoLogin = { mensaje: 'Ocurrió un problema al iniciar sesión. Inténtalo nuevamente.' }

/** Aviso para el `?error=` con el que el callback del backend devuelve al usuario a /login */
export function getLoginErrorMessage(code: string | null, hasta?: string | null): AvisoLogin | null {
  if (!code) return null
  if (code === 'BLOQUEO_TEMPORAL') {
    const fecha = z.iso.datetime({ offset: true }).safeParse(hasta)
    const bloqueoHasta = fecha.success ? Date.parse(fecha.data) : NaN
    return bloqueoHasta > Date.now()
      ? { ...LOGIN_ERROR_MESSAGES.BLOQUEO_TEMPORAL, bloqueoHasta }
      : LOGIN_ERROR_MESSAGES.CREDENCIALES_INVALIDAS
  }
  if (!Object.hasOwn(LOGIN_ERROR_MESSAGES, code)) return FALLBACK
  return LOGIN_ERROR_MESSAGES[code as LoginErrorCode] ?? FALLBACK
}

const MOTIVO_CIERRE_MESSAGES: Record<MotivoCierre, string> = {
  SESION_INACTIVA: 'Tu sesión se cerró por inactividad. Vuelve a iniciar sesión para continuar.',
  SESION_EXPIRADA: 'Tu sesión llegó al tiempo máximo permitido. Vuelve a iniciar sesión para continuar.',
  SESION_REVOCADA: 'Un administrador cerró tu sesión o cambió tus permisos. Vuelve a iniciar sesión para continuar.',
  ORGANIZACION_NO_AUTORIZADA: 'Tu organización no tiene una entidad activa en el sistema. Contacta al administrador o ingresa con otra organización.',
}

/** Por qué terminó la sesión (`code` del 401) */
export function getMotivoCierreMessage(motivo: MotivoCierre | null): AvisoLogin | null {
  return motivo ? { mensaje: MOTIVO_CIERRE_MESSAGES[motivo] } : null
}
