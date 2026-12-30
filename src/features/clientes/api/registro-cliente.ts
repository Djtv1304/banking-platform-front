import { z } from 'zod'

import { MENSAJE_CORREO, esCorreo } from '@/shared/lib/validaciones'
import { aceptadaSchema, ApiError, apiClient, toApiError } from '@/shared/api'
import { CLIENTES_ENDPOINTS, clienteSchema } from '@/features/clientes/api/clientes.contract'
import type { RegistroClienteData } from '@/features/clientes/schemas/registro-cliente.schema'
import { codigoCatalogo, codigoCliente } from '@/features/clientes/api/documentos-identidad'
import { riesgoCreateSchema } from '@/features/clientes/api/riesgo'
import { rutaAltaTemporal } from '@/features/clientes/api/archivos'

const ESTADO_CIVIL = { SOLTERO: 'Soltero', CASADO: 'Casado', DIVORCIADO: 'Divorciado', VIUDO: 'Viudo', UNION_HECHO: 'Union Libre' } as const
const TIPO_DIRECCION = { DOMICILIO: 'Domicilio', TRABAJO: 'Trabajo', CORRESPONDENCIA: 'Correspondencia', OTRA: 'Otra' } as const

export const clienteCreateSchema = z.object({
  identificacion: z.string().min(1).max(20), tipoDocumento: z.string().regex(/^[A-Z0-9]{1,10}$/), tipoCliente: z.literal('Natural'),
  codigoPaisEmision: z.string().length(3).optional(), fechaVencimiento: z.iso.date().optional(),
  nombres: z.string().trim().min(1).max(250), apellidos: z.string().trim().min(1).max(250),
  razonSocial: z.null(), nombreComercial: z.null(), fechaNacimiento: z.iso.date(),
  genero: z.enum(['M', 'F']), estadoCivil: z.enum(['Soltero', 'Casado', 'Divorciado', 'Viudo', 'Union Libre']),
  codigoPaisNacionalidad: z.string().length(3), telefonoCelular: z.string().min(7).max(15),
  telefonoConvencional: z.string().max(15).nullable(), email: z.string().max(150).refine(esCorreo, MENSAJE_CORREO).nullable(),
  idActividadEconomica: z.number().int().positive(), consentimientoDatos: z.literal(true),
  tutor: z.object({
    idClienteRelacionado: z.number().int().positive(), fechaEfectiva: z.iso.date(),
    tipoRespaldo: z.string().trim().min(1).max(80), referenciaRespaldo: z.string().trim().min(1).max(250),
    revisionCorreoTutor: z.uuid().optional(),
  }).strict().optional(),
  direccion: z.object({
    tipoDireccion: z.enum(['Domicilio', 'Trabajo', 'Correspondencia', 'Otra']), codigoPais: z.string().length(3),
    idCiudad: z.number().int().positive(), sector: z.string().max(50).nullable(),
    calleDireccion: z.string().trim().min(1).max(250), referenciaUbicacion: z.string().trim().min(1).max(250),
    codigoPostal: z.string().regex(/^[0-9]{6}$/).nullable(), esPrincipal: z.literal(true),
  }).strict(),
  riesgo: riesgoCreateSchema.strict().optional(),
}).strict()

export type ClienteCreatePayload = z.infer<typeof clienteCreateSchema>

/**
 * E5-06 · Resultado de la verificación enviada con el alta. REGISTRADA: el backend calculó
 * la evaluación (el cliente queda Activo, Observado o Rechazado). EN_REVISION: PEP o delito
 * Alto, espera la aprobación del supervisor. NO_REGISTRADA: el cliente quedó creado pero la
 * evaluación falló; se completa desde la ficha.
 */
export const evaluacionAltaSchema = z.object({
  estado: z.enum(['REGISTRADA', 'EN_REVISION', 'NO_REGISTRADA']),
  resultado: z.enum(['Aprobado', 'Observado', 'Rechazado']).nullable(),
  idSolicitud: z.number().int().positive().nullable(),
  codigo: z.string().nullable(),
})
export type EvaluacionAlta = z.infer<typeof evaluacionAltaSchema>
const clienteRegistradoSchema = clienteSchema.extend({
  idCliente: z.number().int().positive(),
  evaluacionRiesgo: evaluacionAltaSchema,
})
export type ClienteRegistrado = z.infer<typeof clienteRegistradoSchema>

export function aClienteCreate(registro: RegistroClienteData) {
  if (registro.cliente.tipoCliente !== 'NATURAL') throw new ApiError('La reincorporación de empresas aún no está disponible en este formulario.', 400, 'REINCORPORACION_JURIDICA_NO_DISPONIBLE')
  if (registro.direcciones.length !== 1 || !registro.direcciones[0].esPrincipal) throw new ApiError('Registra una sola dirección principal. Las adicionales se gestionan después.', 400, 'DIRECCION_PRINCIPAL_REQUERIDA')
  const { cliente, direcciones: [direccion] } = registro
  return clienteCreateSchema.parse({
    ...cliente, tipoCliente: 'Natural', tipoDocumento: codigoCliente(codigoCatalogo(cliente.tipoDocumento)),
    identificacion: cliente.identificacion.toUpperCase(),
    estadoCivil: ESTADO_CIVIL[cliente.estadoCivil as keyof typeof ESTADO_CIVIL],
    tutor: registro.tutor,
    ...(registro.riesgo ? { riesgo: registro.riesgo } : {}),
    direccion: { ...direccion, tipoDireccion: TIPO_DIRECCION[direccion.tipoDireccion as keyof typeof TIPO_DIRECCION] },
  })
}

/** CLI-02. No reintentar POST automáticamente: una respuesta perdida no prueba rollback. */
export async function registrarCliente(registro: RegistroClienteData, temporal?: {
  tramite: string; adjuntos: string[]; respaldoTutor?: string; respaldosRepresentantes?: Record<number, string>
}) {
  const empresa = registro.cliente.tipoCliente === 'JURIDICO'
  if (empresa && (!registro.empresa || registro.direcciones.length !== 1 || !registro.direcciones[0].esPrincipal)) {
    throw new ApiError('Completa la representación, el consentimiento y la dirección principal.', 400, 'EMPRESA_INCOMPLETA')
  }
  const payload = empresa ? {
    ...registro.cliente,
    ...registro.empresa,
    tipoCliente: 'Juridico' as const,
    tipoDocumento: 'R',
    codigoPaisNacionalidad: undefined,
    direccion: {
      ...registro.direcciones[0],
      tipoDireccion: TIPO_DIRECCION[registro.direcciones[0].tipoDireccion as keyof typeof TIPO_DIRECCION],
    },
  } : aClienteCreate(registro)
  if (!empresa && !registro.riesgo) throw new ApiError('Completa la verificación de antecedentes antes de registrar al cliente.', 400, 'RIESGO_REQUERIDO')
  const { data, status } = temporal
    ? await apiClient.post<unknown>(`${rutaAltaTemporal}/${temporal.tramite}/confirmacion`, {
      cliente: payload, adjuntos: temporal.adjuntos,
      ...(temporal.respaldoTutor ? { respaldoTutor: temporal.respaldoTutor } : {}),
      ...(temporal.respaldosRepresentantes ? { respaldosRepresentantes: temporal.respaldosRepresentantes } : {}),
    })
    : await apiClient.post<unknown>(CLIENTES_ENDPOINTS.registrar, payload)
  const respuesta = clienteRegistradoSchema.safeParse(data)
  const mascara = payload.identificacion.length <= 4
    ? '*'.repeat(payload.identificacion.length)
    : '*'.repeat(payload.identificacion.length - 4) + payload.identificacion.slice(-4)
  if (status !== 201 || !respuesta.success || ![payload.identificacion, mascara].includes(respuesta.data.identificacion) || respuesta.data.tipoCliente !== payload.tipoCliente || respuesta.data.tipoDocumento !== payload.tipoDocumento) {
    throw new ApiError('No pudimos confirmar el registro. Busca la identificación en Consultar clientes antes de volver a enviarlo.', status, 'registro_sin_confirmar')
  }
  return respuesta.data
}

export async function reincorporarCliente(datos: RegistroClienteData | ClienteCreatePayload) {
  // La verificación de antecedentes viaja en la solicitud: se aprueba junto con la reincorporación
  const payload = 'cliente' in datos ? aClienteCreate(datos) : clienteCreateSchema.parse(datos)
  if (!payload.riesgo) throw new ApiError('Completa la verificación de antecedentes antes de solicitar la reincorporación.', 400, 'RIESGO_REQUERIDO')
  const { data, status } = await apiClient.post<unknown>(CLIENTES_ENDPOINTS.reincorporar, payload)
  if (status !== 202) {
    throw new ApiError('No pudimos leer la respuesta del servidor.', status, 'respuesta_invalida')
  }
  const respuesta = aceptadaSchema.safeParse(data)
  if (!respuesta.success) {
    throw new ApiError('No pudimos leer la respuesta del servidor.', status, 'respuesta_invalida')
  }
  return respuesta.data
}

export function errorRegistro(error: unknown) {
  if (error instanceof z.ZodError) return 'Revisa los campos del formulario: los datos no coinciden con el formato requerido. No se envió el registro.'
  const e = toApiError(error)
  const mensajes: Record<string, string> = {
    DOCUMENTO_DUPLICADO: 'La identificación ya existe o requiere revisión. Consulta antes de continuar.',
    VENCIMIENTO_REQUERIDO: 'Ingresa el vencimiento del documento.',
    CLIENTE_DUPLICADO: 'Ya existe un cliente con esa identificación. Búscalo en Consultar clientes.',
    CLIENTE_ELIMINADO: 'Esta persona fue cliente y está eliminada. Puedes solicitar su reincorporación.',
    CLIENTE_NO_ELIMINADO: 'El cliente no está eliminado; no se puede solicitar su reincorporación.',
    CLIENTE_NO_ENCONTRADO: 'No se encontró un cliente con esa identificación.',
    DATOS_NO_COINCIDEN: 'El tipo de cliente o de documento no coincide con el registrado.',
    REINCORPORACION_PENDIENTE: 'Ya existe una solicitud de reincorporación pendiente para este cliente.',
    DOCUMENTO_INVALIDO: 'El backend rechazó el documento. Revisa la identificación del primer paso.',
    FECHA_NACIMIENTO_INVALIDA: 'La fecha de nacimiento debe ser anterior a hoy.',
    MENOR_SIN_TUTOR: 'Selecciona al tutor y registra su respaldo en Datos del cliente.',
    RELACIONADO_INVALIDO: 'El tutor debe ser una persona natural, adulta y activa.',
    TUTOR_NO_APLICA: 'Revisa la fecha de nacimiento. El vínculo de tutor se registra para menores.',
    CONSENTIMIENTO_REQUERIDO: 'Confirma el consentimiento para registrar al cliente.',
    CATALOGO_INVALIDO: 'Algún país, ciudad o actividad no es válido. Revisa las selecciones del formulario.',
  }
  if (e.status === 403) return 'No tienes permiso para registrar clientes. Se requiere ASESOR o ADMIN y un usuario interno activo.'
  if (e.status === null || e.status >= 500) return 'No pudimos confirmar si el registro se guardó. Consulta la identificación antes de reenviar; tus datos siguen en el formulario.'
  return mensajes[e.code] ?? e.message
}
