import { Component, useEffect, useState, type ReactNode } from 'react'
import { FileQuestion, ServerOff, TriangleAlert, type LucideIcon } from 'lucide-react'
import { Link, useRouteError } from 'react-router'

import { PaginaSinDescargar } from '@/app/router/pagina'
import { restoreSession } from '@/features/auth'
import { useTranslate } from '@/shared/i18n/use-translate'
import { InstitucionDocumentTitle } from '@/shared/institucion'
import { Button } from '@/shared/ui'

function Pantalla({ Icono, titulo, descripcion, children }: { Icono: LucideIcon; titulo: string; descripcion?: string; children: ReactNode }) {
  return (
    <section role="alert" className="mx-auto flex w-full max-w-xl flex-col items-center gap-2 rounded-2xl border border-border bg-card p-8 text-center">
      <span aria-hidden className="flex size-12 items-center justify-center rounded-full bg-primary/15 text-link">
        <Icono className="size-6" />
      </span>
      <h1 className="mt-2 text-lg font-semibold text-heading">{titulo}</h1>
      {descripcion && <p className="text-sm text-muted-foreground">{descripcion}</p>}
      <div className="mt-4 flex flex-wrap justify-center gap-3">{children}</div>
    </section>
  )
}

/** Fuera del menú: ocupa toda la ventana */
function VentanaCompleta({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-shell p-4">
      <InstitucionDocumentTitle />
      {children}
    </main>
  )
}

/** Al abrir la aplicación el servidor no contestó: no se sabe si la sesión sigue abierta, así que no se manda a /login. */
export function ServidorSinRespuesta() {
  const t = useTranslate()
  const [reintentando, setReintentando] = useState(false)

  async function reintentar() {
    setReintentando(true)
    await restoreSession()
    setReintentando(false)
  }

  useEffect(() => {
    const alVolverLaRed = () => void restoreSession()
    window.addEventListener('online', alVolverLaRed)
    return () => window.removeEventListener('online', alVolverLaRed)
  }, [])

  return (
    <VentanaCompleta>
      <Pantalla Icono={ServerOff} titulo={t('El servidor no responde')} descripcion={t('Revisa tu conexión o inténtalo de nuevo en unos minutos.')}>
        <Button size="lg" disabled={reintentando} onClick={() => void reintentar()}>
          {reintentando ? t('Reintentando…') : t('Reintentar')}
        </Button>
      </Pantalla>
    </VentanaCompleta>
  )
}

/** El detalle técnico queda en la consola. Las salidas recargan la página para partir de un estado limpio. */
function Fallo({ completa, sinDescargar = false }: { completa: boolean; sinDescargar?: boolean }) {
  const t = useTranslate()
  const pantalla = (
    <Pantalla
      Icono={TriangleAlert}
      titulo={t('No pudimos mostrar esta pantalla')}
      descripcion={sinDescargar
        ? t('Se cortó la conexión o hay una versión nueva del sistema.')
        : t('Si estabas registrando una operación, comprueba que quedó guardada antes de repetirla.')}
    >
      <Button size="lg" onClick={() => window.location.reload()}>{t('Volver a cargar')}</Button>
      <Button size="lg" variant="outline" asChild><a href="/">{t('Volver al inicio')}</a></Button>
    </Pantalla>
  )
  return completa ? <VentanaCompleta>{pantalla}</VentanaCompleta> : pantalla
}

/** `errorElement` de las rutas: un fallo al bajar o al dibujar una pantalla. Dentro del menú sólo sustituye a la pantalla. */
export function ErrorDePantalla({ completa = false }: { completa?: boolean }) {
  return <Fallo completa={completa} sinDescargar={useRouteError() instanceof PaginaSinDescargar} />
}

/** Último recurso, para lo que falla fuera de las rutas: sin él la ventana queda en blanco. */
export class LimiteDeError extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false }

  static getDerivedStateFromError() {
    return { fallo: true }
  }

  render() {
    return this.state.fallo ? <Fallo completa /> : this.props.children
  }
}

export function PaginaNoEncontrada() {
  const t = useTranslate()
  return (
    <Pantalla Icono={FileQuestion} titulo={t('Esta página no existe')}>
      <Button size="lg" asChild><Link to="/">{t('Volver al inicio')}</Link></Button>
    </Pantalla>
  )
}
