import { useId, useState, type FormEvent } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'

import type { Configuracion, Fila } from '@/features/credito/configuracion.api'
import { ENTRADA, ETIQUETA, LISTA, nuevaFila, ORGANOS, SECCION } from '@/features/credito/configuracion.campos'
import { useFechaCorta } from '@/features/credito/fechas'
import { NombreAprobador } from '@/features/credito/NivelesAprobacion'
import { revisarAprobador } from '@/features/credito/niveles'
import { organoCredito } from '@/features/credito/presentacion'
import { SelectorAprobador } from '@/features/credito/SelectorAprobador'
import { SolicitudConfiguracion } from '@/features/credito/SolicitudConfiguracion'
import { formatCurrency } from '@/shared/i18n/formats'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { centavosDeTexto, formatearCentavos } from '@/shared/lib/monto'
import { useNombreAprobador } from '@/features/credito/useNombreAprobador'
import {
  Aviso, AvisoRequiereAprobacion, Button, Checkbox, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
  Input, Label, MontoInput, TablaPaginada, type ColumnaTabla,
} from '@/shared/ui'

const tieneTope = (fila: Fila) => fila.montoMaximo != null && fila.montoMaximo !== ''

function AccionesFila({ id, editar, quitar }: { id: number; editar: () => void; quitar: () => void }) {
  const t = useTranslate()
  const nombre = useNombreAprobador(id)
  return <div className="flex justify-end gap-1">
    <Button type="button" variant="ghost" size="icon-lg" aria-label={t('Editar a {nombre}', { nombre })} title={t('Editar')} onClick={editar}><Pencil aria-hidden /></Button>
    <Button type="button" variant="ghost" size="icon-lg" aria-label={t('Quitar a {nombre}', { nombre })} title={t('Quitar')} onClick={quitar}><Trash2 aria-hidden /></Button>
  </div>
}

function TablaAprobadores({ titulo, filas, editar, quitar }: {
  titulo: string
  filas: Fila[]
  editar?: (indice: number) => void
  quitar?: (indice: number) => void
}) {
  const t = useTranslate()
  const language = useLanguage()
  const columnas: ColumnaTabla<{ fila: Fila; indice: number }>[] = [
    { id: 'persona', titulo: t('Persona'), celda: ({ fila }) => <span className="font-medium"><NombreAprobador id={Number(fila.idUsuario)} /></span> },
    { id: 'nivel', titulo: t('Nivel'), derecha: true, celda: ({ fila }) => String(fila.nivelJerarquia) },
    { id: 'ponderacion', titulo: t('Ponderación'), derecha: true, celda: ({ fila }) => String(fila.ponderacion ?? 1) },
    { id: 'organo', titulo: t('Órgano'), celda: ({ fila }) => fila.organo ? organoCredito(t, String(fila.organo)) : t('Sin órgano') },
    { id: 'monto', titulo: t('Monto máximo'), derecha: true, celda: ({ fila }) => tieneTope(fila) ? formatCurrency(language, Number(fila.montoMaximo), 'USD') : t('Sin límite propio') },
    { id: 'sustento', titulo: t('Sustento'), celda: ({ fila }) => <span className="block max-w-64 break-words">{fila.sustento ? String(fila.sustento) : '—'}</span> },
  ]
  if (editar && quitar) columnas.push({
    id: 'acciones', titulo: t('Acciones'), derecha: true,
    celda: ({ fila, indice }) => <AccionesFila id={Number(fila.idUsuario)} editar={() => editar(indice)} quitar={() => quitar(indice)} />,
  })
  return <TablaPaginada etiqueta={titulo} columnas={columnas} filas={filas.map((fila, indice) => ({ fila, indice }))}
    claveFila={({ fila }) => String(fila.idUsuario)} anchoMinimo="min-w-[840px]"
    estado={{ vacio: { titulo: t('Todavía no hay aprobadores en esta lista.') } }} />
}

function DialogoAprobador({ inicial, otras, guardar, cerrar }: {
  inicial?: Fila
  otras: Fila[]
  guardar: (fila: Fila) => void
  cerrar: () => void
}) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const id = useId()
  // Se abre sin `DialogTrigger`: el foco vuelve a mano al botón que lo abrió
  const [origen] = useState(() => document.activeElement as HTMLElement | null)
  const [fila, setFila] = useState<Fila>(() => inicial
    ? { ...inicial, montoMaximo: tieneTope(inicial) ? formatearCentavos(Math.round(Number(inicial.montoMaximo) * 100)) : '' }
    : nuevaFila('aprobadores'))
  const [conTope, setConTope] = useState(() => !!inicial && tieneTope(inicial))
  const [intentado, setIntentado] = useState(false)
  const esGerencia = fila.organo === 'Gerencia'
  const limitado = esGerencia || conTope
  const centavos = centavosDeTexto(String(fila.montoMaximo ?? ''))
  const resultado: Fila = {
    ...fila,
    montoMaximo: limitado && centavos ? (centavos / 100).toFixed(2) : null,
    sustento: limitado ? fila.sustento : null,
  }
  const error = revisarAprobador(resultado, otras) ?? (limitado && !centavos ? 'El monto máximo debe ser mayor que cero.' as const : undefined)
  const poner = (clave: string) => (valor: unknown) => setFila(actual => ({ ...actual, [clave]: valor }))

  function aceptar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setIntentado(true)
    if (error) return
    guardar(resultado)
    cerrar()
  }

  return <Dialog open onOpenChange={abierto => !abierto && cerrar()}>
    <DialogContent className="max-h-[90svh] gap-5 overflow-y-auto p-6 sm:max-w-lg"
      onEscapeKeyDown={e => { if (document.activeElement?.getAttribute('aria-expanded') === 'true') e.preventDefault() }}
      onCloseAutoFocus={e => { e.preventDefault(); if (origen?.isConnected) origen.focus() }}>
      <DialogHeader>
        <DialogTitle className="text-lg font-semibold text-heading">{inicial ? t('Editar aprobador') : t('Añadir aprobador')}</DialogTitle>
        <DialogDescription>{t('Los cambios quedan en el borrador hasta que solicites la aprobación.')}</DialogDescription>
      </DialogHeader>
      <form noValidate onSubmit={aceptar} className="grid min-w-0 gap-4">
        <SelectorAprobador etiqueta={t('Persona')} valor={String(fila.idUsuario ?? '')} cambiar={poner('idUsuario')}
          yaElegidas={new Set(otras.map(o => String(o.idUsuario)))} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid content-start gap-2"><Label htmlFor={`${id}-nivel`} className={ETIQUETA}>{t('Nivel del aprobador')}</Label>
            <Input id={`${id}-nivel`} inputMode="numeric" formatoNumerico="entero" maxLength={5} aria-required className={ENTRADA}
              value={String(fila.nivelJerarquia ?? '')} onChange={e => poner('nivelJerarquia')(e.target.value)} /></div>
          <div className="grid content-start gap-2"><Label htmlFor={`${id}-peso`} className={ETIQUETA}>{t('Ponderación de su firma')}</Label>
            <Input id={`${id}-peso`} inputMode="numeric" formatoNumerico="entero" maxLength={3} aria-required className={ENTRADA}
              value={String(fila.ponderacion ?? '')} onChange={e => poner('ponderacion')(e.target.value)} /></div>
        </div>
        <div className="grid gap-2"><Label htmlFor={`${id}-organo`} className={ETIQUETA}>{t('Órgano que integra')}</Label>
          <select id={`${id}-organo`} className={LISTA} value={String(fila.organo ?? '')} onChange={e => poner('organo')(e.target.value)}>
            <option value="">{t('Sin órgano')}</option>
            {Object.entries(ORGANOS).map(([codigo, nombre]) => <option key={codigo} value={codigo}>{localize(nombre)}</option>)}
          </select>
        </div>
        {esGerencia
          ? <p className="text-sm text-muted-foreground">{t('La Gerencia siempre requiere monto máximo y sustento.')}</p>
          : <Label className="flex items-center gap-2"><Checkbox checked={conTope} onCheckedChange={valor => setConTope(valor === true)} />{t('Limitar el monto que puede aprobar')}</Label>}
        {limitado && <>
          <div className="grid gap-2"><Label htmlFor={`${id}-monto`} className={ETIQUETA}>{t('Monto máximo que puede aprobar (USD)')}</Label>
            <MontoInput id={`${id}-monto`} aria-required className={`${ENTRADA} pl-7`} value={String(fila.montoMaximo ?? '')} onChange={poner('montoMaximo')} /></div>
          <div className="grid gap-2"><Label htmlFor={`${id}-sustento`} className={ETIQUETA}>{t('Sustento del monto máximo (estatuto, reglamento o asamblea)')}</Label>
            <Input id={`${id}-sustento`} maxLength={250} aria-required className={ENTRADA} value={String(fila.sustento ?? '')} onChange={e => poner('sustento')(e.target.value)} /></div>
        </>}
        {intentado && error && <Aviso tono="error">{t(error)}</Aviso>}
        <DialogFooter className="-mx-6 -mb-6 px-6">
          <Button type="button" variant="outline" size="lg" className="px-4" onClick={cerrar}>{t('Cancelar')}</Button>
          <Button type="submit" size="lg" className="px-4">{inicial ? t('Guardar en el borrador') : t('Añadir a la lista')}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}

/** Tabla de aprobadores: los cambios forman un borrador que se envía completo como versión nueva. */
export function Aprobadores({ datos, puedeEditar }: { datos: Configuracion; puedeEditar: boolean }) {
  const t = useTranslate()
  const corta = useFechaCorta()
  const [borrador, setBorrador] = useState<Fila[] | null>(null)
  const [dialogo, setDialogo] = useState<{ indice: number | null } | null>(null)
  const [solicitud, setSolicitud] = useState<number | null>(null)
  const programada = datos.versiones.find(v => v.vigenciaDesde > datos.fechaConsulta)
  const vigentes = datos.versiones.find(v => v.vigenciaDesde <= datos.fechaConsulta && (!v.vigenciaHasta || v.vigenciaHasta >= datos.fechaConsulta))?.filas ?? []
  const base = programada?.filas ?? vigentes
  const filas = borrador ?? base
  const editable = puedeEditar && solicitud === null
  const separadas = !!programada || !!borrador
  const titulo = borrador ? t('Borrador de aprobadores') : programada ? t('Aprobadores de la versión programada') : t('Aprobadores vigentes')

  function guardar(fila: Fila) {
    const indice = dialogo?.indice ?? null
    setBorrador(indice === null ? [...filas, fila] : filas.map((f, i) => i === indice ? fila : f))
  }

  return <div className="grid min-w-0 grid-cols-1 gap-5">
    {solicitud !== null && <AvisoRequiereAprobacion idSolicitud={solicitud} />}
    {separadas && <section className={SECCION}>
      <h2 className="text-lg font-semibold text-heading">{t('Aprobadores vigentes')}</h2>
      <TablaAprobadores titulo={t('Aprobadores vigentes')} filas={vigentes} />
    </section>}
    <section className={SECCION}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-heading">{titulo}</h2>
        {editable && <Button type="button" size="lg" className="px-4" disabled={filas.length >= 100} onClick={() => setDialogo({ indice: null })}><Plus aria-hidden />{t('Añadir aprobador')}</Button>}
      </div>
      {programada && <Aviso>{t('Hay una versión programada desde el {fecha}. Los cambios nuevos parten de ella.', { fecha: corta(programada.vigenciaDesde) })}</Aviso>}
      <p className="text-sm text-muted-foreground">{borrador
        ? t('Tienes cambios sin enviar. La lista vigente no cambia hasta que otra persona los apruebe.')
        : t('Desde su vigencia, solo aprueban las personas de esta lista. Incluye tantos miembros del Consejo de Administración como firmas se exijan. Cada persona aporta una sola firma, aunque su ponderación sea mayor.')}</p>
      <TablaAprobadores titulo={titulo} filas={filas} {...(editable && {
        editar: (indice: number) => setDialogo({ indice }),
        quitar: (indice: number) => setBorrador(filas.filter((_, i) => i !== indice)),
      })} />
    </section>
    {borrador && <SolicitudConfiguracion titulo={t('Enviar cambios a aprobación')} clase="aprobadores" alcance={0} fecha={datos.fechaConsulta} ultima={datos.versiones[0]?.vigenciaDesde} filas={borrador}
      enviada={idSolicitud => { setSolicitud(idSolicitud); setBorrador(null) }} descartar={() => setBorrador(null)}>
      {!borrador.length && <Aviso>{t('La versión dejará este conjunto vacío desde su vigencia.')}</Aviso>}
    </SolicitudConfiguracion>}
    {dialogo && <DialogoAprobador inicial={dialogo.indice === null ? undefined : filas[dialogo.indice]}
      otras={filas.filter((_, i) => i !== dialogo.indice)} guardar={guardar} cerrar={() => setDialogo(null)} />}
  </div>
}
