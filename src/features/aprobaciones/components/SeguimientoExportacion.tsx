import { Clock3, Download, ExternalLink, RefreshCw } from 'lucide-react'
import { Link } from 'react-router'

import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import {
  Badge, Button, Dialog, DialogClose, DialogContent, DialogDescription,
  DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from '@/shared/ui'

interface Props {
  anterior?: number
  id: number
  estado: string
  ocupado: boolean
  actualizar: () => void
  descargar: () => void
  cerrar: () => void
}

export function SeguimientoExportacion({ id, anterior, estado, ocupado, actualizar, descargar, cerrar }: Props) {
  const t = useTranslate()
  const traducir = useTranslateKnown()
  const espera = estado === 'Pendiente' || estado === 'Aprobada'
  const lista = estado === 'Ejecutada'
  const referencia = t('Solicitud #{id}', { id })
  const insignia = <Badge variant={lista ? 'default' : 'outline'}>{traducir(estado)}</Badge>

  return <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-2 text-sm text-card-foreground">
    <div role="status" aria-atomic="true" className="flex flex-wrap items-center gap-2">
      {espera ? <Dialog defaultOpen>
        <DialogTrigger asChild>
          <Button type="button" size="sm" variant="link">
            <Clock3 aria-hidden />{referencia}
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader className="pr-6">
            <Clock3 aria-hidden className="size-9 rounded-xl bg-primary/10 p-2 text-primary" />
            <DialogTitle>{estado === 'Aprobada' ? t('Exportación aprobada') : t('La exportación requiere autorización')}</DialogTitle>
            <DialogDescription>
              {estado === 'Aprobada'
                ? t('La descarga estará disponible cuando la solicitud figure como Ejecutada.')
                : t('Por el volumen de datos, otra persona debe aprobar la exportación. Podrás descargar el archivo cuando la solicitud figure como Ejecutada.')}
            </DialogDescription>
          </DialogHeader>
          {anterior && <p role="alert">{t('El servidor devolvió otra solicitud en lugar del archivo de la solicitud #{id}.', { id: anterior })}</p>}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted p-3">
            <span className="font-medium">{t('Solicitud de exportación #{id}', { id })}</span>
            {insignia}
          </div>
          <p className="text-muted-foreground">{t('Puedes cerrar este aviso y actualizar el estado aquí sin volver a solicitar la exportación.')}</p>
          <DialogFooter>
            <DialogClose asChild><Button type="button" variant="outline">{t('Entendido')}</Button></DialogClose>
            <DialogClose asChild>
              <Button asChild>
                <Link to={'/aprobaciones/' + id} target="_blank" rel="noopener noreferrer">
                  {t('Consultar Aprobaciones')}<ExternalLink aria-hidden />
                  <span className="sr-only">{t('Se abre en otra pestaña')}</span>
                </Link>
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog> : <span className="font-medium">{referencia}</span>}
      {insignia}
    </div>
    {espera && <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={actualizar}>
      <RefreshCw aria-hidden className={ocupado ? 'motion-safe:animate-spin' : undefined} />{t('Actualizar estado')}
    </Button>}
    {lista && <p className="text-xs text-muted-foreground">{t('Usa la solicitud original. Si los datos cambiaron, el servidor puede solicitar otra aprobación.')}</p>}
    {lista && <Button type="button" size="sm" disabled={ocupado} onClick={descargar}>
      <Download aria-hidden />{t('Descargar archivo autorizado')}
    </Button>}
    {!espera && !lista && <Button type="button" size="sm" variant="ghost" disabled={ocupado} onClick={cerrar}>{t('Cerrar')}</Button>}
  </div>
}
