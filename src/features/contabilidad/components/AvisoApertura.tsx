import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState } from 'react'
import { Link, Outlet } from 'react-router'

import { hasAnyRole, useAuthStore, usePuedeFuncion } from '@/features/auth'
import { CONTABILIDAD_ROLES } from '@/features/contabilidad/api/contabilidad.contract'
import { useConfirmarInicio, useEstadoApertura } from '@/features/contabilidad/hooks/useApertura'
import { mensajeErrorApertura } from '@/features/contabilidad/lib/apertura'
import { MENSAJE_APERTURA_REQUERIDA, toApiError } from '@/shared/api'
import { Aviso, Button, DialogoConfirmacion } from '@/shared/ui'

/**
 * E4-08 (#386) · Mientras la contabilidad no tenga asiento de apertura ni inicio desde cero confirmado, las
 * operaciones de dinero se rechazan: se avisa en todas las pantallas contables. Sin permiso de consulta no se muestra.
 */
export function AvisoApertura() {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const estado = useEstadoApertura()
  const roles = useAuthStore(s => s.user?.roles)
  const puedeRegistrar = usePuedeFuncion('contabilidad.asientos.registrar', hasAnyRole(roles ?? [], CONTABILIDAD_ROLES.asientosManuales))
  const confirmar = useConfirmarInicio()
  const [abierto, setAbierto] = useState(false)
  const [error, setError] = useState<ReturnType<typeof toApiError> | null>(null)

  if (!estado.data?.requerida) return null

  const alConfirmar = async () => {
    setError(null)
    try {
      await confirmar.mutateAsync()
    } catch (falla) {
      setError(toApiError(falla))
    } finally {
      setAbierto(false)
    }
  }

  return (
    <div className="mx-auto mb-6 w-full max-w-6xl">
      <Aviso tono="error">
        <span className="font-semibold">{t(MENSAJE_APERTURA_REQUERIDA)}</span>
        <span>{t("Hasta entonces no se pueden registrar operaciones de dinero.")}</span>
        {error && <span>{mensajeErrorApertura(error, traducir)}</span>}
        {puedeRegistrar && (
          <div className="flex flex-wrap gap-3">
            <Button asChild size="sm" variant="outline">
              <Link to="/contabilidad/asientos/nuevo?tipo=APERTURA">{t("Registrar asiento de apertura")}</Link>
            </Button>
            <Button type="button" size="sm" onClick={() => setAbierto(true)}>{t("Empezar desde cero")}
            </Button>
          </div>
        )}
      </Aviso>
      <DialogoConfirmacion
        abierto={abierto}
        onAbiertoChange={setAbierto}
        titulo={t("¿Empezar la contabilidad desde cero?")}
        descripcion={t("La cooperativa empezará sin saldos iniciales y podrá operar de inmediato. Esta confirmación no se deshace.")}
        textoConfirmar={t('Empezar desde cero')}
        destructiva
        procesando={confirmar.isPending}
        onConfirmar={alConfirmar}
      />
    </div>
  )
}

/** Ruta envolvente de las pantallas contables: el aviso arriba y la pantalla debajo */
export function ConAvisoApertura() {
  return (
    <>
      <AvisoApertura />
      <Outlet />
    </>
  )
}
