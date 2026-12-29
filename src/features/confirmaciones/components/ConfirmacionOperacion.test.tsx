import type { ComponentProps, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Language } from '@/shared/i18n/language-store'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import type { DialogoConfirmacionProps } from '@/shared/ui'

// Entorno sin DOM: los botones y los diálogos exponen sus manejadores. El foco real lo cubre el navegador.
const h = vi.hoisted(() => ({ botones: new Map<string, () => void>(), dialogos: new Map<string, DialogoConfirmacionProps>() }))

vi.mock('@/shared/theme', () => ({ useThemeStore: vi.fn() }))
vi.mock('@/shared/ui', async (importOriginal) => {
  const texto = (n: ReactNode): string => Array.isArray(n) ? n.map(texto).join('') : typeof n === 'string' ? n : ''
  return {
    ...(await importOriginal<typeof import('@/shared/ui')>()),
    Button: ({ children, disabled, onClick }: ComponentProps<'button'>) => {
      h.botones.set(texto(children), onClick as never)
      return <button disabled={disabled}>{children}</button>
    },
    DialogoConfirmacion: (props: DialogoConfirmacionProps) => {
      h.dialogos.set(props.titulo, props)
      return null
    },
  }
})

import { ConfirmacionOperacion, type ConfirmacionOperacionProps } from '@/features/confirmaciones'

const operacion = { referencia: 'OPI-00000012', monto: 1250.5, comision: 0.5, destino: 'A*** P***', fechaHora: '2026-12-29T10:15:00-05:00', vence: '2026-12-30T11:45:00-05:00' }
const alConfirmar = vi.fn()
const alRechazar = vi.fn()

function html(props: ConfirmacionOperacionProps, idioma: Language = 'es') {
  h.botones.clear()
  h.dialogos.clear()
  return renderToStaticMarkup(<TranslationScope.Provider value={idioma}><ConfirmacionOperacion {...props} /></TranslationScope.Provider>)
}
const botones = () => [...h.botones.keys()]

beforeEach(() => vi.clearAllMocks())

describe('respuesta del cliente a una operación inusual', () => {
  it('pendiente: muestra los datos, el plazo, el aviso de la clave y las dos respuestas iguales', () => {
    const salida = html({ estado: 'pendiente', operacion, alConfirmar, alRechazar })
    for (const dato of ['OPI-00000012', '$1.250,50', '$0,50', '$1.251,00', 'A*** P***', '29 dic 2026, 10:15', '30 dic 2026, 11:45', 'Pendiente']) expect(salida).toContain(dato)
    expect(salida).toContain('La entidad nunca te pide tu clave')
    expect(salida).toContain('aria-live="polite"')
    expect(botones()).toEqual(['Rechazar', 'Confirmar'])
    expect(salida).not.toContain('<input')
  })

  it.each([
    ['confirmar', '¿Confirmar esta operación?', alConfirmar, alRechazar],
    ['rechazar', '¿Rechazar esta operación?', alRechazar, alConfirmar],
  ])('%s pide confirmación y la doble pulsación envía una sola vez', (_, titulo, accion, otra) => {
    html({ estado: 'pendiente', operacion, alConfirmar, alRechazar })
    h.botones.get('Confirmar')?.()
    h.botones.get('Rechazar')?.()
    expect(alConfirmar).not.toHaveBeenCalled()
    expect(alRechazar).not.toHaveBeenCalled()
    void h.dialogos.get(titulo)?.onConfirmar()
    void h.dialogos.get(titulo)?.onConfirmar()
    expect(accion).toHaveBeenCalledTimes(1)
    expect(otra).not.toHaveBeenCalled()
  })

  it('la confirmación dice la comisión, y sin comisión no la menciona', () => {
    html({ estado: 'pendiente', operacion, alConfirmar, alRechazar })
    expect(h.dialogos.get('¿Confirmar esta operación?')?.descripcion).toContain('más $0,50 de comisión')
    expect(html({ estado: 'pendiente', operacion: { ...operacion, comision: 0 }, alConfirmar, alRechazar })).not.toMatch(/Comisión|Total a debitar/)
    expect(h.dialogos.get('¿Confirmar esta operación?')?.descripcion).not.toContain('comisión')
  })

  it('enviando: bloquea las dos respuestas', () => {
    const salida = html({ estado: 'enviando', operacion, alConfirmar, alRechazar })
    expect(salida).toContain('Enviando tu respuesta…')
    expect(salida).toContain('aria-busy="true"')
    expect(salida.match(/<button disabled/g)).toHaveLength(2)
  })

  it.each([
    ['confirmada', 'Operación confirmada'],
    ['rechazada', 'Operación detenida'],
    ['resuelta', 'Esta operación ya fue resuelta'],
    ['vencida', 'El plazo para responder terminó'],
    ['no-completada', 'La operación no se pudo completar'],
  ] as const)('%s: lo dice y no admite otra respuesta', (estado, titulo) => {
    const salida = html({ estado, operacion })
    expect(salida).toContain(titulo)
    expect(salida).toContain('OPI-00000012')
    expect(salida).not.toMatch(/Puedes responder hasta|Total a debitar/)
    expect(botones()).toEqual([])
    expect(h.dialogos.size).toBe(0)
  })

  it('no encontrada: sin datos ni pistas de que exista', () => {
    const salida = html({ estado: 'no-encontrada' })
    expect(salida).toContain('No encontramos esta operación')
    expect(salida).not.toMatch(/OPI-|\$|otro cliente|<dl|<button/)
  })

  it('cargando y error con reintento', () => {
    expect(html({ estado: 'cargando' })).toContain('Buscando la operación…')
    expect(botones()).toEqual([])
    const alReintentar = vi.fn()
    expect(html({ estado: 'error', alReintentar })).toContain('No pudimos comunicarnos con la entidad')
    h.botones.get('Reintentar')?.()
    expect(alReintentar).toHaveBeenCalledTimes(1)
  })

  it('se lee en inglés', () => {
    const salida = html({ estado: 'rechazada', operacion }, 'en')
    expect(salida).toContain('Operation stopped')
    expect(salida).toContain('$1,250.50')
  })
})
