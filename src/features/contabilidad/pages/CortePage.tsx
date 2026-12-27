import { useTranslate } from '@/shared/i18n/use-translate'
import { ErrorApi } from '@/shared/ui/error-api'
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'
import { PestanaHistorialAprobaciones } from '@/features/aprobaciones/components/PestanaHistorialAprobaciones'
import { PERMISOS, useAuthStore, usePermisos } from '@/features/auth'
import { errorCorte, prepararCorte } from '@/features/contabilidad/api/corte.api'
import { estadosCorte, type PreparacionCorte } from '@/features/contabilidad/api/corte.contract'
import { ContextoReclasificacion } from '@/features/contabilidad/components/PrepararCorte'
import { NOMBRE_RECLASIFICACION, RUTA_HISTORIAL_RECLASIFICACION, RUTA_RECLASIFICACION } from '@/features/contabilidad/lib/reclasificacion'
import { Aviso, Button } from '@/shared/ui'

export function CortePage() {
  const t = useTranslate()
  const permisos = usePermisos()
  const usuario = useAuthStore(s => s.user)
  const [parametros] = useSearchParams()
  if (!usuario) return null

  const preparar = permisos.includes(PERMISOS.cortePreparar)
  const aprobar = permisos.includes(PERMISOS.corteAprobar)
  const supervisar = usuario.roles.includes('ADMIN')
  const historial = supervisar && parametros.get('vista') === 'historial'
  const alcance = [usuario.idUsuario, usuario.idOrganizacion, usuario.idAgencia].join('/')

  return <section className="mx-auto grid w-full min-w-0 max-w-6xl gap-6">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-heading">{t(NOMBRE_RECLASIFICACION)}</h1>
        <p className="max-w-2xl text-muted-foreground">
          {supervisar ? t('Consulta los saldos, las diferencias y las solicitudes del corte institucional.')
            : preparar ? t('Revisa los saldos y registra los controles físicos para preparar el corte institucional.')
              : t('Revisa los manifiestos de las solicitudes del corte institucional en Aprobaciones.')}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {aprobar && <Button asChild variant="outline"><Link to="/aprobaciones">{t("Ir a aprobaciones")}</Link></Button>}
        {supervisar && <Button asChild variant="outline">
          <Link to={historial ? RUTA_RECLASIFICACION : RUTA_HISTORIAL_RECLASIFICACION}>
            {historial ? t('Volver a saldos') : t('Historial de aprobaciones')}
          </Link>
        </Button>}
      </div>
    </header>
    {historial ? <PestanaHistorialAprobaciones key={alcance} soloReclasificacion /> : <>
      {preparar && <Preparacion key={alcance} alcance={alcance} />}
      {supervisar && !preparar && <ContextoReclasificacion alcance={alcance} />}
    </>}
  </section>
}

function Preparacion({ alcance }: { alcance: string }) {
  const t = useTranslate()
  const [borrador, setBorrador] = useState<{ entrada: PreparacionCorte; clave: string }>()
  const [formulario, setFormulario] = useState(0)
  const cache = useQueryClient()
  const alta = useMutation({
    mutationFn: prepararCorte,
    retry: false,
    onSuccess: () => cache.invalidateQueries({ queryKey: ['aprobaciones'] }),
  })
  const solicitud = alta.data

  function nuevoPlan() {
    alta.reset()
    setBorrador(undefined)
    setFormulario(numero => numero + 1)
    void cache.invalidateQueries({ queryKey: ['corte-e201', alcance] })
  }

  return <>
    <ContextoReclasificacion key={formulario} alcance={alcance} visible={!borrador} borrador={borrador?.entrada}
      revisar={entrada => setBorrador({ entrada, clave: crypto.randomUUID() })} />
    {borrador && <>
      {solicitud ? <Aviso>
        <p>{t("Solicitud #")}{solicitud.idSolicitud}. {estadosCorte[solicitud.estado]}</p>
        <p>{t("ID del plan:")} <code className="break-all">{solicitud.idPlan}</code></p>
        <p>{t("Hash del plan (SHA-256):")} <code className="break-all">{solicitud.hashPlan}</code></p>
      </Aviso> : <Aviso>{t("Revisa los importes y las evidencias. Al confirmar, se congela el manifiesto y se registra la solicitud de aprobación.")}</Aviso>}
      {alta.isError && <ErrorApi error={alta.error} mensaje={errorCorte(alta.error, true)} />}
      <div className="flex flex-wrap justify-end gap-3">
        {(solicitud || alta.isError) && <Button variant="outline" onClick={nuevoPlan}>{t("Preparar otro plan")}</Button>}
        {solicitud ? <Button asChild><Link to={`/aprobaciones/${solicitud.idSolicitud}`}>{t("Ver solicitud en aprobaciones")}</Link></Button> : <>
          {alta.isIdle && <Button variant="outline" onClick={() => setBorrador(undefined)}>{t("Volver a editar")}</Button>}
          <Button disabled={alta.isPending} onClick={() => alta.mutate(borrador)}>
            {alta.isPending ? t('Preparando…') : alta.isError ? t('Reintentar preparación') : t('Confirmar preparación')}
          </Button>
        </>}
      </div>
    </>}
  </>
}
