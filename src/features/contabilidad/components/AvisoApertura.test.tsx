import type { ComponentProps, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AvisoApertura } from '@/features/contabilidad/components/AvisoApertura'

const estado = vi.hoisted(() => ({
  roles: ['CONTADOR'] as string[],
  sinFuncion: [] as string[],
  data: undefined as { requerida: boolean } | undefined,
}))

vi.mock('@/features/auth', () => ({
  hasAnyRole: (roles: string[], permitidos: readonly string[]) => roles.some(rol => permitidos.includes(rol)),
  useAuthStore: (selector: (s: { user: { roles: string[] } }) => unknown) => selector({ user: { roles: estado.roles } }),
  usePuedeFuncion: (funcion: string, anterior: boolean) => anterior && !estado.sinFuncion.includes(funcion),
}))

vi.mock('@/features/contabilidad/hooks/useApertura', () => ({
  useEstadoApertura: () => ({ data: estado.data }),
  useConfirmarInicio: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock('@/shared/ui', () => ({
  Aviso: ({ tono = 'info', children }: { tono?: string; children: ReactNode }) => <div data-tono={tono}>{children}</div>,
  Button: ({ children, asChild, ...props }: ComponentProps<'button'> & { asChild?: boolean; size?: string; variant?: string }) =>
    asChild ? <>{children}</> : <button {...props}>{children}</button>,
  DialogoConfirmacion: ({ titulo }: { titulo: string }) => <i data-dialogo={titulo} />,
}))

const html = () => renderToStaticMarkup(<MemoryRouter><AvisoApertura /></MemoryRouter>)

describe('AvisoApertura (E4-08)', () => {
  beforeEach(() => {
    estado.roles = ['CONTADOR']
    estado.sinFuncion = []
    estado.data = { requerida: true }
  })

  it('no aparece si la contabilidad ya tiene inicio o si la consulta no respondió', () => {
    estado.data = { requerida: false }
    expect(html()).toBe('')
    estado.data = undefined
    expect(html()).toBe('')
  })

  it('avisa y ofrece registrar la apertura o empezar desde cero', () => {
    const texto = html()
    expect(texto).toContain('Falta el asiento de apertura o confirmar el inicio desde cero.')
    expect(texto).toContain('href="/contabilidad/asientos/nuevo?tipo=APERTURA"')
    expect(texto).toContain('Empezar desde cero')
  })

  it('el AUDITOR o quien no tiene la función sólo ve el aviso', () => {
    estado.roles = ['AUDITOR']
    expect(html()).not.toContain('Empezar desde cero')
    estado.roles = ['ADMIN']
    estado.sinFuncion = ['contabilidad.asientos.registrar']
    const texto = html()
    expect(texto).toContain('Falta el asiento de apertura')
    expect(texto).not.toContain('Empezar desde cero')
  })
})
