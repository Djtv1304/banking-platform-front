import type { ParametrosBusqueda } from '@/features/clientes/api/clientes.contract'
import { CLASES_FICHA, type DatosParecidos, type FichaComparada } from '@/features/clientes/api/fichas-repetidas'
import type { DatosClienteData } from '@/features/clientes/schemas/registro-cliente.schema'
import type { Message } from '@/shared/i18n/catalog'

/** Qué se compara antes del alta; las empresas no se comparan. El correo del tutor no es de la persona */
export function datosParecidos(datos: DatosClienteData): DatosParecidos | null {
  if (datos.tipoCliente !== 'NATURAL' || !datos.nombres || !datos.apellidos) return null
  return {
    nombres: datos.nombres,
    apellidos: datos.apellidos,
    ...(datos.fechaNacimiento ? { fechaNacimiento: datos.fechaNacimiento } : {}),
    telefonoCelular: datos.telefonoCelular,
    ...(datos.email ? { email: datos.email } : {}),
  }
}

/** Una sola palabra con números es un documento (búsqueda exacta); lo demás, un nombre */
export function filtroFicha(texto: string): Pick<ParametrosBusqueda, 'identificacion' | 'nombre'> | null {
  const valor = texto.trim()
  if (/^[a-z]*\d[a-z\d]*$/i.test(valor)) return valor.length >= 5 && valor.length <= 13 ? { identificacion: valor } : null
  return valor.length >= 3 ? { nombre: valor } : null
}

export const ETIQUETA_CLASE = {
  cuentas: 'Cuentas',
  tarjetas: 'Tarjetas',
  creditos: 'Créditos',
  solicitudes: 'Solicitudes de crédito',
  garantias: 'Garantías',
  documentos: 'Documentos',
  relaciones: 'Personas relacionadas',
  autorizaciones: 'Firmas en cuentas de otros',
} as const satisfies Record<(typeof CLASES_FICHA)[number], Message>

/** Solo lo que alguna de las dos tiene */
export const clasesConDatos = (fichas: readonly Pick<FichaComparada, 'cantidades'>[]) =>
  CLASES_FICHA.filter((clase) => fichas.some(({ cantidades }) => cantidades[clase] > 0))

const IMPEDIMENTOS: Partial<Record<string, Message>> = {
  TIPOS_DISTINTOS: 'No se puede unir una persona con una empresa.',
  REPETIDA_CERRADA: 'La ficha que se cerraría ya está eliminada.',
  PRINCIPAL_CERRADA: 'La ficha que quedaría está eliminada o cerrada.',
  PRINCIPAL_MENOS_ACTIVA: 'Elige que quede la ficha que está activa.',
  GARANTIA_ENTRE_FICHAS: 'Una de las fichas es garante de un crédito de la otra.',
  CREDITO_EN_TRAMITE: 'Una de las fichas tiene una solicitud de crédito en trámite.',
  REVISION_PENDIENTE: 'Una de las fichas tiene una revisión pendiente.',
  RELACION_ENTRE_FICHAS: 'Las dos fichas tienen una relación vigente entre sí.',
  RESPONSABLES_DISTINTOS: 'Cada ficha tiene un tutor o representante legal distinto.',
  MISMA_EMPRESA: 'Las dos fichas representan a la misma empresa.',
  MISMO_CARGO: 'Las dos fichas ocupan un cargo que una persona no puede tener dos veces.',
  ABSORCION_EN_CURSO: 'Una de las fichas viene de una absorción sin confirmar.',
  APROBACION_EN_CURSO: 'Una de las fichas tiene una solicitud pendiente de aprobación.',
}

/** El motivo por su código; uno que el front no conoce llega con el texto del servidor */
export function textoImpedimento({ codigo, mensaje }: { codigo: string; mensaje: string }, t: (mensaje: Message) => string) {
  const propio = Object.hasOwn(IMPEDIMENTOS, codigo) ? IMPEDIMENTOS[codigo] : undefined
  return propio ? t(propio) : mensaje
}
