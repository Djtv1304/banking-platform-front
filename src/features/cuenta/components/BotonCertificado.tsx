import { useMutation } from '@tanstack/react-query'

import { usePuedeFuncion, useAuthStore } from '@/features/auth'
import { emitirCopiaCertificado } from '@/features/cuenta/api/certificados.api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { mostrarPdf } from '@/shared/lib'
import { Button, ErrorApi } from '@/shared/ui'

const ROLES_COPIA = ['CAJERO', 'ASESOR', 'SUPERVISOR', 'ADMIN']

/** GOB-I02 · Abre el certificado de un aporte para imprimirlo y entregarlo al cliente */
export function BotonCertificado({ idCuenta, idCertificado, numero, compacto = false }: {
  idCuenta: number
  idCertificado: number
  numero: string
  compacto?: boolean
}) {
  const t = useTranslate()
  const roles = useAuthStore((s) => s.user?.roles)
  const puede = usePuedeFuncion('cuentas.certificados.entregar', roles?.some((rol) => ROLES_COPIA.includes(rol)) ?? false)
  const abrir = useMutation({
    mutationFn: async (pestana: Window | null) => {
      try {
        mostrarPdf(await emitirCopiaCertificado(idCuenta, idCertificado), pestana, `certificado-${numero}.pdf`)
      } catch (error) {
        pestana?.close()
        throw error
      }
    },
  })
  if (!puede) return null
  return (
    <div className="grid justify-items-start gap-1">
      {/* La pestaña se abre en el clic: después de esperar la respuesta el navegador la bloquearía */}
      <Button type="button" variant="outline" size={compacto ? 'sm' : 'default'} disabled={abrir.isPending}
        aria-label={t('Imprimir certificado {numero}', { numero })} onClick={() => abrir.mutate(window.open('', '_blank'))}>
        {abrir.isPending ? t('Abriendo…') : t('Imprimir certificado')}
      </Button>
      {abrir.isError && <ErrorApi error={abrir.error} />}
    </div>
  )
}
