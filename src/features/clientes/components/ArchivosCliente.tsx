import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Eye, Upload } from 'lucide-react'

import {
  archivosClienteKey, consultarClasesArchivo, leerArchivo, subirArchivo, type ArchivoCliente,
} from '@/features/clientes/api/archivos'
import { mensajeErrorArchivo, nombreEstadoAnalisis } from '@/features/clientes/lib/archivos-presentacion'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { habilitacionKey } from '@/features/clientes/api/habilitacion'
import { clienteDetalleKey, useArchivosCliente } from '@/features/clientes/hooks/useConsultaClientes'
import {
  Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Label,
} from '@/shared/ui'

const TIPOS = ['application/pdf', 'image/jpeg', 'image/png']
const formatosFecha = {
  es: new Intl.DateTimeFormat(LOCALES.es, { dateStyle: 'medium' }),
  en: new Intl.DateTimeFormat(LOCALES.en, { dateStyle: 'medium' }),
}

type ErrorArchivo =
  | { tipo: 'api'; causa: unknown }
  | { tipo: 'tamano'; maximo: number }
  | { tipo: 'formato' }

export function ArchivosCliente({ idCliente, puedeVer, puedeSubir }: {
  idCliente: number
  puedeVer: boolean
  puedeSubir: boolean
}) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const idioma = useLanguage()
  const locale = LOCALES[idioma]
  const listadoKey = archivosClienteKey(idCliente)
  const queryClient = useQueryClient()
  const listado = useArchivosCliente(idCliente, puedeVer)
  const clases = useQuery({
    queryKey: [...listadoKey, 'clases'], queryFn: ({ signal }) => consultarClasesArchivo(idCliente, signal),
    enabled: puedeSubir && !puedeVer, retry: false, gcTime: 0,
  })
  const consulta = puedeVer ? listado : clases

  const input = useRef<HTMLInputElement>(null)
  const peticion = useRef<AbortController | null>(null)
  const [seleccion, setSeleccion] = useState<File>()
  const [clase, setClase] = useState('')
  const [anterior, setAnterior] = useState<ArchivoCliente>()
  const [progreso, setProgreso] = useState(0)
  const [error, setError] = useState<ErrorArchivo>()
  const [confirmacion, setConfirmacion] = useState(false)
  const [leyendo, setLeyendo] = useState(false)
  const [vista, setVista] = useState<{ url: string; archivo: ArchivoCliente }>()
  const urlVista = vista?.url

  useEffect(() => () => peticion.current?.abort(), [])
  useEffect(() => () => {
    if (urlVista) URL.revokeObjectURL(urlVista)
  }, [urlVista])

  const carga = useMutation({
    mutationFn: (datos: { archivo: File; clase: string; previo?: number }) =>
      subirArchivo(idCliente, datos.archivo, datos.clase, datos.previo, setProgreso),
    onSuccess: async () => {
      setConfirmacion(true)
      setSeleccion(undefined)
      setAnterior(undefined)
      if (input.current) input.current.value = ''
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: listadoKey }),
        queryClient.invalidateQueries({ queryKey: habilitacionKey(idCliente) }),
        queryClient.invalidateQueries({ queryKey: clienteDetalleKey(idCliente) }),
      ])
    },
    onError: (causa) => setError({ tipo: 'api', causa }),
    onSettled: () => setProgreso(0),
  })

  const verContenido = async (archivo: ArchivoCliente, descargar: boolean) => {
    if (peticion.current) return
    const abortar = new AbortController()
    peticion.current = abortar
    setLeyendo(true)
    setError(undefined)
    try {
      const { blob, nombre } = await leerArchivo(idCliente, archivo, abortar.signal)
      if (abortar.signal.aborted) return
      const url = URL.createObjectURL(blob)
      if (descargar) {
        const enlace = document.createElement('a')
        enlace.href = url
        enlace.download = nombre
        document.body.append(enlace)
        try {
          enlace.click()
        } finally {
          enlace.remove()
          URL.revokeObjectURL(url)
        }
      } else {
        setVista({ url, archivo })
      }
    } catch (causa) {
      if (!abortar.signal.aborted) setError({ tipo: 'api', causa })
    } finally {
      peticion.current = null
      if (!abortar.signal.aborted) setLeyendo(false)
    }
  }

  const enviar = () => {
    setConfirmacion(false)
    const maximo = consulta.data?.maxBytes
    if (!seleccion || !clase || !maximo) return
    if (seleccion.size === 0 || seleccion.size > maximo) {
      setError({ tipo: 'tamano', maximo })
      return
    }
    if (seleccion.type && !TIPOS.includes(seleccion.type)) {
      setError({ tipo: 'formato' })
      return
    }
    setError(undefined)
    carga.mutate({ archivo: seleccion, clase, previo: anterior?.idArchivo })
  }

  if (consulta.isPending) return <p role="status">{t('Cargando archivos…')}</p>
  if (consulta.isError) return (
    <div className="flex flex-wrap items-center gap-2">
      <p role="alert" className="text-destructive">{mensajeErrorArchivo(consulta.error, t)}<CodigoSoporte error={consulta.error} /></p>
      <Button type="button" variant="outline" onClick={() => void consulta.refetch()}>{t('Reintentar')}</Button>
    </div>
  )

  const textoError = error?.tipo === 'api'
    ? mensajeErrorArchivo(error.causa, t)
    : error?.tipo === 'tamano'
      ? t('El archivo debe contener datos y pesar hasta {bytes} bytes.', { bytes: error.maximo.toLocaleString(locale) })
      : error?.tipo === 'formato' ? t('Selecciona un archivo PDF, JPG o PNG.') : undefined
  const catalogo = consulta.data?.clases ?? []
  const archivos = puedeVer ? listado.data?.archivos ?? [] : []
  const omitido = consulta.data?.almacenamientoOmitido === true || listado.data?.almacenamientoOmitido === true

  return (
    <div className="space-y-4">
      {omitido && <p role="status" className="rounded-xl border border-border p-3 text-sm">{tKnown('El almacenamiento de archivos está suspendido temporalmente. No se pueden subir ni descargar archivos.')}</p>}
      {puedeSubir && !omitido && (
        <form className="grid gap-3 rounded-xl border border-border p-4 sm:grid-cols-2"
          onSubmit={(evento) => { evento.preventDefault(); enviar() }}>
          {anterior && (
            <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
              <p>{t('Reemplazar {nombre} (versión {version})', { nombre: anterior.nombreOriginal, version: anterior.version.toLocaleString(locale) })}</p>
              <Button type="button" variant="ghost" disabled={carga.isPending}
                onClick={() => setAnterior(undefined)}>{t('Cancelar reemplazo')}</Button>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="archivo-clase">{t('Clase de documento')}</Label>
            <select id="archivo-clase" value={clase} required disabled={!!anterior || carga.isPending}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              onChange={(evento) => setClase(evento.currentTarget.value)}>
              <option value="">{t('Selecciona una clase')}</option>
              {catalogo.map(({ codigo, nombre }) => <option key={codigo} value={codigo}>{nombre}</option>)}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="cliente-archivo">{t('Archivo PDF, JPG o PNG')}</Label>
            <Input id="cliente-archivo" type="file" ref={input} accept=".pdf,.jpg,.jpeg,.png" required
              disabled={carga.isPending} onChange={(evento) => setSeleccion(evento.currentTarget.files?.[0])} />
          </div>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button type="submit" disabled={!seleccion || !clase || carga.isPending}>
              <Upload />{t(anterior ? 'Guardar nueva versión' : 'Subir archivo')}
            </Button>
            {carga.isPending && (
              <span role="status">{progreso < 100
                ? t('Enviando… {progreso}', { progreso: (progreso / 100).toLocaleString(locale, { style: 'percent' }) })
                : t('Revisando el archivo…')}</span>
            )}
          </div>
        </form>
      )}
      {textoError && <p role="alert" className="text-sm text-destructive">{textoError}<CodigoSoporte error={error?.tipo === 'api' ? error.causa : null} /></p>}
      {confirmacion && <p role="status" className="text-sm">{t('El archivo quedó guardado.')}</p>}
      {leyendo && puedeVer && <p role="status">{t('Abriendo el archivo…')}</p>}

      {puedeVer && (archivos.length === 0 ? <p>{t('Aún no hay archivos en esta ficha.')}</p> : (
        <ul aria-label={t('Archivos de la ficha')} className="divide-y divide-border">
          {archivos.map((archivo) => (
            <li key={archivo.idArchivo} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="break-all font-medium">{archivo.nombreOriginal}</p>
                <p className="text-sm text-muted-foreground">
                  {archivo.nombreClaseDocumento ?? catalogo.find((item) => item.codigo === archivo.claseDocumento)?.nombre ?? archivo.claseDocumento}
                  {' · '}{formatosFecha[idioma].format(new Date(archivo.fechaSubida))}
                  {' · '}{t(archivo.reemplazado ? 'Versión {version} (anterior)' : 'Versión {version}', {
                    version: archivo.version.toLocaleString(locale),
                  })}
                  {archivo.estadoAnalisis !== 'Limpio' ? ` · ${nombreEstadoAnalisis(archivo.estadoAnalisis, t)}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {archivo.estadoAnalisis === 'Limpio' && archivo.modoDescarga !== 'NO_DISPONIBLE' && !omitido && <>
                  <Button type="button" variant="outline" size="sm" disabled={leyendo}
                    onClick={() => void verContenido(archivo, false)}><Eye />{t('Ver')}</Button>
                  <Button type="button" variant="outline" size="sm" disabled={leyendo}
                    onClick={() => void verContenido(archivo, true)}><Download />{t('Descargar')}</Button>
                </>}
                {puedeSubir && !archivo.reemplazado && catalogo.some((item) => item.codigo === archivo.claseDocumento) && (
                  <Button type="button" variant="ghost" size="sm" disabled={carga.isPending}
                    onClick={() => { setAnterior(archivo); setClase(archivo.claseDocumento); input.current?.focus() }}>
                    {t('Reemplazar')}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ))}
      {vista && puedeVer && (
        <Dialog open onOpenChange={(abierto) => { if (!abierto) setVista(undefined) }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('Vista del archivo')}</DialogTitle>
              <DialogDescription className="break-all">{vista.archivo.nombreOriginal}</DialogDescription>
            </DialogHeader>
            {vista.archivo.tipoContenido === 'application/pdf' ? (
              <Button asChild variant="outline">
                <a href={vista.url} target="_blank" rel="noopener noreferrer">{t('Abrir PDF en otra pestaña')}</a>
              </Button>
            ) : <img className="mx-auto max-h-[65vh] max-w-full" src={vista.url} alt={vista.archivo.nombreOriginal} />}
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
