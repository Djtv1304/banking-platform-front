import { Fragment, useId, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { CalendarPlus, Settings2 } from 'lucide-react'
import { Link } from 'react-router'

import { useAuthStore } from '@/features/auth'
import { useTiposCredito } from '@/features/catalogos'
import { Aprobadores } from '@/features/credito/Aprobadores'
import {
  consultarConfiguracion, consultarPolitica, proponerPolitica, type Configuracion, type Fila, type Politica,
} from '@/features/credito/configuracion.api'
import {
  CAMPOS, CLASES, DE_APROBACION, ENTRADA, ETIQUETA, LISTA, nuevaFila, POR_SUBPRODUCTO, SECCION, SOLO_GENERAL, type Campo, type Clase,
} from '@/features/credito/configuracion.campos'
import { fechaAdmitida, useFechaCorta } from '@/features/credito/fechas'
import { FechaVigencia } from '@/features/credito/FechaVigencia'
import { AvisoAlcanzable, NombreAprobador, SelectorOficina, SimulacionVigente } from '@/features/credito/NivelesAprobacion'
import { revisarEscalamientos, revisarNiveles, siguienteDesde } from '@/features/credito/niveles'
import { errorCredito } from '@/features/credito/presentacion'
import { SimulacionNivel } from '@/features/credito/SimulacionNivel'
import { SolicitudConfiguracion } from '@/features/credito/SolicitudConfiguracion'
import { listarProductos } from '@/features/organizacion/api/productos.api'
import { LineaVigencias } from '@/features/organizacion/components/LineaVigencias'
import { formatCurrency } from '@/shared/i18n/formats'
import type { Language } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import {
  Aviso, AvisoRequiereAprobacion, Button, Cargando, InsigniaEstado, Input, PanelPestana, Pestanas, TablaPaginada, type ColumnaTabla,
} from '@/shared/ui'

type Grupo = 'productos' | 'aprobacion' | 'cartera' | 'politica'
type Vista = 'vigente' | 'aprobadores' | 'historial' | 'simulacion'

const CLASES_GRUPO: Record<'productos' | 'cartera', readonly Clase[]> = {
  productos: ['tasas', 'seguros', 'impuestos', 'condiciones'],
  cartera: ['recargos', 'bandas', 'categorias'],
}

const revisiones: Partial<Record<Clase, typeof revisarNiveles>> = { niveles: revisarNiveles, escalamientos: revisarEscalamientos }

function mostrar(campo: Campo, valor: unknown, localize: (source: string) => string, language: Language) {
  if (valor == null) return '—'
  if (/^(garanteM|m)onto/.test(campo.clave) && Number.isFinite(Number(valor))) return formatCurrency(language, Number(valor), 'USD')
  if (typeof valor === 'boolean') return localize(valor ? 'Sí' : 'No')
  if (campo.tipo === 'sistemas' && Array.isArray(valor)) return valor.map(sistema => sistema === 'FRANCES' ? localize('Francés') : sistema === 'ALEMAN' ? localize('Alemán') : String(sistema)).join(', ')
  if (campo.tipo === 'opcion' && typeof valor === 'string' && campo.opciones?.includes(valor)) return localize(campo.textos?.[valor] ?? valor)
  if (Array.isArray(valor)) return valor.join(', ')
  return String(valor)
}

/** Las clases de aprobación omiten lo que no aplica a la fila; las demás muestran todas sus columnas. */
function ResumenFila({ clase, fila }: { clase: Clase; fila: Fila }) {
  const language = useLanguage()
  const localize = useTranslateKnown()
  const campos = CAMPOS[clase].filter(c => !DE_APROBACION.includes(clase) || (clase === 'niveles' && !c.omitirVacio) || fila[c.clave] != null)
  return campos.map((c, i) => <Fragment key={c.clave}>
    {i > 0 && ' · '}{localize(c.etiqueta)} {c.tipo === 'usuario' ? <NombreAprobador id={Number(fila[c.clave])} /> : mostrar(c, fila[c.clave], localize, language)}
  </Fragment>)
}

function CampoFila({ campo, valor, cambiar }: {
  campo: Campo
  valor: unknown
  cambiar: (valor: unknown) => void
}) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  if (campo.tipo === 'sistemas') {
    const sistemas = Array.isArray(valor) ? valor : []
    return <fieldset className="grid gap-1">
      <legend>{localize(campo.etiqueta)}</legend>
      {[['FRANCES', 'Francés'], ['ALEMAN', 'Alemán']].map(([codigo, etiqueta]) =>
        <label key={codigo} className="flex items-center gap-2">
          <input type="checkbox" checked={sistemas.includes(codigo)} onChange={e => cambiar(e.target.checked ? [...sistemas, codigo] : sistemas.filter(s => s !== codigo))} />
          {localize(etiqueta)}
        </label>,
      )}
    </fieldset>
  }
  if (campo.tipo === 'agencia') return <SelectorOficina etiqueta={localize(campo.etiqueta)} valor={String(valor ?? '')} cambiar={cambiar} />
  if (campo.tipo === 'booleano') {
    return <label className="flex items-center gap-2"><input type="checkbox" checked={valor === true} onChange={e => cambiar(e.target.checked)} />{localize(campo.etiqueta)}</label>
  }
  return <label className={`grid content-start gap-2 ${ETIQUETA}`}>
    {localize(campo.etiqueta)}
    {campo.tipo === 'opcion'
      ? <select className={LISTA} value={String(valor ?? '')} onChange={e => cambiar(e.target.value)}>
          {campo.opcional && <option value="">{t("Sin definir")}</option>}
          {campo.opciones?.map(o => <option key={o} value={o}>{localize(campo.textos?.[o] ?? o)}</option>)}
        </select>
      : <Input
          required={!campo.opcional}
          className={ENTRADA}
          inputMode={campo.tipo === 'decimal' ? 'decimal' : campo.tipo === 'entero' ? 'numeric' : undefined}
          pattern={campo.tipo === 'decimal' ? '[0-9]+([.,][0-9]+)?' : campo.tipo === 'entero' ? '[0-9]+' : undefined}
          value={String(valor ?? '')}
          onChange={e => cambiar(e.target.value)}
        />}
  </label>
}

function Propuesta({ clase, alcance, fecha, ultima, inicial, enviada, descartar }: {
  clase: Clase
  alcance: number
  fecha: string
  ultima?: string
  inicial: Fila[]
  enviada: (idSolicitud: number) => void
  descartar: () => void
}) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const [filas, setFilas] = useState(() => inicial.length ? inicial : [nuevaFila(clase)])
  const [tocado, setTocado] = useState(false)
  const revision = revisiones[clase]?.(filas)
  function cambiarFilas(nuevas: Fila[]) {
    setTocado(true)
    setFilas(nuevas)
  }
  function agregarFila() {
    const fila = nuevaFila(clase)
    if (clase === 'niveles' && filas.length) fila.montoDesde = siguienteDesde(filas.at(-1)?.montoHasta)
    setFilas([...filas, fila])
  }

  return <SolicitudConfiguracion titulo={`${t("Programar versión de")} ${localize(CLASES[clase]).toLowerCase()}`}
    clase={clase} alcance={alcance} fecha={fecha} ultima={ultima} filas={filas} invalida={tocado && !!revision?.error}
    alIntentar={() => { setTocado(true); return !revision?.error }} enviada={enviada} descartar={descartar}
    acciones={clase !== 'condiciones' && <Button type="button" variant="outline" size="lg" className="px-4" disabled={filas.length >= 100} onClick={agregarFila}>{t("Añadir fila")}</Button>}>
    {clase === 'niveles' && <p className="text-sm text-muted-foreground">{t('Empieza en USD 0. Cada rango incluye ambos extremos y el siguiente empieza un centavo después. Si el último rango tiene tope, los montos superiores pasan al Consejo de Administración.')}</p>}
    {clase === 'escalamientos' && <p className="text-sm text-muted-foreground">{t('Cada criterio solo puede subir el nivel o las firmas. Los créditos de personas sujetas a cupo o vinculadas siempre van al Consejo de Administración, aunque no agregues su fila.')}</p>}
    {filas.map((fila, i) => <fieldset key={i} className="grid min-w-0 gap-3 rounded-xl border border-border p-3 sm:p-4">
      <legend className="px-2 font-medium">{t("Fila")} {i + 1}</legend>
      <div className={clase === 'niveles' ? "grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-5" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"}>{CAMPOS[clase].filter(c => c.aplica?.(fila) !== false).map(c =>
        <CampoFila key={c.clave} campo={c} valor={fila[c.clave]} cambiar={valor => cambiarFilas(filas.map((f, j) => j === i ? { ...f, [c.clave]: valor } : f))} />,
      )}</div>
      {clase !== 'condiciones' && <Button type="button" variant="ghost" className="w-fit" onClick={() => cambiarFilas(filas.filter((_, j) => i !== j))}>{t("Quitar fila")}</Button>}
    </fieldset>)}
    {clase === 'niveles' && revision && <SimulacionNivel revision={revision} />}
    {(clase === 'niveles' || clase === 'escalamientos') && <AvisoAlcanzable filas={filas} />}
    {tocado && revision?.error && <Aviso tono="error">{t(revision.error, { fila: revision.fila })}</Aviso>}
    {clase !== 'niveles' && filas.length === 0 && <Aviso>{t("La versión dejará este conjunto vacío desde su vigencia.")}</Aviso>}
  </SolicitudConfiguracion>
}

function Vigente({ clase, alcance, datos, puedeEditar }: { clase: Clase; alcance: number; datos: Configuracion; puedeEditar: boolean }) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const language = useLanguage()
  const corta = useFechaCorta()
  const [editando, setEditando] = useState(false)
  const [solicitud, setSolicitud] = useState<number | null>(null)
  const programada = datos.versiones.find(v => v.vigenciaDesde > datos.fechaConsulta)
  const vigente = datos.versiones.find(v => v.vigenciaDesde <= datos.fechaConsulta && (!v.vigenciaHasta || v.vigenciaHasta >= datos.fechaConsulta))
  const heredada = !vigente && !!datos.baseHeredada?.length
  const filas = vigente?.filas ?? datos.baseHeredada ?? []
  const porConfirmar = vigente ? vigente.porConfirmar : heredada && datos.basePorConfirmar
  const columnas: ColumnaTabla<{ fila: Fila; indice: number }>[] = CAMPOS[clase]
    // En las clases de aprobación, una columna sin datos en ninguna fila solo quita espacio
    .filter(c => !(c.omitirVacio || c.aplica) || filas.some(fila => fila[c.clave] != null))
    .map(c => ({ id: c.clave, titulo: localize(c.etiqueta), celda: ({ fila }) => <span className="block max-w-64 break-words">{mostrar(c, fila[c.clave], localize, language)}</span> }))

  return <div className="grid min-w-0 grid-cols-1 gap-4">
    <section className={SECCION}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-heading">{localize(CLASES[clase])}
            <InsigniaEstado icono={null} tono={vigente ? 'exito' : 'neutro'}>{vigente ? t('Vigente') : heredada ? t('Heredada') : t('Sin versión vigente')}</InsigniaEstado>
          </h2>
          {(vigente || porConfirmar) && <p className="text-sm text-muted-foreground">
            {vigente && t('Versión {id} · Desde el {fecha}', { id: vigente.idConfiguracion, fecha: corta(vigente.vigenciaDesde) })} {porConfirmar && t("· A confirmar")}
          </p>}
        </div>
        {puedeEditar && !editando && solicitud === null && <Button type="button" variant="outline" size="lg" className="px-4" onClick={() => setEditando(true)}><CalendarPlus aria-hidden />{t('Programar nueva versión')}</Button>}
      </div>
      {programada && <Aviso>{t('Hay una versión programada desde el {fecha}. Los cambios nuevos parten de ella.', { fecha: corta(programada.vigenciaDesde) })}</Aviso>}
      {vigente || heredada
        ? <TablaPaginada etiqueta={localize(CLASES[clase])} columnas={columnas} filas={filas.map((fila, indice) => ({ fila, indice }))} claveFila={({ indice }) => indice}
            anchoMinimo="min-w-[640px]" estado={{ vacio: { titulo: t('No hay filas en la configuración vigente.') } }} />
        : <Aviso>{t("Este alcance todavía no tiene una versión propia.")}</Aviso>}
    </section>
    {solicitud !== null && <AvisoRequiereAprobacion idSolicitud={solicitud} />}
    {editando && <Propuesta clase={clase} alcance={alcance} fecha={datos.fechaConsulta} ultima={datos.versiones[0]?.vigenciaDesde} inicial={datos.versiones[0]?.filas ?? datos.baseHeredada ?? []}
      enviada={idSolicitud => { setSolicitud(idSolicitud); setEditando(false) }} descartar={() => setEditando(false)} />}
  </div>
}

function Historial({ datos, clase }: { datos: Configuracion; clase: Clase }) {
  const localize = useTranslateKnown()
  const t = useTranslate()
  if (!datos.versiones.length) return <Aviso>{t("Este alcance todavía no tiene una versión propia.")}</Aviso>
  // Quién la pidió y con qué motivo constan en la solicitud aprobada
  const solicitudes = new Map(datos.versiones.map(v => [v.idConfiguracion, v.idSolicitud]))
  return <LineaVigencias acciones={!DE_APROBACION.includes(clase) ? undefined : ({ id }) => solicitudes.get(id) != null
    && <Button asChild variant="outline" size="lg" className="h-auto min-h-9 w-fit px-3 whitespace-normal"><Link to={`/aprobaciones/${solicitudes.get(id)}`}>{t('Ver quién la solicitó y el motivo')}</Link></Button>} eventos={datos.versiones.map(v => {
    const estado = v.vigenciaDesde > datos.fechaConsulta ? t('Programada')
      : v.vigenciaHasta && v.vigenciaHasta < datos.fechaConsulta ? t('Histórica') : t('Vigente')
    return {
      id: v.idConfiguracion,
      titulo: t('{clase} · Versión {id}', { clase: localize(CLASES[clase]), id: v.idConfiguracion }),
      desde: v.vigenciaDesde,
      hasta: v.vigenciaHasta,
      estado: v.porConfirmar ? `${estado} ${t("· A confirmar")}` : estado,
      responsable: v.idSolicitud ? `${t("Solicitud")} #${v.idSolicitud}` : t("Sistema"),
      valores: Object.fromEntries(v.filas.map((fila, i) => [
        `${t("Fila")} ${i + 1}`, <ResumenFila key={i} clase={clase} fila={fila} />,
      ])),
    }
  })} />
}

function Configurar({ clase, alcance, puedeEditar, vista }: { clase: Clase; alcance: number; puedeEditar: boolean; vista: Vista }) {
  const t = useTranslate()
  const consulta = useQuery({
    queryKey: ['credito', 'configuracion', clase, alcance],
    queryFn: ({ signal }) => consultarConfiguracion(clase, alcance, signal),
  })
  if (consulta.isPending) return <Cargando texto={t("Cargando vigencias…")} />
  if (consulta.isError) return <Aviso tono="error">{errorCredito(t, consulta.error)}</Aviso>
  const datos = consulta.data
  if (vista === 'historial') return <Historial datos={datos} clase={clase} />
  if (vista === 'simulacion') return <SimulacionVigente alcance={alcance} fecha={datos.fechaConsulta} />
  if (vista === 'aprobadores') return <Aprobadores datos={datos} puedeEditar={puedeEditar} />
  return <Vigente clase={clase} alcance={alcance} datos={datos} puedeEditar={puedeEditar} />
}

function FormularioPolitica({ parametro, fecha }: { parametro: Politica['parametros'][number]; fecha: string }) {
  const t = useTranslate()
  const [valor, setValor] = useState(parametro.valor ?? '')
  const [vigencia, setVigencia] = useState(fecha)
  const propuesta = useMutation({ mutationFn: () => proponerPolitica(parametro.clave, valor.replace(',', '.'), vigencia) })
  if (propuesta.data) return <AvisoRequiereAprobacion idSolicitud={propuesta.data.idSolicitud} />
  return <form className="mt-4 grid gap-4" onSubmit={e => { e.preventDefault(); if (fechaAdmitida(vigencia, fecha) && !propuesta.isPending) propuesta.mutate() }}>
    <label className="grid gap-2 text-sm font-semibold text-heading">{t("Valor")} {parametro.unidad && `(${parametro.unidad})`}<Input required className={ENTRADA} value={valor} onChange={e => setValor(e.target.value)} /></label>
    <FechaVigencia etiqueta={t("Inicio de vigencia")} valor={vigencia} cambiar={setVigencia} minima={fecha} />
    {propuesta.isError && <Aviso tono="error">{errorCredito(t, propuesta.error)}</Aviso>}
    <Button type="submit" size="lg" className="w-fit px-4" disabled={propuesta.isPending || !fechaAdmitida(vigencia, fecha)}>{t("Solicitar aprobación")}</Button>
  </form>
}

function Politicas() {
  const t = useTranslate()
  const [texto, setTexto] = useState('')
  // Mientras se escribe la fecha se conserva la última consulta válida
  const [fecha, setFecha] = useState('')
  const consulta = useQuery({
    queryKey: ['credito', 'politica', fecha],
    queryFn: ({ signal }) => consultarPolitica(fecha, signal),
  })
  const datos = consulta.data
  return <>
    <FechaVigencia etiqueta={t("Consultar vigencia al")} valor={texto} opcional cambiar={valor => { setTexto(valor); if (!valor || fechaAdmitida(valor)) setFecha(valor) }} />
    {consulta.isPending && <Cargando texto={t("Cargando política…")} />}
    {consulta.isError && <Aviso tono="error">{errorCredito(t, consulta.error)}</Aviso>}
    {datos?.parametros.map(p => <details key={p.clave} className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <summary className="cursor-pointer font-medium">{p.descripcion} · {p.valor ?? t("Sin valor vigente")} {p.porConfirmar && t("· A confirmar")}</summary>
      <FormularioPolitica key={`${p.clave}:${fecha}`} parametro={p} fecha={datos.fechaContable} />
    </details>)}
  </>
}

function SelectorTipo({ valor, cambiar }: { valor: number; cambiar: (valor: number) => void }) {
  const t = useTranslate()
  const tipos = useTiposCredito()
  return <div className="grid gap-2">
    <label className="grid max-w-md gap-2 text-sm font-semibold text-heading">{t("Tipo de crédito")}
      <select className={LISTA} value={valor} onChange={e => cambiar(Number(e.target.value))}>
        <option value={0}>{t("General")}</option>
        {tipos.data?.map(tipo => <option key={tipo.idTipoCredito} value={tipo.idTipoCredito}>{tipo.nombre}</option>)}
      </select>
    </label>
    <p className="text-sm text-muted-foreground">{t("Consulta la regla general o la versión de un tipo de crédito.")}</p>
    {tipos.isError && <Aviso tono="error">{errorCredito(t, tipos.error)}</Aviso>}
  </div>
}

function SelectorSubproducto({ valor, cambiar }: { valor: number; cambiar: (valor: number) => void }) {
  const t = useTranslate()
  const productos = useQuery({ queryKey: ['credito', 'productos'], queryFn: listarProductos })
  const deCredito = (productos.data ?? []).filter(p => p.tipoProducto === 'Credito')
    .map(p => ({ ...p, subproductos: p.subproductos.filter(s => s.estadoCatalogo !== 'Retirado') }))
  if (productos.isPending) return <Cargando texto={t("Cargando modelos comerciales…")} />
  if (productos.isError) return <Aviso tono="error">{errorCredito(t, productos.error)}</Aviso>
  return <div className="grid gap-2">
    <label className="grid max-w-md gap-2 text-sm font-semibold text-heading">{t("Modelo comercial (subproducto)")}
      <select className={LISTA} value={valor} onChange={e => cambiar(Number(e.target.value))}>
        <option value={0}>{t("Seleccionar modelo")}</option>
        {deCredito.map(p => <optgroup key={p.idProducto} label={p.nombreProducto}>
          {p.subproductos.map(s => <option key={s.idSubProducto} value={s.idSubProducto}>{s.nombreSubProducto}</option>)}
        </optgroup>)}
      </select>
    </label>
    <p className="text-sm text-muted-foreground">{t("Cada versión aplica al subproducto seleccionado.")}</p>
    {!deCredito.some(p => p.subproductos.length) && <Aviso>{t("No hay modelos comerciales de crédito disponibles.")}</Aviso>}
  </div>
}

/** Productos y cartera: una pestaña por clase y, dentro, lo vigente separado del historial. */
function CategoriasGrupo({ grupo, puedeEditar }: { grupo: 'productos' | 'cartera'; puedeEditar: boolean }) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const id = useId()
  const [clase, setClase] = useState<Clase>(CLASES_GRUPO[grupo][0])
  const [vista, setVista] = useState<Vista>('vigente')
  const [alcance, setAlcance] = useState(0)
  const usaSubproducto = POR_SUBPRODUCTO.includes(clase)
  return <div className="grid min-w-0 grid-cols-1 gap-5">
    <Pestanas id={id} etiqueta={t('Categoría')} activa={clase} onCambiar={setClase}
      pestanas={CLASES_GRUPO[grupo].map(codigo => ({ id: codigo, texto: localize(CLASES[codigo]) }))} />
    <PanelPestana id={id} valor={clase}><div className="grid min-w-0 grid-cols-1 gap-5">
      {usaSubproducto ? <SelectorSubproducto valor={alcance} cambiar={setAlcance} /> : <SelectorTipo valor={alcance} cambiar={setAlcance} />}
      {(!usaSubproducto || alcance > 0) && <>
        <Pestanas id={`${id}-vista`} etiqueta={t('Vistas de la configuración')} activa={vista} onCambiar={setVista}
          pestanas={[{ id: 'vigente', texto: t('Configuración vigente') }, { id: 'historial', texto: t('Historial') }]} />
        {(['vigente', 'historial'] as const).map(v => <PanelPestana key={v} id={`${id}-vista`} valor={v} oculto={v !== vista}>
          <Configurar key={`${clase}:${alcance}`} clase={clase} alcance={alcance} vista={v} puedeEditar={puedeEditar} />
        </PanelPestana>)}
      </>}
    </div></PanelPestana>
  </div>
}

/** Quién aprueba cada crédito: reglas vigentes, personas, historial y simulación. */
function Aprobacion({ puedeEditar }: { puedeEditar: boolean }) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const id = useId()
  const [vista, setVista] = useState<Vista>('vigente')
  const [tipo, setTipo] = useState(0)
  const [historial, setHistorial] = useState<Clase>('niveles')
  const puedeSimular = useAuthStore(s => s.user?.permisos.includes('prd-consultar') ?? false)
  const vistas: { id: Vista; texto: string }[] = [
    { id: 'vigente', texto: t('Configuración vigente') },
    { id: 'aprobadores', texto: t('Aprobadores') },
    { id: 'historial', texto: t('Historial') },
    ...(puedeSimular ? [{ id: 'simulacion' as const, texto: t('Simulación') }] : []),
  ]
  const alcanceHistorial = SOLO_GENERAL.includes(historial) ? 0 : tipo
  // Los paneles siguen montados: consultar otra vista no descarta un borrador sin enviar
  const panel = (valor: Vista) => ({ id, valor, oculto: valor !== vista })
  return <div className="grid min-w-0 grid-cols-1 gap-5">
    <Pestanas id={id} etiqueta={t('Vistas de la configuración')} activa={vista} onCambiar={setVista} pestanas={vistas} />
    {vista === 'aprobadores' || (vista === 'historial' && SOLO_GENERAL.includes(historial))
      ? <p className="text-sm text-muted-foreground">{t("Alcance institucional.")}</p>
      : <SelectorTipo valor={tipo} cambiar={setTipo} />}
    <PanelPestana {...panel('vigente')}><div className="grid min-w-0 grid-cols-1 gap-5">
      {(['niveles', 'escalamientos'] as const).map(clase => <Configurar key={`${clase}:${tipo}`} clase={clase} alcance={tipo} vista="vigente" puedeEditar={puedeEditar} />)}
    </div></PanelPestana>
    <PanelPestana {...panel('aprobadores')}><Configurar clase="aprobadores" alcance={0} vista="aprobadores" puedeEditar={puedeEditar} /></PanelPestana>
    <PanelPestana {...panel('historial')}><div className="grid min-w-0 grid-cols-1 gap-5">
      <label className="grid max-w-md gap-2 text-sm font-semibold text-heading">{t('Historial de')}
        <select className={LISTA} value={historial} onChange={e => setHistorial(e.target.value as Clase)}>
          {DE_APROBACION.map(codigo => <option key={codigo} value={codigo}>{localize(CLASES[codigo])}</option>)}
        </select>
      </label>
      <Configurar key={`${historial}:${alcanceHistorial}`} clase={historial} alcance={alcanceHistorial} vista="historial" puedeEditar={false} />
    </div></PanelPestana>
    {puedeSimular && <PanelPestana {...panel('simulacion')}><Configurar key={tipo} clase="niveles" alcance={tipo} vista="simulacion" puedeEditar={false} /></PanelPestana>}
  </div>
}

export function ConfiguracionCreditoPage() {
  const t = useTranslate()
  const id = useId()
  const [grupo, setGrupo] = useState<Grupo>('productos')
  const esAdmin = useAuthStore(s => s.user?.roles.includes('ADMIN') ?? false)
  const tienePermiso = useAuthStore(s => s.user?.permisos.includes('prd-condicion') ?? false)
  const puedeEditar = esAdmin && tienePermiso
  const grupos: { id: Grupo; texto: string }[] = [
    { id: 'productos', texto: t('Productos y condiciones') },
    { id: 'aprobacion', texto: t('Aprobación') },
    { id: 'cartera', texto: t('Mora y cartera') },
    ...(esAdmin ? [{ id: 'politica' as const, texto: t('Política de crédito') }] : []),
  ]

  return <main className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold text-heading">{t("Configuración de créditos")}</h1>
      {esAdmin && <Button asChild variant="outline" size="lg" className="px-4">
        <Link to="/parametros" title={t("Administrar parámetros institucionales, incluido el débito parcial")}><Settings2 aria-hidden />{t('Parámetros institucionales')}</Link>
      </Button>}
    </div>
    <Pestanas id={id} etiqueta={t('Categorías de configuración')} activa={grupo} onCambiar={setGrupo} pestanas={grupos} />
    <PanelPestana id={id} valor={grupo}>
      {grupo === 'politica' ? <div className="grid min-w-0 grid-cols-1 gap-4"><p className="text-sm text-muted-foreground">{t("Alcance institucional.")}</p><Politicas /></div>
        : grupo === 'aprobacion' ? <Aprobacion puedeEditar={puedeEditar} />
        : <CategoriasGrupo key={grupo} grupo={grupo} puedeEditar={puedeEditar} />}
    </PanelPestana>
  </main>
}
