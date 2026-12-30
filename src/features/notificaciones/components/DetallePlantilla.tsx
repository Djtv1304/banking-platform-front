import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Download, Trash2 } from 'lucide-react'

import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { AvisoRequiereAprobacion, Aviso, Button, ErrorApi, InsigniaEstado, Label } from '@/shared/ui'
import { DialogoConfirmacion } from '@/shared/ui/dialogo-confirmacion'
import { descargarAdjunto, descartarVersion, enviarAprobacion, obtenerVersionesAnteriores, quitarAdjunto, subirAdjunto } from '@/features/notificaciones/api/plantillas.api'
import type { PlantillaDetalle, Version } from '@/features/notificaciones/api/plantillas.contract'
import { NOMBRE_VERSION, TONO_VERSION, unirVersiones, versionAbierta } from '@/features/notificaciones/lib/plantillas'
import { fechaHora } from '@/features/notificaciones/lib/presentacion'

interface Props {
  plantilla: PlantillaDetalle
  puedeEditar: boolean
  maxAdjuntos: number
  onCambio: (plantilla: PlantillaDetalle) => void
  onEnviada: () => void
  onEditar: (borrador?: Version) => void
}

function guardarArchivo(contenido: Blob, nombre: string) {
  const url = URL.createObjectURL(contenido)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  document.body.append(enlace)
  enlace.click()
  enlace.remove()
  URL.revokeObjectURL(url)
}

/** Las versiones de una plantilla: la que rige, la que se prepara y las anteriores. */
export function DetallePlantilla({ plantilla, puedeEditar, maxAdjuntos, onCambio, onEnviada, onEditar }: Props) {
  const t = useTranslate()
  const idioma = useLanguage()
  const [descartar, setDescartar] = useState(false)
  const abierta = versionAbierta(plantilla.versiones)
  const editable = puedeEditar && abierta?.estado === 'Borrador' && abierta.esPropia

  // Solo valen para la plantilla con la que se pidieron: tras un cambio, el historial empieza de nuevo
  const [leidas, setLeidas] = useState<{ de: PlantillaDetalle; versiones: Version[]; antesDe?: number | null }>()
  const anteriores = leidas?.de === plantilla ? leidas : undefined
  const versiones = unirVersiones(plantilla.versiones, anteriores?.versiones ?? [])
  const antesDe = anteriores ? anteriores.antesDe : plantilla.antesDe
  const masVersiones = useMutation({
    mutationFn: (desde: number) => obtenerVersionesAnteriores(plantilla.idPlantilla, desde),
    onSuccess: (parte) => setLeidas({ de: plantilla, versiones: [...(anteriores?.versiones ?? []), ...parte.versiones], antesDe: parte.antesDe }),
  })

  const cambio = useMutation({ mutationFn: (accion: () => Promise<PlantillaDetalle>) => accion(), onSuccess: onCambio })
  const envio = useMutation({ mutationFn: enviarAprobacion, onSuccess: onEnviada })
  const descarga = useMutation({
    mutationFn: async ({ version, id, nombre }: { version: number; id: number; nombre: string }) => guardarArchivo(await descargarAdjunto(version, id), nombre),
  })
  const ocupado = cambio.isPending || envio.isPending
  const fallo = cambio.error ?? envio.error ?? descarga.error
  const limpiar = () => { cambio.reset(); envio.reset(); descarga.reset() }

  return (
    <div className="flex flex-col gap-4 text-sm">
      {envio.data && <AvisoRequiereAprobacion idSolicitud={envio.data.idSolicitud} />}
      {fallo && <ErrorApi error={fallo} />}
      {puedeEditar && !abierta && <Button type="button" className="self-start" onClick={() => onEditar()}>{t('Preparar una versión nueva')}</Button>}
      {puedeEditar && abierta?.estado === 'Borrador' && !abierta.esPropia && (
        <Aviso>{t('Solo quien creó este borrador puede editarlo y enviarlo a aprobar.')}</Aviso>
      )}
      {editable && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" disabled={ocupado} onClick={() => { limpiar(); envio.mutate(abierta.idVersion) }}>{t('Enviar a aprobar')}</Button>
          <Button type="button" variant="outline" disabled={ocupado} onClick={() => onEditar(abierta)}>{t('Editar')}</Button>
        </div>
      )}
      {puedeEditar && abierta && (
        <Button type="button" variant="outline" className="self-start" disabled={ocupado} onClick={() => { limpiar(); setDescartar(true) }}>{t('Descartar versión')}</Button>
      )}

      <h3 className="text-base font-semibold text-heading">{t('Historial de versiones')}</h3>
      <ol className="flex flex-col gap-3">
        {versiones.map((v) => (
          <li key={v.idVersion} className="flex flex-col gap-3 rounded-xl border border-border p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-semibold text-heading">{t('Versión {numero}', { numero: v.numero })}</h4>
              {v.vigente
                ? <InsigniaEstado tono="exito">{t('Vigente')}</InsigniaEstado>
                : <InsigniaEstado tono={TONO_VERSION[v.estado]}>{t(NOMBRE_VERSION[v.estado])}</InsigniaEstado>}
            </div>
            {v.motivoRechazo && <Aviso tono="error">{t('Se devolvió: {motivo}', { motivo: v.motivoRechazo })}</Aviso>}
            <p className="wrap-break-word whitespace-pre-wrap"><strong>{v.asunto}</strong>{'\n'}{v.cuerpo}</p>
            <p className="text-xs text-muted-foreground">
              {t('Creada por {nombre} · {fecha}', { nombre: v.creadoPor, fecha: fechaHora(v.creadoUtc, idioma) })}
              {v.aprobadoPor && <><br />{t('Aprobada por {nombre} · {fecha}', { nombre: v.aprobadoPor, fecha: fechaHora(v.aprobadoUtc, idioma) })}</>}
              {v.inicioUtc && <><br />{t('Rige desde {desde} hasta {hasta}', { desde: fechaHora(v.inicioUtc, idioma), hasta: v.finUtc ? fechaHora(v.finUtc, idioma) : t('que se apruebe otra') })}</>}
              {!v.inicioUtc && (v.vigenciaDesde || v.vigenciaHasta) && <><br />{t('Vigencia pedida: {desde} a {hasta}', { desde: v.vigenciaDesde ?? '—', hasta: v.vigenciaHasta ?? '—' })}</>}
            </p>
            {v.adjuntos.length > 0 && (
              <ul aria-label={t('Archivos adjuntos')} className="flex flex-col gap-2">
                {v.adjuntos.map((a) => (
                  <li key={a.idAdjunto} className="flex flex-wrap items-center gap-2">
                    <span className="wrap-break-word">{a.nombre} · {Math.ceil(a.tamano / 1024)} KB</span>
                    <Button type="button" size="sm" variant="outline" disabled={descarga.isPending} aria-label={t('Descargar {nombre}', { nombre: a.nombre })} onClick={() => { limpiar(); descarga.mutate({ version: v.idVersion, id: a.idAdjunto, nombre: a.nombre }) }}><Download className="size-4" /></Button>
                    {editable && v === abierta && (
                      <Button type="button" size="sm" variant="outline" disabled={ocupado} aria-label={t('Quitar {nombre}', { nombre: a.nombre })} onClick={() => { limpiar(); cambio.mutate(() => quitarAdjunto(v.idVersion, a.idAdjunto)) }}><Trash2 className="size-4" /></Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {editable && v === abierta && plantilla.canal === 'CORREO' && v.adjuntos.length < maxAdjuntos && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="pla-adjunto">{t('Adjuntar un PDF de hasta 2 MB')}</Label>
                <input
                  id="pla-adjunto"
                  type="file"
                  accept="application/pdf"
                  disabled={ocupado}
                  className="text-sm"
                  onChange={(e) => {
                    const archivo = e.target.files?.[0]
                    e.target.value = ''
                    if (!archivo) return
                    limpiar()
                    cambio.mutate(() => subirAdjunto(v.idVersion, archivo))
                  }}
                />
              </div>
            )}
          </li>
        ))}
      </ol>
      {masVersiones.isError && <ErrorApi error={masVersiones.error} />}
      {antesDe != null && (
        <Button type="button" variant="outline" className="self-start" disabled={masVersiones.isPending} onClick={() => masVersiones.mutate(antesDe)}>
          {masVersiones.isPending ? t('Cargando versiones anteriores…') : t('Ver versiones anteriores')}
        </Button>
      )}
      {abierta && (
        <DialogoConfirmacion
          abierto={descartar}
          onAbiertoChange={setDescartar}
          titulo={t('Descartar versión')}
          descripcion={t('La versión {numero} queda en el historial y ya no se podrá usar.', { numero: abierta.numero })}
          textoConfirmar={t('Descartar versión')}
          destructiva
          procesando={cambio.isPending}
          onConfirmar={async () => { await cambio.mutateAsync(() => descartarVersion(abierta.idVersion)).catch(() => undefined); setDescartar(false) }}
        />
      )}
    </div>
  )
}
