import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Eye } from 'lucide-react'

import { CODIGOS_REGLA, ESTADOS_ALERTA_GESTION, type AlertaGestion, type Responsable } from '@/features/alertas-gestion/api/alertas-gestion.contract'
import { DetalleAlerta } from '@/features/alertas-gestion/components/DetalleAlerta'
import { SelectorResponsable } from '@/features/alertas-gestion/components/SelectorResponsable'
import { useAlertasGestion, useCambiandoAlerta } from '@/features/alertas-gestion/hooks/useAlertasGestion'
import { conservarConListaAbierta, responsableDe } from '@/features/alertas-gestion/lib/formularios'
import {
  ANTIGUEDADES,
  armarParametros,
  cambiarFiltros,
  escribirFiltros,
  leerFiltros,
  totalPaginas,
  type FiltrosAlertas,
} from '@/features/alertas-gestion/lib/filtros'
import { errorTraducido, fechaHora, NOMBRE_ESTADO, NOMBRE_REGLA, nombreRegla, TONO_ESTADO, valorConUnidad } from '@/features/alertas-gestion/lib/presentacion'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  InsigniaEstado,
  Label,
  TablaPaginada,
  type ColumnaTabla,
} from '@/shared/ui'

const SELECT = 'h-9 w-full rounded-xl border border-border bg-field px-3 text-sm text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50'

export function BandejaAlertas({ veTodas }: { veTodas: boolean }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const [url, setUrl] = useSearchParams()
  const filtros = leerFiltros(url, veTodas)
  const consulta = useAlertasGestion(armarParametros(filtros))
  const enviando = useCambiandoAlerta()
  const [elegida, setElegida] = useState<number | null>(null)
  // El nombre no va en la dirección: al recargar sale de las filas, que son todas suyas
  const [buscado, setBuscado] = useState<Responsable | null>(null)
  const abridor = useRef<HTMLButtonElement | null>(null)
  const lista = useRef<HTMLElement>(null)

  // De la dirección y no de lo pintado: dos cambios seguidos no se pisan aunque la pantalla vaya atrasada
  const actuales = () => leerFiltros(new URLSearchParams(window.location.search), veTodas)
  const aplicar = (cambio: Parameters<typeof cambiarFiltros>[1]) => setUrl(escribirFiltros(cambiarFiltros(actuales(), cambio)))
  const irA = (page: number) => setUrl(escribirFiltros({ ...actuales(), page }))

  // Al atender la última alerta de la última página, esa página deja de existir
  const paginas = consulta.data && totalPaginas(consulta.data.total)
  const sobra = paginas !== undefined && filtros.page > paginas
  useEffect(() => {
    if (sobra) setUrl((actual) => ({ ...Object.fromEntries(actual), page: String(paginas) }), { replace: true })
  }, [sobra, paginas, setUrl])

  const sinNombre = t('Sin nombre disponible')
  const responsable = nombrarResponsable(filtros.responsable, buscado, consulta.data?.items[0], sinNombre)
  const filtrado = Object.keys(escribirFiltros({ ...filtros, page: 1 })).length > 0

  const columnas: ColumnaTabla<AlertaGestion>[] = [
    {
      id: 'regla',
      titulo: t('Qué pasó'),
      celda: (alerta) => (
        <div className="flex max-w-48 flex-col items-start gap-1">
          <span className="font-medium">{nombreRegla(alerta.codigoRegla, alerta.nombreRegla, t)}</span>
          {!alerta.vigente && <InsigniaEstado tono="exito">{t('Ya se corrigió')}</InsigniaEstado>}
        </div>
      ),
    },
    { id: 'objeto', titulo: t('Dónde'), celda: (alerta) => alerta.descripcion },
    { id: 'valor', titulo: t('Valor observado'), derecha: true, celda: (alerta) => <span className="whitespace-nowrap">{valorConUnidad(alerta.valorObservado, alerta.unidad, idioma, t)}</span> },
    { id: 'limite', titulo: t('Límite aplicado'), derecha: true, celda: (alerta) => <span className="whitespace-nowrap">{valorConUnidad(alerta.umbralAplicado, alerta.unidad, idioma, t)}</span> },
    { id: 'responsable', titulo: t('Responsable'), celda: (alerta) => alerta.nombreResponsable ?? <span className="text-muted-foreground">{sinNombre}</span> },
    { id: 'estado', titulo: t('Estado'), celda: (alerta) => <InsigniaEstado tono={TONO_ESTADO[alerta.estado]}>{t(NOMBRE_ESTADO[alerta.estado])}</InsigniaEstado> },
    { id: 'creada', titulo: t('Detectada'), celda: (alerta) => fechaHora(alerta.creadaUtc, idioma) },
    {
      id: 'acciones',
      titulo: t('Acciones'),
      celda: (alerta) => (
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-label={t('Ver el detalle de la alerta #{id}', { id: alerta.idAlerta })}
          onClick={(evento) => {
            abridor.current = evento.currentTarget
            setElegida(alerta.idAlerta)
          }}
        >
          <Eye aria-hidden className="size-4" />
          {t('Detalle')}
        </Button>
      ),
    },
  ]

  return (
    <section ref={lista} tabIndex={-1} aria-label={t('Bandeja de alertas')} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 outline-none">
      <TablaPaginada
        etiqueta={t('Alertas de gestión')}
        columnas={columnas}
        filas={sobra ? [] : (consulta.data?.items ?? [])}
        claveFila={(alerta) => alerta.idAlerta}
        filtros={
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="alertas-gestion-regla">{t('Tipo de alerta')}</Label>
              <select id="alertas-gestion-regla" className={SELECT} value={filtros.regla} onChange={(e) => aplicar({ regla: e.target.value as FiltrosAlertas['regla'] })}>
                <option value="">{t('Todas')}</option>
                {CODIGOS_REGLA.map((codigo) => <option key={codigo} value={codigo}>{t(NOMBRE_REGLA[codigo])}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="alertas-gestion-estado">{t('Estado')}</Label>
              <select id="alertas-gestion-estado" className={SELECT} value={filtros.estado} onChange={(e) => aplicar({ estado: e.target.value as FiltrosAlertas['estado'] })}>
                <option value="abiertas">{t('Sin atender')}</option>
                {ESTADOS_ALERTA_GESTION.map((estado) => <option key={estado} value={estado}>{t(NOMBRE_ESTADO[estado])}</option>)}
                <option value="todas">{t('Todas')}</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="alertas-gestion-antiguedad">{t('Antigüedad')}</Label>
              <select
                id="alertas-gestion-antiguedad"
                className={SELECT}
                value={filtros.antiguedad ?? ''}
                onChange={(e) => aplicar({ antiguedad: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">{t('Cualquiera')}</option>
                {ANTIGUEDADES.map((dias) => <option key={dias} value={dias}>{dias === 1 ? t('Hace 1 día o más') : t('Hace {dias} días o más', { dias })}</option>)}
              </select>
            </div>
            {veTodas && (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="alertas-gestion-mias">{t('A cargo de')}</Label>
                  <select id="alertas-gestion-mias" className={SELECT} value={filtros.mias ? 'mias' : 'todas'} onChange={(e) => aplicar({ mias: e.target.value === 'mias' })}>
                    <option value="todas">{t('Todas')}</option>
                    <option value="mias">{t('Mías')}</option>
                  </select>
                </div>
                <div className="flex min-w-0 flex-col gap-1.5">
                  <Label htmlFor="alertas-gestion-responsable">{t('Responsable')}</Label>
                  <SelectorResponsable
                    id="alertas-gestion-responsable"
                    valor={responsable}
                    onCambiar={(nuevo) => {
                      setBuscado(nuevo)
                      aplicar({ responsable: nuevo && { tipo: nuevo.tipo, id: nuevo.id } })
                    }}
                  />
                </div>
              </>
            )}
            {filtrado && <Button type="button" variant="outline" className="h-9 self-end justify-self-start" onClick={() => setUrl({})}>{t('Limpiar filtros')}</Button>}
          </div>
        }
        paginacion={paginas === undefined ? undefined : {
          resumen: t('Página {page} de {totalPaginas} · {total} alertas', { page: Math.min(filtros.page, paginas), totalPaginas: paginas, total: consulta.data?.total ?? 0 }),
          page: filtros.page,
          totalPaginas: paginas,
          ocupado: consulta.isFetching,
          onCambiar: irA,
        }}
        estado={{
          cargando: consulta.isPending || sobra,
          error: errorTraducido(consulta.error, t),
          reintentar: () => void consulta.refetch(),
          vacio: filtrado
            ? { titulo: t('No hay alertas con esos filtros'), descripcion: t('Prueba con otro tipo, estado o antigüedad.') }
            : { titulo: t('No hay alertas sin atender'), descripcion: t('Cuando una regla detecte algo, aparecerá aquí.') },
        }}
        anchoMinimo="min-w-[960px]"
      />

      <Dialog open={elegida !== null} onOpenChange={(abierto) => { if (!abierto && !enviando) setElegida(null) }}>
        <DialogContent
          showCloseButton={!enviando}
          className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-2xl"
          onEscapeKeyDown={conservarConListaAbierta}
          onCloseAutoFocus={(evento) => {
            evento.preventDefault()
            // La fila pudo salir de la lista al atenderla
            const destino = abridor.current?.isConnected ? abridor.current : lista.current
            destino?.focus()
          }}
        >
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-heading">{t('Alerta #{id}', { id: elegida ?? '' })}</DialogTitle>
            <DialogDescription>{t('Datos de la alerta y quién la ha gestionado. Fechas en hora de Ecuador.')}</DialogDescription>
          </DialogHeader>
          {elegida !== null && <DetalleAlerta key={elegida} idAlerta={elegida} />}
        </DialogContent>
      </Dialog>
    </section>
  )
}

function nombrarResponsable(filtro: FiltrosAlertas['responsable'], buscado: Responsable | null, fila: AlertaGestion | undefined, sinNombre: string): Responsable | null {
  if (!filtro) return null
  const conocido = [buscado, fila && responsableDe(fila, sinNombre)].find((r) => r?.tipo === filtro.tipo && r.id === filtro.id)
  return conocido ?? { ...filtro, nombre: sinNombre }
}
