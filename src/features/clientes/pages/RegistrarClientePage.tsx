import { RegistroClienteWizard } from '@/features/clientes/components/RegistroClienteWizard'
import { usePuedeFuncion, hasPermission, PERMISOS, usePermisos } from '@/features/auth'
import { Aviso } from '@/shared/ui'
import { useTranslate } from '@/shared/i18n/use-translate'

export function RegistrarClientePage() {
  const t = useTranslate()
  if (!usePuedeFuncion('clientes.registrar', hasPermission(usePermisos(), PERMISOS.clientesEditar))) {
    return <Aviso tono="error">{t('No tienes acceso a Registrar cliente. Consulta al administrador.')}</Aviso>
  }
  return (
    <div className="relative mx-auto w-full max-w-4xl">
      <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Registrar cliente')}</h1>
      <p className="mt-2 text-base text-muted-foreground">
        {t('Completa los tres pasos para registrar una persona natural con su dirección principal. Los campos sin la marca «opcional» son obligatorios.')}
      </p>

      <div className="mt-8">
        <RegistroClienteWizard />
      </div>
    </div>
  )
}
