import type { ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'

import { queryClient } from '@/app/providers/query-client'
import { LimiteDeError } from '@/app/router/pantallas'
import { TemaInstitucional } from '@/features/parametros'

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <LimiteDeError>
        <TemaInstitucional />
        {children}
      </LimiteDeError>
      {import.meta.env.DEV && <ReactQueryDevtools buttonPosition="bottom-left" />}
    </QueryClientProvider>
  )
}
