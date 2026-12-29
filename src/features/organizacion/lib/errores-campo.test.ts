import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/shared/api'
import { mensajeErrorAgenciaLocalizado } from '@/features/organizacion/lib/agencia-form'
import { detalleCampos, erroresBoveda } from '@/features/organizacion/lib/errores-campo'
import { Aviso } from '@/shared/ui/aviso'

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))

const igual = (texto: string) => texto

describe('errores de campo del servidor', () => {
  it('nombra el campo y la regla', () => {
    const error = new ApiError('x', 400, 'DATOS_INVALIDOS', [{ field: 'codigoBoveda', message: 'String should have at most 10 characters' }])
    expect(mensajeErrorAgenciaLocalizado(error, igual)).toBe('Revisa los datos. Código: Usa de 1 a 10 caracteres: letras sin tilde, números, guion (-) o guion bajo (_).')
  })

  it('usa la regla escrita por el servidor cuando abarca varios campos', () => {
    const error = new ApiError('x', 400, 'DATOS_INVALIDOS', [{ field: 'body', message: 'Value error, El límite mínimo debe ser menor al máximo.' }])
    expect(detalleCampos(error, igual)).toBe('Revisa los datos. El límite mínimo debe ser menor al máximo.')
  })

  it('explica la oficina ajena', () => {
    const error = new ApiError('La solicitud no esta disponible.', 404, 'SOLICITUD_NO_ENCONTRADA')
    expect(mensajeErrorAgenciaLocalizado(error, igual)).toContain('Tu usuario no tiene acceso a esta oficina')
  })
})

describe('formulario de bóveda', () => {
  it('dice qué está mal en el código y admite guiones', () => {
    expect(erroresBoveda('ABCDEFGHIJK', '', '').codigo).toContain('como máximo 10')
    expect(erroresBoveda('BOV 1', '', '').codigo).toContain('solo admite')
    expect(erroresBoveda('BOV-1_A', '10', '20,5')).toEqual({ codigo: null, minimo: null, maximo: null })
    expect(erroresBoveda('B', '20', '20').maximo).toContain('menor al máximo')
  })
})

describe('aviso de error', () => {
  it('muestra el código de soporte con su botón de copiar', () => {
    const error = new ApiError('x', 500, 'ERROR', [], 'abc-123')
    const salida = renderToStaticMarkup(createElement(Aviso, { tono: 'error', error, children: 'Falló' }))
    expect(salida).toContain('abc-123')
    expect(salida).toContain('Copiar')
  })
})
