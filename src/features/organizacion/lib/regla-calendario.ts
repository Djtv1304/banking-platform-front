import { z } from 'zod'

import {
  baseDiasSchema,
  conteoMesesSchema,
  desplazamientoSchema,
  type OpcionesRegla,
  type ReglaCalendario,
  type ReglaCalendarioNueva,
  type ReglaRegistrada,
  type ValoresRegla,
} from '@/features/organizacion/api/regla-calendario.contract'
import { mensajeErrorProducto } from '@/features/organizacion/lib/producto-form'
import type { ApiError } from '@/shared/api'
import type { Message } from '@/shared/i18n/catalog'
import type { TonoInsignia } from '@/shared/ui'

export type CampoRegla = keyof ValoresRegla

export const ETIQUETA_CAMPO: Record<CampoRegla, Message> = {
  desplazamiento: 'Si el vencimiento cae en día no hábil',
  conteoMeses: 'Conteo de los meses',
  baseDias: 'Base de cálculo',
}

const ETIQUETA_VALOR: Record<string, Message> = {
  NINGUNO: 'No se mueve',
  SIGUIENTE: 'Pasa al siguiente día hábil',
  ANTERIOR: 'Pasa al día hábil anterior',
  COMPLETOS: 'Meses completos de 30 días',
  REALES: 'Días reales entre fechas',
  '360': '360 días',
  '365': '365 días',
}

/** Etiqueta de un valor de la regla; un código que el front no conoce se muestra tal cual */
export const etiquetaValor = (valor: string | number, t: (mensaje: Message) => string) =>
  Object.hasOwn(ETIQUETA_VALOR, String(valor)) ? t(ETIQUETA_VALOR[String(valor)]) : String(valor)

export const etiquetaCampoRegla = (campo: string, t: (mensaje: Message) => string) =>
  Object.hasOwn(ETIQUETA_CAMPO, campo) ? t(ETIQUETA_CAMPO[campo as CampoRegla]) : campo

/** De una solicitud de aprobación, sólo los campos de la regla y como texto, para poder etiquetarlos */
export const soloRegla = (datos: Record<string, unknown>): Record<string, string> =>
  Object.fromEntries(
    Object.keys(ETIQUETA_CAMPO).flatMap((campo) => {
      const valor = datos[campo]
      return typeof valor === 'string' || typeof valor === 'number' ? [[campo, String(valor)]] : []
    }),
  )

export const TONO_REGLA: Record<ReglaRegistrada['estado'], TonoInsignia> = {
  Vigente: 'exito',
  Programada: 'info',
  Anterior: 'neutro',
  Reemplazada: 'neutro',
}

export interface CampoEditable {
  campo: CampoRegla
  opciones: string[]
}

/** Lo que el tipo de producto deja elegir: un campo con una sola opción no se pregunta */
export function camposEditables(opciones: OpcionesRegla): CampoEditable[] {
  const campos: CampoEditable[] = [
    { campo: 'desplazamiento', opciones: opciones.desplazamientos },
    { campo: 'conteoMeses', opciones: opciones.conteosMeses },
    { campo: 'baseDias', opciones: opciones.basesDias.map(String) },
  ]
  return campos.filter((c) => c.opciones.length > 1)
}

/** En la lectura se ve además la base, aunque el producto admita una sola */
export function camposVisibles(opciones: OpcionesRegla): CampoRegla[] {
  const campos = camposEditables(opciones).map((c) => c.campo)
  return campos.includes('baseDias') ? campos : [...campos, 'baseDias']
}

export const reglaFormSchemaDesde = (fechaMinima: string) =>
  z.object({
    vigenciaDesde: z
      .string()
      .min(1, 'Elige una fecha.')
      .refine((fecha) => !fecha || fecha >= fechaMinima, 'La fecha no puede ser anterior a hoy.'),
    desplazamiento: desplazamientoSchema,
    conteoMeses: conteoMesesSchema,
    baseDias: z.enum(['360', '365']).transform((base) => baseDiasSchema.parse(Number(base))),
  })

type EsquemaRegla = ReturnType<typeof reglaFormSchemaDesde>
export type ReglaFormInput = z.input<EsquemaRegla>
export type ReglaFormData = z.output<EsquemaRegla>

/** Parte de la última regla programada, si la hay: partir de la vigente desharía ese cambio sin avisar */
export function valoresInicialesRegla(regla: ReglaCalendario): ReglaFormInput {
  const futura = regla.historial
    .filter((r) => r.estado === 'Programada')
    .reduce<ReglaRegistrada | null>((ultima, r) => (!ultima || r.vigenciaDesde > ultima.vigenciaDesde ? r : ultima), null)
  const { desplazamiento, conteoMeses, baseDias } = futura ?? regla.vigente
  return { vigenciaDesde: '', desplazamiento, conteoMeses, baseDias: baseDias === 365 ? '365' : '360' }
}

export const aReglaNueva = (datos: ReglaFormData): ReglaCalendarioNueva => ({
  vigenciaDesde: datos.vigenciaDesde,
  desplazamiento: datos.desplazamiento,
  baseDias: datos.baseDias,
  conteoMeses: datos.conteoMeses,
})

const MENSAJES: Record<string, Message> = {
  VIGENCIA_PASADA: 'La regla rige desde hoy o desde la fecha contable vigente, la que sea posterior.',
  SIN_CAMBIOS: 'Esa regla ya es la que rige en la fecha elegida.',
  BASE_NO_PERMITIDA: 'Este tipo de producto no admite esa base de cálculo.',
  REGLA_NO_APLICA: 'Este tipo de producto no admite esa regla.',
  PRODUCTO_SIN_CALENDARIO: 'Este tipo de producto no usa reglas de calendario.',
  REGLAS_CALENDARIO_NO_DISPONIBLES: 'Las reglas de calendario todavía no están habilitadas.',
  CONTENIDO_INVALIDO: 'Revisa los datos: hay valores que no son válidos.',
}

/** Con el back anterior a PAR-I03 la ruta responde 404; el subproducto ya se comprobó con su ficha */
export const reglasSinHabilitar = (error: ApiError) =>
  error.code === 'REGLAS_CALENDARIO_NO_DISPONIBLES' || (error.status === 404 && error.code !== 'SUBPRODUCTO_NO_ENCONTRADO')

export function mensajeErrorRegla(error: ApiError, traducir: (mensaje: string) => string) {
  if (reglasSinHabilitar(error)) return traducir(MENSAJES.REGLAS_CALENDARIO_NO_DISPONIBLES)
  return Object.hasOwn(MENSAJES, error.code) ? traducir(MENSAJES[error.code]) : mensajeErrorProducto(error, traducir)
}
