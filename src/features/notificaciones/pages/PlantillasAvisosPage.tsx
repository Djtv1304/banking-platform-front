import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router'

import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando, ErrorApi, InsigniaEstado, Label } from '@/shared/ui'
import { hasAnyRole, useAuthStore } from '@/features/auth'
import { listarPlantillas, obtenerCatalogo, obtenerPlantilla } from '@/features/notificaciones/api/plantillas.api'
import {
  EDITA_PLANTILLAS_ROLES,
  type Catalogo,
  type Combinacion,
  type Plantilla,
  type PlantillaDetalle,
  type Version,
} from '@/features/notificaciones/api/plantillas.contract'
import { DetallePlantilla } from '@/features/notificaciones/components/DetallePlantilla'
import { VentanaPlantilla } from '@/features/notificaciones/components/EditorPlantilla'
import { mismaCombinacion, NOMBRE_TIPO_CLIENTE, NOMBRE_VERSION, TONO_VERSION } from '@/features/notificaciones/lib/plantillas'
import { NOMBRE_CANAL, NOMBRE_CATEGORIA } from '@/features/notificaciones/lib/presentacion'

const SELECT = 'h-9 rounded-xl border border-border bg-field px-3 text-sm text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50'
const CLAVE = ['notificaciones', 'plantillas'] as const

/** NOT-I02 · Textos de los avisos: se escriben, los aprueba otra persona y solo entonces se usan. */
export function PlantillasAvisosPage() {
  const t = useTranslate()
  const catalogo = useQuery({ queryKey: [...CLAVE, 'catalogo'], queryFn: obtenerCatalogo })
  const lista = useQuery({ queryKey: CLAVE, queryFn: listarPlantillas, gcTime: 0 })
  const fallo = catalogo.error ?? lista.error
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Plantillas de avisos')}</h1>
        <p className="text-muted-foreground">{t('El texto de cada aviso, por evento, canal y tipo de cliente. Mientras no haya una versión aprobada, sale el texto del sistema; las promociones no salen.')}</p>
      </div>
      {fallo && <ErrorApi error={fallo} reintentar={() => { void catalogo.refetch(); void lista.refetch() }} />}
      {!fallo && (catalogo.isPending || lista.isPending) && <Cargando texto={t('Cargando plantillas de avisos…')} />}
      {catalogo.data && lista.data && <Contenido catalogo={catalogo.data} plantillas={lista.data} />}
    </div>
  )
}

function Contenido({ catalogo, plantillas }: { catalogo: Catalogo; plantillas: Plantilla[] }) {
  const t = useTranslate()
  const conocido = useTranslateKnown()
  const cliente = useQueryClient()
  const roles = useAuthStore((state) => state.user?.roles) ?? []
  const puedeEditar = hasAnyRole(roles, EDITA_PLANTILLAS_ROLES)
  // Quien aprueba llega desde la solicitud con la combinación en la dirección
  const [parametros] = useSearchParams()
  const [combinacion, setCombinacion] = useState<Combinacion>(() => ({
    evento: (catalogo.eventos.find((e) => e.codigo === parametros.get('evento')) ?? catalogo.eventos[0]).codigo,
    canal: catalogo.canales.find((c) => c === parametros.get('canal')) ?? catalogo.canales[0],
    tipoCliente: catalogo.tiposCliente.find((s) => s === parametros.get('tipoCliente')) ?? catalogo.tiposCliente[0],
  }))
  const [editor, setEditor] = useState<{ borrador?: Version } | null>(null)
  const [guardada, setGuardada] = useState(false)

  const evento = catalogo.eventos.find((e) => e.codigo === combinacion.evento) ?? catalogo.eventos[0]
  const elegida = plantillas.find((p) => mismaCombinacion(p, combinacion))
  const detalle = useQuery({
    queryKey: [...CLAVE, elegida?.idPlantilla],
    queryFn: () => obtenerPlantilla(elegida!.idPlantilla),
    enabled: elegida !== undefined,
    gcTime: 0,
  })

  const elegir = (cambio: Partial<Combinacion>) => {
    setEditor(null)
    setGuardada(false)
    setCombinacion((actual) => ({ ...actual, ...cambio }))
  }
  const alCambiar = (plantilla: PlantillaDetalle) => {
    cliente.setQueryData([...CLAVE, plantilla.idPlantilla], plantilla)
    void cliente.invalidateQueries({ queryKey: CLAVE, exact: true })
  }
  const nombreEvento = (codigo: string) => conocido(catalogo.eventos.find((e) => e.codigo === codigo)?.nombre ?? codigo)

  return (
    <>
      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="pla-evento">{t('Evento')}</Label>
            <select id="pla-evento" className={SELECT} value={combinacion.evento} onChange={(e) => elegir({ evento: e.target.value })}>
              {catalogo.eventos.map((e) => <option key={e.codigo} value={e.codigo}>{conocido(e.nombre)}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pla-canal">{t('Canal')}</Label>
            <select id="pla-canal" className={SELECT} value={combinacion.canal} onChange={(e) => elegir({ canal: catalogo.canales.find((c) => c === e.target.value) })}>
              {catalogo.canales.map((c) => <option key={c} value={c}>{t(NOMBRE_CANAL[c])}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="pla-tipoCliente">{t('Tipo de cliente')}</Label>
            <select id="pla-tipoCliente" className={SELECT} value={combinacion.tipoCliente} onChange={(e) => elegir({ tipoCliente: catalogo.tiposCliente.find((s) => s === e.target.value) })}>
              {catalogo.tiposCliente.map((s) => <option key={s} value={s}>{t(NOMBRE_TIPO_CLIENTE[s])}</option>)}
            </select>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {t(NOMBRE_CATEGORIA[evento.categoria])} · {evento.obligatorio ? t('Aviso obligatorio: el cliente no puede desactivarlo.') : t('El cliente decide si lo recibe.')}
        </p>
        {guardada && <Aviso>{t('Borrador guardado. Todavía no se usa: falta enviarlo a aprobar.')}</Aviso>}
        {editor && (
          <VentanaPlantilla
            key={`${combinacion.evento}-${combinacion.canal}-${combinacion.tipoCliente}`}
            combinacion={combinacion}
            evento={evento}
            maxSms={catalogo.maxSms}
            borrador={editor.borrador}
            base={detalle.data?.versiones.find((v) => v.vigente)}
            onGuardada={(plantilla) => { alCambiar(plantilla); setEditor(null); setGuardada(true) }}
            onCerrar={() => setEditor(null)}
          />
        )}
        {!elegida ? (
          <>
            <p role="status">{t('Esta combinación todavía no tiene plantilla.')}</p>
            {puedeEditar && <Button type="button" className="self-start" onClick={() => { setGuardada(false); setEditor({}) }}>{t('Escribir la plantilla')}</Button>}
          </>
        ) : detalle.isError ? (
          <ErrorApi error={detalle.error} reintentar={() => void detalle.refetch()} />
        ) : detalle.data ? (
          <DetallePlantilla
            key={elegida.idPlantilla}
            plantilla={detalle.data}
            puedeEditar={puedeEditar}
            maxAdjuntos={catalogo.maxAdjuntos}
            onCambio={(plantilla) => { setGuardada(false); alCambiar(plantilla) }}
            onEnviada={() => { setGuardada(false); void cliente.invalidateQueries({ queryKey: CLAVE }) }}
            onEditar={(borrador) => { setGuardada(false); setEditor({ borrador }) }}
          />
        ) : <Cargando texto={t('Cargando plantillas de avisos…')} />}
      </section>

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold text-heading">{t('Plantillas de la entidad')}</h2>
        {plantillas.length === 0 ? <p role="status">{t('Todavía no hay plantillas.')}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t('Plantillas de la entidad')}</caption>
              <thead>
                <tr className="border-b border-border">
                  {(['Evento', 'Canal', 'Tipo de cliente', 'Versión vigente', 'En preparación', 'Acciones'] as const).map((titulo) => <th key={titulo} scope="col" className="p-2">{t(titulo)}</th>)}
                </tr>
              </thead>
              <tbody>
                {plantillas.map((p) => (
                  <tr key={p.idPlantilla} className="border-b border-border" aria-current={p === elegida || undefined}>
                    <td className="p-2">{nombreEvento(p.evento)}</td>
                    <td className="p-2">{t(NOMBRE_CANAL[p.canal])}</td>
                    <td className="p-2">{t(NOMBRE_TIPO_CLIENTE[p.tipoCliente])}</td>
                    <td className="p-2">{p.versionVigente ?? '—'}</td>
                    <td className="p-2">{p.estadoAbierta ? <InsigniaEstado tono={TONO_VERSION[p.estadoAbierta]}>{t(NOMBRE_VERSION[p.estadoAbierta])}</InsigniaEstado> : '—'}</td>
                    <td className="p-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label={t('Abrir la plantilla de {evento} por {canal}', { evento: nombreEvento(p.evento), canal: t(NOMBRE_CANAL[p.canal]) })}
                        onClick={() => { elegir({ evento: p.evento, canal: p.canal, tipoCliente: p.tipoCliente }); window.scrollTo({ top: 0 }) }}
                      >
                        {t('Abrir')}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
