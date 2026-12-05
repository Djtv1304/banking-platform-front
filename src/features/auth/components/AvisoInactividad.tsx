import { useEffect, useState } from 'react'

import {
  Aviso,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui'
import { seguirConectado, useInactividad } from '@/features/auth/inactividad'
import { signOut } from '@/features/auth/session'
import { useTranslate } from '@/shared/i18n/use-translate'

/** Se monta al abrir el aviso (el contenido del diálogo se desmonta al cerrarlo) */
function CuentaRegresiva({ venceEn }: { venceEn: number }) {
  const t = useTranslate()
  const [inicio, fin] = t('Por seguridad, la sesión se cierra tras 15 minutos sin actividad. Se cerrará en {tiempo}.').split('{tiempo}')
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const temporizador = setInterval(() => setAhora(Date.now()), 1_000)
    return () => clearInterval(temporizador)
  }, [])
  const segundos = Math.ceil(Math.max(0, venceEn - ahora) / 1_000)
  return (
    <>
      {inicio}
      <strong className="font-semibold text-foreground tabular-nums">
        {Math.floor(segundos / 60)}:{String(segundos % 60).padStart(2, '0')}
      </strong>
      {fin}
    </>
  )
}

/** Aviso al minuto 13 sin actividad: «Seguir conectado» renueva la sesión (POST /auth/refresh). */
export function AvisoInactividad() {
  const t = useTranslate()
  const venceEn = useInactividad((state) => state.venceEn)
  const renovando = useInactividad((state) => state.renovando)
  const fallo = useInactividad((state) => state.fallo)
  const [cerrando, setCerrando] = useState(false)

  return (
    <Dialog open={venceEn !== null}>
      <DialogContent
        showCloseButton={false}
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>{t('Tu sesión está por cerrarse')}</DialogTitle>
          <DialogDescription>
            {venceEn !== null && <CuentaRegresiva venceEn={venceEn} />}
          </DialogDescription>
        </DialogHeader>
        {fallo && <Aviso tono="error">{t('No pudimos renovar la sesión. Revisa tu conexión e inténtalo nuevamente.')}</Aviso>}
        <DialogFooter>
          <Button
            variant="outline"
            disabled={cerrando}
            onClick={() => {
              setCerrando(true)
              void signOut()
            }}
          >
            {cerrando ? t('Cerrando sesión…') : t('Cerrar sesión')}
          </Button>
          <Button autoFocus disabled={renovando || cerrando} onClick={() => void seguirConectado()}>
            {renovando ? t('Renovando…') : t('Seguir conectado')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
