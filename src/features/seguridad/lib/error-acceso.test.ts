import { expect, it } from 'vitest'
import { errorAcceso } from '@/features/seguridad/lib/error-acceso'
import { translate } from '@/shared/i18n/catalog'

it('localiza por código los errores propios y conserva mensajes externos', () => {
  const t = (mensaje: Parameters<typeof translate>[1]) => translate('en', mensaje)
  expect(errorAcceso({ code: 'resultado_no_confirmado', message: 'interno' }, t)).toContain('could not confirm')
  expect(errorAcceso({ code: 'network_error', message: 'interno' }, t)).not.toContain('interno')
  expect(errorAcceso({ code: 'custom', message: 'Guardar' }, t)).toBe('Guardar')
})
