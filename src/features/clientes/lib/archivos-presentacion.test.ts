import { describe, expect, it } from 'vitest'

import { ApiError } from '@/shared/api'
import { mensajeErrorArchivo, nombreEstadoAnalisis } from '@/features/clientes/lib/archivos-presentacion'
import { translate } from '@/shared/i18n/catalog'

describe('presentación de archivos del cliente', () => {
  it('localiza el mismo error por código en ambos idiomas', () => {
    const error = new ApiError('Texto externo', 503, 'ALMACENAMIENTO_NO_DISPONIBLE')
    expect(mensajeErrorArchivo(error, (mensaje) => translate('es', mensaje))).toBe('No se pudo abrir el archivo en este momento. Inténtalo más tarde.')
    expect(mensajeErrorArchivo(error, (mensaje) => translate('en', mensaje))).toBe('The file could not be opened right now. Try again later.')
  })

  it('conserva mensajes externos aunque coincidan con una clave del catálogo', () => {
    const error = new ApiError('Activo', 400, 'EXTERNO')
    expect(mensajeErrorArchivo(error, (mensaje) => translate('en', mensaje))).toBe('Activo')
  })

  it('usa un texto localizado para errores sin respuesta de la API', () => {
    expect(mensajeErrorArchivo(new Error(), (mensaje) => translate('en', mensaje))).toBe(
      'Something went wrong with the files. Try again.',
    )
  })

  it('traduce los estados visibles conocidos y conserva estados externos', () => {
    const ingles = (message: Parameters<typeof translate>[1]) => translate('en', message)
    expect(nombreEstadoAnalisis('Pendiente', ingles)).toBe('Pending')
    expect(nombreEstadoAnalisis('Rechazado', ingles)).toBe('Rejected')
    expect(nombreEstadoAnalisis('Activo', ingles)).toBe('Activo')
  })
})

it('explica que solo la agencia de registro sube archivos', () => {
  const rechazo = new ApiError({ status: 404, code: 'CLIENTE_NO_ENCONTRADO', message: 'No se encontró el cliente.' })
  expect(mensajeErrorArchivo(rechazo, (mensaje) => translate('es', mensaje))).toContain('subir o reemplazar')
  expect(mensajeErrorArchivo(rechazo, (mensaje) => translate('en', mensaje))).toContain('upload or replace')
})
