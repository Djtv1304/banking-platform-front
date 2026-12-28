import { z } from 'zod'

import { toApiError } from '@/shared/api'
import { centavosDeTexto } from '@/shared/lib/monto'
import { SIN_CONFIRMAR_LIMITE } from '@/features/parametros/api/limites.api'
import type { GrupoLimite, Limite, LimiteEntrada, LimiteParche } from '@/features/parametros/api/limites.contract'

/* E1-11 · Reglas de los límites operativos, sin UI para probarlas aparte. Repiten las del backend (limites.py)
 * solo para avisar antes de enviar: la decisión sigue siendo del backend al solicitar y al aplicar. */

const formulario = z.object({
  codigoTipoTransaccion: z.string(),
  idCanal: z.string(),
  idClienteLimite: z.string().optional(),
  /** Vacío: sin grupo */
  grupoId: z.string(),
  /** Vacío: global */
  idAgencia: z.string(),
  montoRequiereAprobacion: z.string(),
  montoMaximoOperacion: z.string(),
  montoMaximoDiario: z.string(),
  vigenciaDesde: z.string(),
  vigenciaHasta: z.string(),
})
export type FormularioLimite = z.input<typeof formulario>
type Campo = keyof FormularioLimite

const CAMPOS_MONTO = ['montoRequiereAprobacion', 'montoMaximoOperacion', 'montoMaximoDiario'] as const

const montoAFormulario = (monto: number | null) => (monto == null ? '' : monto.toFixed(2))

export const limiteAFormulario = (limite?: Limite, hoy?: string): FormularioLimite => ({
  codigoTipoTransaccion: limite?.codigoTipoTransaccion ?? '',
  idCanal: limite ? (limite.idCanal === null ? 'todos' : String(limite.idCanal)) : '',
  idClienteLimite: limite?.idClienteLimite == null ? '' : String(limite.idClienteLimite),
  grupoId: limite?.grupoId == null ? '' : String(limite.grupoId),
  idAgencia: limite?.idAgencia ?? '',
  montoRequiereAprobacion: montoAFormulario(limite?.montoRequiereAprobacion ?? null),
  montoMaximoOperacion: montoAFormulario(limite?.montoMaximoOperacion ?? null),
  montoMaximoDiario: montoAFormulario(limite?.montoMaximoDiario ?? null),
  // Un límite que ya rige se sustituye desde una fecha futura: se deja que la elija quien edita
  vigenciaDesde: limite && hoy && limite.vigenciaDesde <= hoy ? '' : limite?.vigenciaDesde ?? '',
  vigenciaHasta: limite?.vigenciaHasta ?? '',
})

export const yaRige = (limite: Pick<Limite, 'vigenciaDesde'>, hoy: string) => limite.vigenciaDesde <= hoy

/** Activo y sin vigencia vencida: se puede corregir (programado) o sustituir (vigente) */
export const admiteCambio = (limite: Pick<Limite, 'estado' | 'vigenciaHasta'>, hoy: string) =>
  limite.estado === 'A' && (limite.vigenciaHasta === null || limite.vigenciaHasta >= hoy)

export type EstadoVigencia = 'Vigente' | 'Programado' | 'Finalizado' | 'Inactivo'

export function estadoVigencia(limite: Pick<Limite, 'estado' | 'vigenciaDesde' | 'vigenciaHasta'>, hoy: string): EstadoVigencia {
  if (limite.estado !== 'A') return 'Inactivo'
  if (limite.vigenciaHasta !== null && limite.vigenciaHasta < hoy) return 'Finalizado'
  return limite.vigenciaDesde > hoy ? 'Programado' : 'Vigente'
}

const esFecha = (valor: string) => /^\d{4}-\d{2}-\d{2}$/.test(valor) && !Number.isNaN(Date.parse(`${valor}T00:00:00Z`))

/**
 * `anterior` presente: cambio de un límite existente (PATCH, solo montos y vigencias). Ausente: alta (POST).
 * Los montos vacíos no fijan ese límite; al menos uno debe tener valor.
 */
export function formularioLimiteSchema(hoy: string, anterior?: Limite) {
  return formulario.transform((campos, ctx): LimiteEntrada | LimiteParche => {
    const error = (path: Campo, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
    const compartido = anterior ? anterior.idCanal === null : campos.idCanal === 'todos'
    const persona = campos.idClienteLimite?.trim()

    if (!anterior) {
      if (!campos.codigoTipoTransaccion) error('codigoTipoTransaccion', 'Elige el tipo de transacción.')
      if (compartido) {
        if (campos.codigoTipoTransaccion !== 'Retiro') error('idCanal', 'Todos los canales está disponible para retiros.')
        if (persona && (!/^[1-9]\d*$/.test(persona) || Number(persona) > 2147483647)) {
          error('idClienteLimite', 'Ingresa un identificador de cliente válido.')
        }
      } else {
        if (!/^[1-9]\d*$/.test(campos.idCanal)) error('idCanal', 'Elige el canal.')
        if (campos.idAgencia !== '' && !/^\d{3}$/.test(campos.idAgencia)) error('idAgencia', 'Elige la agencia o el alcance global.')
        if (campos.grupoId !== '' && !/^[1-9]\d*$/.test(campos.grupoId)) error('grupoId', 'Elige un grupo configurado o ninguno.')
      }
    }

    const centavos: Record<(typeof CAMPOS_MONTO)[number], number | null> = {
      montoRequiereAprobacion: null,
      montoMaximoOperacion: null,
      montoMaximoDiario: null,
    }
    for (const campo of compartido ? (['montoMaximoDiario'] as const) : CAMPOS_MONTO) {
      const texto = campos[campo].trim()
      if (texto === '') continue
      const valor = centavosDeTexto(texto)
      if (valor === null || valor <= 0) error(campo, 'Ingresa un monto mayor que cero, con hasta dos decimales.')
      else centavos[campo] = valor
    }
    if (compartido && campos.montoMaximoDiario.trim() === '') {
      error('montoMaximoDiario', 'Ingresa el máximo diario de retiro.')
    } else if (!compartido && CAMPOS_MONTO.every((campo) => campos[campo].trim() === '')) {
      error('montoRequiereAprobacion', 'Define al menos uno de los tres límites.')
    }
    const { montoRequiereAprobacion: umbral, montoMaximoOperacion: maximo } = centavos
    if (umbral !== null && maximo !== null && umbral > maximo) {
      error('montoRequiereAprobacion', 'El monto que pide aprobación no puede superar el máximo por operación.')
    }

    if (!esFecha(campos.vigenciaDesde)) error('vigenciaDesde', 'Elige desde cuándo rige.')
    else if (campos.vigenciaDesde < hoy) error('vigenciaDesde', 'La vigencia no puede empezar antes de hoy.')
    else if (anterior && yaRige(anterior, hoy)) {
      if (campos.vigenciaDesde <= hoy) error('vigenciaDesde', 'Este límite ya rige: el cambio empieza desde una fecha futura.')
      else if (anterior.vigenciaHasta !== null && campos.vigenciaDesde > anterior.vigenciaHasta) {
        error('vigenciaDesde', 'La nueva vigencia debe empezar antes de que termine la actual.')
      }
    }
    if (campos.vigenciaHasta !== '') {
      if (!esFecha(campos.vigenciaHasta)) error('vigenciaHasta', 'Revisa la fecha final.')
      else if (esFecha(campos.vigenciaDesde) && campos.vigenciaHasta < campos.vigenciaDesde) {
        error('vigenciaHasta', 'La fecha final no puede ser anterior a la inicial.')
      }
    }

    const texto = (valor: number | null) => (valor === null ? null : (valor / 100).toFixed(2))
    const cambio: LimiteParche = {
      montoRequiereAprobacion: texto(centavos.montoRequiereAprobacion),
      montoMaximoOperacion: texto(centavos.montoMaximoOperacion),
      montoMaximoDiario: texto(centavos.montoMaximoDiario),
      vigenciaDesde: campos.vigenciaDesde,
      vigenciaHasta: campos.vigenciaHasta || null,
    }
    if (anterior) return cambio
    return {
      codigoTipoTransaccion: campos.codigoTipoTransaccion,
      idCanal: compartido ? null : Number(campos.idCanal),
      ...(compartido && persona ? { idClienteLimite: Number(persona) } : {}),
      grupoId: !compartido && campos.grupoId ? Number(campos.grupoId) : null,
      idAgencia: compartido ? null : campos.idAgencia || null,
      ...cambio,
    }
  })
}

/** «Grupo 3 · Cajero, Supervisor»; un grupo que ya no está configurado se muestra solo con su número */
export function etiquetaGrupo(grupoId: number, grupos: readonly GrupoLimite[], nombreRol: (rol: string) => string, grupo = `Grupo ${grupoId}`) {
  const roles = grupos.find((g) => g.grupoId === grupoId)?.roles ?? []
  return roles.length ? `${grupo} · ${roles.map(nombreRol).join(', ')}` : grupo
}

/** Rechazos de limites_api.py y de la cola E0-08 con lo que puede hacer quien solicita */
const MENSAJES: Record<string, string> = {
  ACCESO_EXCLUSIVO_MATRIZ: 'Los límites se cambian desde la Matriz. Cambia tu agencia de trabajo a la Matriz.',
  CAMBIAR_CONTEXTO: 'Los límites se cambian desde la Matriz. Cambia tu agencia de trabajo a la Matriz.',
  SOLICITUD_YA_PENDIENTE: 'Este límite ya tiene un cambio pendiente de aprobación. Consúltalo en Aprobaciones.',
  VIGENCIA_PASADA: 'La vigencia ya pasó o el límite ya no está activo: no admite cambios.',
  VIGENCIA_SOLAPADA: 'Ya hay otro límite activo para el mismo tipo, canal y alcance en esas fechas.',
  VIGENCIA_NUEVA_REQUERIDA: 'Este límite ya rige: el cambio debe empezar en una fecha futura dentro de su vigencia.',
  LIMITE_MODIFICADO: 'El límite cambió mientras lo editabas. Actualiza la lista y vuelve a intentarlo.',
  LIMITE_NO_ENCONTRADO: 'El límite ya no existe. Actualiza la lista.',
  REFERENCIA_NO_VALIDA: 'El tipo de transacción, el canal o la agencia ya no son válidos. Actualiza la lista.',
  GRUPO_NO_CONFIGURADO: 'El grupo ya no está configurado en la institución. Vuelve a abrir el formulario y elige otro.',
  CAMBIO_INVALIDO: 'Indica qué quieres cambiar del límite.',
  CONTENIDO_INVALIDO: 'Revisa los montos y las fechas: el límite resultante no es válido.',
  PARAMETRO_OCUPADO: 'Otro cambio de límites se está procesando. Vuelve a intentarlo en un momento.',
}

export function mensajeErrorLimite(error: unknown, consulta = false, traducir: (texto: string) => string = (texto) => texto) {
  const e = toApiError(error)
  if (MENSAJES[e.code]) return traducir(MENSAJES[e.code])
  if (e.code === SIN_CONFIRMAR_LIMITE || (!consulta && (e.status === null || e.status >= 500))) {
    return traducir('No pudimos confirmar si la solicitud quedó registrada. Consulta Aprobaciones antes de volver a intentarlo.')
  }
  if (e.status === 403) return traducir(consulta ? 'Tu rol no puede consultar los límites operativos.' : 'Tu rol no puede solicitar cambios de límites.')
  if ((e.status === 400 || e.status === 422) && e.fields.length > 0) return traducir('Revisa los campos marcados.')
  return e.message
}
