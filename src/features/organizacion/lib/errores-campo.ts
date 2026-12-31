import type { ApiError } from '@/shared/api'

/* Qué campo rechazó el servidor y por qué. Su texto viene en inglés de la validación: se sustituye por la regla. */
const CAMPOS: Record<string, readonly [etiqueta: string, regla?: string]> = {
  codigoBoveda: ['Código', 'Usa de 1 a 10 caracteres: letras sin tilde, números, guion (-) o guion bajo (_).'],
  limiteMinimo: ['Límite mínimo (USD)', 'Usa un monto positivo con hasta 2 decimales.'],
  limiteMaximo: ['Límite máximo (USD)', 'Usa un monto positivo con hasta 2 decimales.'],
  idBovedaSuperior: ['Bóveda superior'],
  tipoBoveda: ['Tipo de bóveda'],
  codigo: ['Código', 'Usa solo letras sin tilde, números y guiones, sin pasar del máximo.'],
  nombre: ['Nombre'],
  motivo: ['Motivo', 'Escribe el motivo en una sola línea, con 300 caracteres como máximo.'],
  tipoAgencia: ['Tipo'],
  idCiudad: ['Ciudad'],
  telefono: ['Teléfono'],
  direccion: ['Dirección'],
  codigoSeps: ['Código SEPS'],
  responsable: ['Responsable'],
  resolucionApertura: ['Resolución del Consejo (apertura)'],
  resolucionCierre: ['Resolución del Consejo (cierre)'],
  permisoFuncionamiento: ['Permiso de funcionamiento'],
  fechaCierre: ['Fecha de cierre'],
  idAgenciaDestino: ['Oficina de destino'],
  desde: ['Desde'],
  hasta: ['Hasta'],
  segmento: ['Segmento'],
  codigoTransaccion: ['Transacción'],
  vigenteDesde: ['Rige desde'],
  idCliente: ['Cliente'],
  atribuciones: ['Atribuciones'],
  principalesEstatuto: ['Principales según el estatuto'],
  aniosPeriodo: ['Años del período'],
  fechaEleccion: ['Fecha de elección'],
  fechaRegistro: ['Fecha de registro'],
  fechaFin: ['Fin de período'],
  fechaCese: ['Fecha de cese'],
  referenciaActa: ['Acta de elección'],
  referenciaResolucion: ['Resolución'],
  dignidad: ['Puesto'],
  fechaCapacitacion: ['Fecha de capacitación'],
  detalle: ['Detalle'],
  incompatibles: ['Cargos incompatibles (opcional)'],
  funcion: ['Función'],
  calidad: ['Calidad'],
  puesto: ['Puesto (opcional)'],
  idUsuario: ['Personal'],
  idTitular: ['Suplente o delegado de'],
  antiguedadMinimaAnios: ['Antigüedad mínima del estatuto (años)'],
  fecha: ['Fecha del documento'],
  horas: ['Horas de capacitación'],
  grado: ['Grado'],
  referenciaAutorizacion: ['Resolución que lo autoriza (opcional)'],
}

/** null si el error no señala campos */
export function detalleCampos({ code, fields }: Pick<ApiError, 'code' | 'fields'>, traducir: (s: string) => string) {
  if (code !== 'DATOS_INVALIDOS' || fields.length === 0) return null
  const detalles = fields.map(({ field, message }) => {
    // Una regla entre varios campos llega sin campo y ya redactada en español
    if (message.startsWith('Value error, ')) return traducir(message.slice('Value error, '.length))
    const [etiqueta, regla = 'El valor no es válido.'] = Object.hasOwn(CAMPOS, field) ? CAMPOS[field] : [field]
    return `${traducir(etiqueta)}: ${traducir(regla)}`
  })
  return `${traducir('Revisa los datos.')} ${detalles.join(' ')}`
}

/** Las mismas reglas que valida el servidor; un campo vacío lo señala el navegador */
export function erroresBoveda(codigo: string, minimo: string, maximo: string) {
  const texto = codigo.trim()
  const monto = (valor: string) => valor === '' || /^[0-9]{1,16}([.,][0-9]{1,2})?$/.test(valor) ? null : 'Usa un monto positivo con hasta 2 decimales.' as const
  const numero = (valor: string) => Number(valor.replace(',', '.'))
  const invertidos = minimo !== '' && maximo !== '' && !monto(minimo) && !monto(maximo) && numero(minimo) >= numero(maximo)
  return {
    codigo: texto.length > 10 ? 'El código admite como máximo 10 caracteres.' as const
      : texto !== '' && !/^[A-Za-z0-9_-]+$/.test(texto) ? 'El código solo admite letras sin tilde, números, guion (-) y guion bajo (_).' as const : null,
    minimo: monto(minimo),
    maximo: monto(maximo) ?? (invertidos ? 'El límite mínimo debe ser menor al máximo.' as const : null),
  }
}
