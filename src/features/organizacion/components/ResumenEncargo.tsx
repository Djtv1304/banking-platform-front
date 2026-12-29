import { hasAnyRole, useAuthStore } from '@/features/auth'
import { textoFecha } from '@/features/organizacion/lib/organigrama'
import { nombreCompleto, ROLES_GESTION_USUARIOS, useUsuario } from '@/features/usuarios'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'

/** El detalle de la solicitud solo trae ids: quien aprueba necesita ver a quién. Sin acceso al usuario, queda el id. */
function Persona({ id }: { id: unknown }) {
  const t = useTranslate()
  const valido = typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? id : null
  const consulta = useAuthStore((s) => hasAnyRole(s.user?.roles ?? [], ROLES_GESTION_USUARIOS))
  const usuario = useUsuario(valido, consulta)
  return usuario.data ? nombreCompleto(usuario.data) : t('Usuario #{id}', { id: String(id) })
}

/** PAR-I06 · Encargo pedido (ORG-ENCARGO), antes de que otro administrador lo apruebe. */
export function ResumenEncargo({ datos }: { datos: Record<string, unknown> }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const fecha = (valor: unknown) => typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor) ? textoFecha(valor, idioma) : String(valor ?? '—')
  const filas = [
    [t('Titular ausente'), <Persona id={datos.idDelegante} />],
    [t('Reemplazo'), <Persona id={datos.idSustituto} />],
    [t('Desde'), fecha(datos.desde)],
    [t('Hasta'), fecha(datos.hasta)],
    [t('Motivo'), String(datos.motivo ?? '—')],
  ] as const
  return (
    <section aria-label={t('Encargo solicitado')} className="rounded-2xl border border-border bg-card p-4">
      <h2 className="text-lg font-semibold">{t('Encargo solicitado')}</h2>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        {filas.map(([etiqueta, valor]) => <div key={etiqueta} className="min-w-0"><dt className="text-sm text-muted-foreground">{etiqueta}</dt><dd className="break-words font-medium">{valor}</dd></div>)}
      </dl>
    </section>
  )
}
