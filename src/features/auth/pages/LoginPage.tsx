import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

import { ThemeToggle } from '@/shared/ui'
import { SignInButton } from '@/features/auth/components/SignInButton'
import { SignupCard } from '@/features/auth/components/SignupCard'
import { PromoSlider } from '@/features/auth/components/promo-slider/PromoSlider'
import { borrarCierrePendiente, leerCierrePendiente } from '@/features/auth/lib/cierre-pendiente'
import { borrarIntentoIngreso, esIntentoPropio } from '@/features/auth/lib/intento-ingreso'
import { getLoginErrorMessage, getMotivoCierreMessage, type AvisoLogin } from '@/features/auth/lib/login-errors'
import { sanitizeReturnTo } from '@/features/auth/lib/return-to'
import { useAuthStatus, useAuthStore } from '@/features/auth/store/auth.store'
import { InstitucionDocumentTitle } from '@/shared/institucion'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { horaYFechaEcuador } from '@/shared/i18n/formats'
import { LanguageMenu } from '@/shared/ui/language-menu'

export function LoginPage() {
  const t = useTranslate()
  const [searchParams, setSearchParams] = useSearchParams()
  // Cierre por inactividad: vuelve del logout de WorkOS sin parámetros, con el aviso guardado
  const [pendiente] = useState(leerCierrePendiente)
  const returnTo = sanitizeReturnTo(searchParams.get('return_to')) ?? pendiente?.returnTo
  // El callback del backend devuelve aquí con ?error=... si algo falló. Se lee una sola vez
  // y se quita de la URL para que no reaparezca al recargar. La hora de desbloqueo solo se acepta si
  // el aviso trae el intento de esta pestaña: un enlace fabricado muestra el mensaje genérico.
  const [error, setError] = useState(() => getLoginErrorMessage(
    searchParams.get('error'),
    ['error', 'bloqueoHasta', 'intento'].every((clave) => searchParams.getAll(clave).length === 1) &&
      esIntentoPropio(searchParams.get('intento'))
      ? searchParams.get('bloqueoHasta') : null,
  ))
  useEffect(() => {
    const hasta = error?.bloqueoHasta
    if (!hasta) return
    // Solo retira el aviso. El servidor decide si autoriza el siguiente ingreso.
    const demora = () => Math.min(hasta - Date.now(), 2_147_483_647)
    const revisar = () => {
      const restante = demora()
      if (restante <= 0) setError(null)
      else timer = window.setTimeout(revisar, restante)
    }
    let timer = window.setTimeout(revisar, demora())
    return () => window.clearTimeout(timer)
  }, [error])
  // Por qué terminó la sesión anterior (401 con motivo o cierre por inactividad). Se muestra una vez.
  const [cierre] = useState(() =>
    getMotivoCierreMessage(useAuthStore.getState().motivoCierre ?? pendiente?.motivo ?? null),
  )

  const sinRespuesta = useAuthStatus() === 'unavailable'
  const avisoError = error ?? (sinRespuesta ? getLoginErrorMessage('AUTENTICACION_NO_DISPONIBLE') : null)

  useEffect(() => {
    if (useAuthStore.getState().motivoCierre) useAuthStore.getState().consumirMotivoCierre()
    borrarCierrePendiente()
    borrarIntentoIngreso()
  }, [])

  useEffect(() => {
    if (!['error', 'bloqueoHasta', 'intento'].some((clave) => searchParams.has(clave))) return
    setSearchParams(
      (params) => {
        params.delete('error')
        params.delete('bloqueoHasta')
        params.delete('intento')
        return params
      },
      { replace: true },
    )
  }, [searchParams, setSearchParams])

  return (
    <div className="flex min-h-svh gap-6 bg-shell p-4 sm:p-6">
      <InstitucionDocumentTitle />
      <aside className="hidden w-120 shrink-0 flex-col gap-6 lg:flex">
        <PromoSlider />
      </aside>

      <main className="flex flex-1 flex-col rounded-[28px] bg-panel p-6">
        <div className="flex flex-wrap justify-end gap-2">
          <LanguageMenu />
          <ThemeToggle />
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="flex w-full max-w-md flex-col gap-4">
            <section className="rounded-3xl border border-border bg-card p-8 not-dark:shadow-xl not-dark:shadow-brand-ink/5 sm:p-11">
              <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Acceso al sistema')}</h1>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                {t('Ingresa con tu usuario de funcionario para atender a los clientes de la cooperativa.')}
              </p>

              {avisoError ? (
                <LoginNotice aviso={avisoError} tono="error" />
              ) : (
                cierre && <LoginNotice aviso={cierre} tono="info" />
              )}

              <div className="mt-10">
                <SignInButton returnTo={returnTo} />
              </div>

              <p className="mt-6 flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground">
                {t('Te llevaremos a nuestra página segura de acceso. Al terminar, volverás automáticamente al sistema.')}
              </p>
            </section>

            <SignupCard />
          </div>
        </div>
      </main>
    </div>
  )
}

function LoginNotice({ aviso, tono }: { aviso: AvisoLogin; tono: 'error' | 'info' }) {
  const localize = useTranslateKnown()
  const t = useTranslate()
  const idioma = useLanguage()
  return (
    <div
      role={tono === 'error' ? 'alert' : 'status'}
      className={
        tono === 'error'
          ? 'mt-8 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive'
          : 'mt-8 rounded-xl border border-info/50 bg-info/15 px-4 py-3 text-sm text-foreground'
      }
    >
      {aviso.bloqueoHasta ? <>
        <p className="font-semibold">{localize(aviso.mensaje)}</p>
        <p className="mt-2 leading-relaxed">{t('Has superado el límite de intentos fallidos. Podrás volver a intentar ingresar a partir de las {hora} del {fecha}.',
          horaYFechaEcuador(idioma, aviso.bloqueoHasta))}</p>
      </> : <p>{localize(aviso.mensaje)}</p>}
      {aviso.nota && <p className="mt-2 text-xs">{localize(aviso.nota)}</p>}
    </div>
  )
}
