import { z } from 'zod'

import { MENSAJE_CORREO, MENSAJE_NOMBRE, MENSAJE_RAZON_SOCIAL, esCorreo, esNombre, esRazonSocial } from '@/shared/lib/validaciones'

import { CELULAR_PREFIJO } from '@/features/clientes/lib/celular'
import { esCedulaValida, esRucValido } from '@/features/clientes/lib/identificacion'

/*
 * Registro de cliente en 3 pasos, un esquema por paso. Cada salida usa los nombres de columna
 * de las tablas Cliente y Direcciones (camelCase). Los campos que asigna el backend
 * (IdCliente, Estado, FechaRegistro, FechaConsentimiento, CreadoPor) no se piden aquí.
 */

// ─── Opciones ────────────────────────────────────────────────────────────────

// Valores internos de UI; el adaptador de CLI-02 los convierte al contrato del backend.
export const TIPOS_CLIENTE = [
  { value: 'NATURAL', label: 'Persona natural', documento: 'Cédula o pasaporte' },
  { value: 'JURIDICO', label: 'Persona jurídica', documento: 'RUC' },
] as const
export type TipoCliente = (typeof TIPOS_CLIENTE)[number]['value']

export const DOCUMENTOS_NATURAL = [
  { value: 'CEDULA', label: 'Cédula' },
  { value: 'PASAPORTE', label: 'Pasaporte' },
] as const

// CLI-02 admite M y F.
export const GENEROS = [
  { value: 'M', label: 'Masculino' },
  { value: 'F', label: 'Femenino' },
] as const

// El adaptador de CLI-02 convierte estas claves a los valores literales del backend.
export const ESTADOS_CIVILES = [
  { value: 'SOLTERO', label: 'Soltero/a' },
  { value: 'CASADO', label: 'Casado/a' },
  { value: 'UNION_HECHO', label: 'Unión de hecho' },
  { value: 'DIVORCIADO', label: 'Divorciado/a' },
  { value: 'VIUDO', label: 'Viudo/a' },
] as const

// Tipos de CLI-02/CLI-10; el adaptador convierte las claves internas.
export const TIPOS_DIRECCION = [
  { value: 'DOMICILIO', label: 'Domicilio' },
  { value: 'TRABAJO', label: 'Trabajo' },
  { value: 'CORRESPONDENCIA', label: 'Correspondencia' },
  { value: 'OTRA', label: 'Otra' },
] as const

// ─── Utilidades ──────────────────────────────────────────────────────────────

const EDAD_MAXIMA = 120

function esFechaNacimientoValida(valor: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false
  const [anio, mes, dia] = valor.split('-').map(Number)
  const fecha = new Date(`${valor}T00:00:00`)
  if (Number.isNaN(fecha.getTime()) || fecha.getFullYear() !== anio || fecha.getMonth() + 1 !== mes || fecha.getDate() !== dia) return false
  const hoy = new Date()
  hoy.setHours(0, 0, 0, 0)
  const limite = new Date(hoy)
  limite.setFullYear(limite.getFullYear() - EDAD_MAXIMA)
  return fecha < hoy && fecha >= limite
}

/** '' → null, para columnas opcionales */
const vacioANull = (valor: string) => valor || null

const texto = (max: number, mensajeMax: string) => z.string().trim().max(max, mensajeMax)

// ─── Paso 1: datos del cliente ───────────────────────────────────────────────

export const datosClienteSchema = z
  .object({
    tipoCliente: z.enum(['NATURAL', 'JURIDICO'], { error: 'Selecciona el tipo de cliente' }),
    tipoDocumento: z.string().min(1, 'Selecciona el documento'),
    identificacion: z.string().trim().max(20, 'El número de documento no puede superar 20 caracteres'),
    codigoPaisEmision: z.string().optional(),
    fechaVencimiento: z.string().optional(),
    // Persona natural
    nombres: texto(250, 'Los nombres no pueden superar 250 caracteres'),
    apellidos: texto(250, 'Los apellidos no pueden superar 250 caracteres'),
    fechaNacimiento: z.string(),
    genero: z.string(),
    estadoCivil: z.string(),
    codigoPaisNacionalidad: z.string(),
    // Persona jurídica
    razonSocial: texto(250, 'La razón social no puede superar 250 caracteres'),
    nombreComercial: texto(250, 'El nombre comercial no puede superar 250 caracteres'),
    // Contacto
    telefonoCelular: z.string().regex(/^9\d{8}$/, 'Ingresa 9 dígitos que empiecen con 9, sin el 0 inicial, por ejemplo 99 123 4567'),
    telefonoConvencional: z
      .string()
      .regex(/^(0[2-7]\d{7})?$/, 'Ingresa un teléfono válido: 0, código de provincia y 7 dígitos'),
    usaCorreoTutor: z.boolean().optional(),
    email: z.string().trim().toLowerCase(),
  })
  .superRefine(
    (datos, ctx) => {
      const error = (path: keyof typeof datos, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })

      if (!datos.usaCorreoTutor || datos.tipoCliente === 'JURIDICO') {
        if (!datos.email) error('email', 'Ingresa el correo electrónico')
        else if (datos.email.length > 150) error('email', 'El correo no puede superar 150 caracteres')
        else if (!esCorreo(datos.email)) error('email', MENSAJE_CORREO)
      }

      if (datos.tipoCliente === 'JURIDICO') {
        if (!esRucValido(datos.identificacion)) error('identificacion', 'Ingresa un RUC válido de 13 dígitos')
        if (!datos.razonSocial) error('razonSocial', 'Ingresa la razón social')
        else if (!esRazonSocial(datos.razonSocial)) error('razonSocial', MENSAJE_RAZON_SOCIAL)
        if (datos.nombreComercial && !esRazonSocial(datos.nombreComercial)) error('nombreComercial', MENSAJE_RAZON_SOCIAL)
        return
      }

      if (['PAS', 'PASAPORTE'].includes(datos.tipoDocumento) && !/^[A-Za-z0-9]{5,20}$/.test(datos.identificacion))
        error('identificacion', 'Ingresa un pasaporte de 5 a 20 letras o dígitos, sin espacios ni símbolos')
      if (!datos.identificacion) error('identificacion', 'Ingresa el número de documento')
      if (['CEDULA', 'CED'].includes(datos.tipoDocumento) && !esCedulaValida(datos.identificacion))
        error('identificacion', 'Ingresa una cédula válida de 10 dígitos')
      for (const campo of ['nombres', 'apellidos'] as const) {
        if (!datos[campo]) error(campo, `Ingresa los ${campo}`)
        else if (!esNombre(datos[campo])) error(campo, MENSAJE_NOMBRE)
      }
      if (!datos.fechaNacimiento) error('fechaNacimiento', 'Ingresa la fecha de nacimiento')
      else if (!esFechaNacimientoValida(datos.fechaNacimiento))
        error('fechaNacimiento', 'Ingresa una fecha de nacimiento válida')
      if (!datos.genero) error('genero', 'Selecciona el género')
      if (!datos.estadoCivil) error('estadoCivil', 'Selecciona el estado civil')
      if (!datos.codigoPaisNacionalidad) error('codigoPaisNacionalidad', 'Selecciona la nacionalidad')
    },
    // Las reglas por tipo se evalúan aunque haya errores en el contacto
    { when: ({ issues }) => !issues.some(({ path }) => path?.[0] === 'tipoCliente') },
  )
  .transform(({ tipoCliente, telefonoCelular, telefonoConvencional, ...datos }) => {
    const natural = tipoCliente === 'NATURAL'
    return {
      tipoCliente,
      tipoDocumento: natural ? datos.tipoDocumento : 'RUC',
      identificacion: datos.identificacion,
      ...(datos.codigoPaisEmision ? { codigoPaisEmision: datos.codigoPaisEmision } : {}),
      ...(datos.fechaVencimiento ? { fechaVencimiento: datos.fechaVencimiento } : {}),
      razonSocial: natural ? null : datos.razonSocial,
      nombreComercial: natural ? null : vacioANull(datos.nombreComercial),
      nombres: natural ? datos.nombres : null,
      apellidos: natural ? datos.apellidos : null,
      fechaNacimiento: natural ? datos.fechaNacimiento : null,
      genero: natural ? datos.genero : null,
      estadoCivil: natural ? datos.estadoCivil : null,
      codigoPaisNacionalidad: natural ? datos.codigoPaisNacionalidad : null,
      telefonoCelular: `${CELULAR_PREFIJO}${telefonoCelular}`,
      telefonoConvencional: vacioANull(telefonoConvencional),
      email: datos.usaCorreoTutor ? null : datos.email,
    }
  })

export type DatosClienteInput = z.input<typeof datosClienteSchema>
export type DatosClienteData = z.output<typeof datosClienteSchema>

export const DATOS_CLIENTE_VACIOS: DatosClienteInput = {
  tipoCliente: 'NATURAL',
  tipoDocumento: 'CEDULA',
  identificacion: '',
  codigoPaisEmision: '',
  fechaVencimiento: '',
  nombres: '',
  apellidos: '',
  fechaNacimiento: '',
  genero: '',
  estadoCivil: '',
  codigoPaisNacionalidad: 'ECU',
  razonSocial: '',
  nombreComercial: '',
  telefonoCelular: '',
  telefonoConvencional: '',
  email: '',
  usaCorreoTutor: false,
}

// ─── Paso 2: direcciones ─────────────────────────────────────────────────────

const direccionSchema = z
  .object({
    tipoDireccion: z.string().min(1, 'Selecciona el tipo de dirección'),
    // codigoPais y provincia solo filtran el selector de ciudad; a la tabla va idCiudad
    codigoPais: z.string().min(1, 'Selecciona el país'),
    provincia: z.string().min(1, 'Selecciona la provincia'),
    idCiudad: z.string().min(1, 'Selecciona la ciudad'),
    sector: texto(50, 'El sector no puede superar 50 caracteres'),
    calleDireccion: texto(250, 'La dirección no puede superar 250 caracteres').min(1, 'Ingresa la calle y número'),
    referenciaUbicacion: texto(250, 'La referencia no puede superar 250 caracteres').min(1, 'Ingresa una referencia'),
    codigoPostal: z.string().trim().regex(/^(\d{6})?$/, 'El código postal tiene 6 dígitos'),
    esPrincipal: z.boolean(),
  })
  .transform((direccion) => ({
    tipoDireccion: direccion.tipoDireccion,
    codigoPais: direccion.codigoPais,
    idCiudad: Number(direccion.idCiudad),
    sector: vacioANull(direccion.sector),
    calleDireccion: direccion.calleDireccion,
    referenciaUbicacion: direccion.referenciaUbicacion,
    codigoPostal: vacioANull(direccion.codigoPostal),
    esPrincipal: direccion.esPrincipal,
  }))

export const direccionesSchema = z.object({
  direcciones: z
    .array(direccionSchema)
    .min(1, 'Agrega al menos una dirección')
    .max(1, 'El registro inicial admite solo la dirección principal. Las adicionales se gestionan después.')
    .refine((direcciones) => direcciones.filter((d) => d.esPrincipal).length === 1, 'Marca una dirección como principal'),
})

export type DireccionesInput = z.input<typeof direccionesSchema>
export type DireccionesData = z.output<typeof direccionesSchema>
export type DireccionInput = DireccionesInput['direcciones'][number]

export const nuevaDireccion = (esPrincipal: boolean): DireccionInput => ({
  tipoDireccion: esPrincipal ? 'DOMICILIO' : '',
  codigoPais: 'ECU',
  provincia: '',
  idCiudad: '',
  sector: '',
  calleDireccion: '',
  referenciaUbicacion: '',
  codigoPostal: '',
  esPrincipal,
})

export const DIRECCIONES_VACIAS: DireccionesInput = { direcciones: [nuevaDireccion(true)] }

// ─── Paso 3: actividad económica y consentimiento ────────────────────────────

export const actividadSchema = z.object({
  idActividadEconomica: z.string().min(1, 'Selecciona la actividad económica').transform(Number),
  consentimientoDatos: z.boolean().refine(Boolean, 'Se requiere el consentimiento para el tratamiento de datos'),
})

export type ActividadInput = z.input<typeof actividadSchema>
export type ActividadData = z.output<typeof actividadSchema>

export const ACTIVIDAD_VACIA: ActividadInput = { idActividadEconomica: '', consentimientoDatos: false }

// ─── Solicitud completa ──────────────────────────────────────────────────────

export interface RegistroClienteData {
  empresa?: import('@/features/clientes/components/ConsentimientoEmpresa').AltaEmpresa
  cliente: DatosClienteData & ActividadData
  direcciones: DireccionesData['direcciones']
  tutor?: import('@/features/clientes/api/tutores').AltaTutor
  /** E5-06: verificación de antecedentes del alta; la reincorporación no la envía */
  riesgo?: import('@/features/clientes/api/riesgo').RiesgoCreate
}
