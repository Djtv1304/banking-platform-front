import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactNode } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { TranslationScope } from '@/shared/i18n/translation-scope'
import { VerificacionesCierre } from '@/features/contabilidad/components/VerificacionesCierre'
import type { PasoCierre } from '@/features/contabilidad/api/cierre-diario.contract'

vi.mock('@/shared/ui', () => ({
  InsigniaEstado: ({ tono, children }: { tono: string; children: ReactNode }) => <span data-tono={tono}>{children}</span>,
}))

describe('VerificacionesCierre', () => {
  it('localiza los tres estados y mantiene el nombre y detalle del contrato', () => {
    const estados = ['OK', 'FALLIDO', 'NO_DISPONIBLE'] as const
    const pasos: PasoCierre[] = estados.map((estado, i) => ({
      codigo: String(i), estado, nombre: 'Correcto', detalle: 'Bloquea', cantidad: null,
    }))
    const html = (language: 'es' | 'en') => renderToStaticMarkup(
      <TranslationScope.Provider value={language}><VerificacionesCierre pasos={pasos} /></TranslationScope.Provider>,
    )
    const es = html('es')
    expect(es).toContain('>No disponible<')
    expect(es.match(/>Correcto</g)).toHaveLength(4)
    expect(es.match(/>Bloquea</g)).toHaveLength(4)
    const en = html('en')
    expect(en).toContain('data-tono="exito">Correct<')
    expect(en).toContain('data-tono="peligro">Blocking<')
    expect(en).toContain('data-tono="neutro">Not available<')
    expect(en.match(/>Correcto</g)).toHaveLength(3)
    expect(en.match(/>Bloquea</g)).toHaveLength(3)
  })
})
