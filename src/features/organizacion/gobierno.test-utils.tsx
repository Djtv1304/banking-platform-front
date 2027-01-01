import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'

import { TIPOS_COMITE } from '@/features/organizacion/api/comites.contract'
import { CARGOS } from '@/features/organizacion/api/gobierno.contract'
import { TranslationScope } from '@/shared/i18n/translation-scope'

/*
 * Pruebas sin DOM de las pantallas de gobierno: `valores` simula lo escrito en el formulario, `enviar` es el envío del
 * último diálogo pintado y `rechazo` guarda el error de la última escritura para volver a pintar el diálogo con él.
 * Solo se importa desde pruebas; cada una declara sus vi.mock con estos simulados.
 */
export const prueba = { roles: ['ADMIN'], valores: {} as Record<string, unknown>, enviar: null as null | (() => Promise<void>), rechazo: null as unknown }
export const reiniciar = () => Object.assign(prueba, { roles: ['ADMIN'], valores: {}, enviar: null, rechazo: null })

export const simularSesion = async (original: () => Promise<object>) => ({
  ...(await original()),
  useAuthStore: (selector: (s: { user: { roles: string[] } }) => unknown) => selector({ user: prueba }),
})

export async function simularDialogo(original: () => Promise<object>) {
  const Caja = ({ children }: { children?: ReactNode }) => <div>{children}</div>
  return { ...(await original()), Dialog: Caja, DialogContent: Caja, DialogHeader: Caja, DialogFooter: Caja, DialogTitle: Caja, DialogDescription: Caja }
}

export async function simularFormulario(original: () => Promise<typeof import('react-hook-form')>) {
  const real = await original()
  return {
    ...real,
    useForm: (opciones: { defaultValues: object }) => {
      const form = real.useForm({ ...opciones, defaultValues: { ...opciones.defaultValues, ...prueba.valores } })
      const handleSubmit: typeof form.handleSubmit = (...args) => {
        const envio = form.handleSubmit(...args)
        prueba.enviar = async () => { await envio() }
        return envio
      }
      return { ...form, handleSubmit }
    },
  }
}

export const simularEscritura = async (original: () => Promise<object>) => ({
  ...(await original()),
  useEscrituraGobierno: (escribir: (v: unknown) => Promise<unknown>) => ({
    isPending: false,
    error: prueba.rechazo,
    mutate: (v: unknown, { onSuccess, onError }: { onSuccess: (r: unknown, v: unknown) => void; onError?: (e: unknown) => void }) =>
      escribir(v).then((r) => onSuccess(r, v), (e: unknown) => { prueba.rechazo = e; onError?.(e) }),
  }),
})

export function pintarCon(nodo: ReactNode, preparar: (c: QueryClient) => void, idioma: 'es' | 'en') {
  const client = new QueryClient()
  // Las altas no se guardan sin las preguntas cargadas: por defecto, ninguna
  for (const cargo of CARGOS) client.setQueryData(['organizacion', 'impedimentos', cargo, ''], [])
  for (const tipo of TIPOS_COMITE) client.setQueryData(['organizacion', 'impedimentos', '', tipo], [])
  preparar(client)
  const html = renderToStaticMarkup(<TranslationScope.Provider value={idioma}><QueryClientProvider client={client}>{nodo}</QueryClientProvider></TranslationScope.Provider>)
  client.clear()
  return html
}
