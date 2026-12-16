import type { FullConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'

export default async function iniciarPreview(config: FullConfig) {
  const url = new URL(config.projects[0].use.baseURL!)
  const servidor = await preview({
    root: fileURLToPath(new URL('..', import.meta.url)),
    preview: { host: url.hostname, port: Number(url.port), strictPort: true },
    logLevel: 'error',
  })
  return () => servidor.close()
}
