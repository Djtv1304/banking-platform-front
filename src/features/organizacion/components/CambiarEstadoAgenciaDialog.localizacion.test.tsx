import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { ComponentProps } from 'react'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { CambiarEstadoAgenciaDialog } from '@/features/organizacion/components/CambiarEstadoAgenciaDialog'

vi.mock('@/features/organizacion/hooks/useAgenciasAdmin', () => ({ useCambiarEstadoAgencia: () => ({ isPending: false, isError: false, reset: vi.fn() }) }))
vi.mock('@/shared/ui', () => ({
  Dialog: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  DialogContent: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  DialogHeader: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  DialogTitle: ({ children }: ComponentProps<'div'>) => <h2>{children}</h2>,
  DialogDescription: ({ children }: ComponentProps<'div'>) => <p>{children}</p>,
  DialogFooter: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  Aviso: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  Button: ({ children }: ComponentProps<'button'>) => <button>{children}</button>,
  Input: (props: ComponentProps<'input'>) => <input {...props} />,
  Label: ({ children, ...props }: ComponentProps<'label'>) => <label {...props}>{children}</label>,
}))

describe('diálogo de estado de agencia', () => {
  it('localiza instrucciones y conserva código propio en ambos idiomas', () => {
    const render = (language: 'es' | 'en') => renderToStaticMarkup(<TranslationScope.Provider value={language}><CambiarEstadoAgenciaDialog cambio={{ agencia: { idAgencia: '7', codigo: 'Activo ñ' }, accion: 'eliminar' }} onCerrar={() => {}} onGuardado={() => {}} onRestaurarFoco={() => {}} /></TranslationScope.Provider>)
    expect(render('es')).toContain('Eliminar agencia Activo ñ')
    const en = render('en')
    expect(en).toContain('Delete branch Activo ñ')
    expect(en).toContain('Enter ELIMINAR to confirm')
  })
})
