import { useTranslate } from '@/shared/i18n/use-translate'
import { hasAnyRole, useAuthStore, usePuedeFuncion } from '@/features/auth'
import { PLANTILLAS_ROLES } from '@/features/contabilidad/api/contabilidad.contract'
import { Conceptos } from '@/features/contabilidad/components/Conceptos'
import { TiposAsiento } from '@/features/contabilidad/components/TiposAsiento'
import { FUNCION_EDITAR_TIPOS_CONCEPTOS } from '@/features/contabilidad/lib/tipos-conceptos'

/**
 * E2-04 · Consultan CONTADOR, AUDITOR, ADMIN y SUPERVISOR; editan los mismos menos el AUDITOR.
 * Los tipos de asiento son comunes a todas las cooperativas: además, solo el administrador de plataforma.
 */
export function TiposConceptosPage() {
  const t = useTranslate()
  const roles = useAuthStore((state) => state.user?.roles)
  const esPlataforma = useAuthStore((state) => state.user?.administradorPlataforma)
  const puedeEditar = usePuedeFuncion(FUNCION_EDITAR_TIPOS_CONCEPTOS, hasAnyRole(roles ?? [], PLANTILLAS_ROLES.editar))

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-8">
      <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t("Tipos de asiento y conceptos")}</h1>
      <TiposAsiento puedeEditar={puedeEditar && !!esPlataforma} />
      <Conceptos puedeEditar={puedeEditar} />
    </div>
  )
}
