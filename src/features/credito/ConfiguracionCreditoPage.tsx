import { AvisoAlcanzable, NombreAprobador, SelectorAprobador, SelectorOficina, SimulacionVigente } from '@/features/credito/NivelesAprobacion'
import { revisarAprobadores, revisarEscalamientos, revisarNiveles, siguienteDesde } from '@/features/credito/niveles'
import { SimulacionNivel } from '@/features/credito/SimulacionNivel'
import { errorCredito } from '@/features/credito/presentacion'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Fragment, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery } from '@tanstack/react-query'

import { useAuthStore } from '@/features/auth'
import { useTiposCredito } from '@/features/catalogos'
import { listarProductos } from '@/features/organizacion/api/productos.api'
import { LineaVigencias } from '@/features/organizacion/components/LineaVigencias'
import { Aviso, AvisoRequiereAprobacion, Button, Cargando, Input } from '@/shared/ui'

import {
  consultarConfiguracion,
  consultarPolitica,
  proponerConfiguracion,
  proponerPolitica,
  type Configuracion,
  type Fila,
  type Politica,
} from '@/features/credito/configuracion.api'
import { CAMPOS, CLASES, POR_SUBPRODUCTO, SOLO_GENERAL, type Campo, type Clase } from '@/features/credito/configuracion.campos'

const control = 'min-h-9 w-full rounded-md border bg-background px-3 py-2 text-sm'
const gruposConfiguracion: { titulo: string; clases: Clase[] }[] = [
  { titulo: 'Productos y condiciones', clases: ['condiciones', 'tasas', 'seguros', 'impuestos'] },
  { titulo: 'Aprobación', clases: ['niveles', 'escalamientos', 'aprobadores'] },
  { titulo: 'Mora y cartera', clases: ['recargos', 'bandas', 'categorias'] },
]

const seccion = 'grid min-w-0 gap-4 rounded-xl border bg-card p-4'

const DE_APROBACION: readonly Clase[] = ['niveles', 'escalamientos', 'aprobadores']
const revisiones: Partial<Record<Clase, typeof revisarNiveles>> = {
  niveles: revisarNiveles, escalamientos: revisarEscalamientos, aprobadores: revisarAprobadores,
}

function mostrar(campo: Campo, valor: unknown, localize: (source: string) => string) {
  if (valor == null) return '—'
  if (typeof valor === 'boolean') return localize(valor ? 'Sí' : 'No')
  if (campo.tipo === 'sistemas' && Array.isArray(valor)) return valor.map(sistema => sistema === 'FRANCES' ? localize('Francés') : sistema === 'ALEMAN' ? localize('Alemán') : String(sistema)).join(', ')
  if (campo.tipo === 'opcion' && typeof valor === 'string' && campo.opciones?.includes(valor)) return localize(campo.textos?.[valor] ?? valor)
  if (Array.isArray(valor)) return valor.join(', ')
  return String(valor)
}

/** Las clases de aprobación omiten lo que no aplica a la fila; las demás muestran todas sus columnas. */
function ResumenFila({ clase, fila }: { clase: Clase; fila: Fila }) {
  const localize = useTranslateKnown()
  const campos = CAMPOS[clase].filter(c => !DE_APROBACION.includes(clase) || (clase === 'niveles' && !c.omitirVacio) || fila[c.clave] != null)
  return campos.map((c, i) => <Fragment key={c.clave}>
    {i > 0 && ' · '}{localize(c.etiqueta)} {c.tipo === 'usuario' ? <NombreAprobador id={Number(fila[c.clave])} /> : mostrar(c, fila[c.clave], localize)}
  </Fragment>)
}

function nuevaFila(clase: Clase): Fila {
  return Object.fromEntries(CAMPOS[clase].map(c => [c.clave, c.inicial ?? (c.tipo === 'sistemas' ? [] : c.opciones?.[0] ?? '')]))
}

function CampoFila({ campo, valor, cambiar, exigido }: {
  campo: Campo
  exigido: boolean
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
  if (campo.tipo === 'usuario') return <SelectorAprobador etiqueta={localize(campo.etiqueta)} valor={String(valor ?? '')} cambiar={cambiar} />
  if (campo.tipo === 'agencia') return <SelectorOficina etiqueta={localize(campo.etiqueta)} valor={String(valor ?? '')} cambiar={cambiar} />
  if (campo.tipo === 'booleano') {
    return <label className="flex items-center gap-2"><input type="checkbox" checked={valor === true} onChange={e => cambiar(e.target.checked)} />{localize(campo.etiqueta)}</label>
  }
  return <label className="grid content-start gap-1">
    {localize(campo.etiqueta)}
    {campo.tipo === 'opcion'
      ? <select className={control} value={String(valor ?? '')} onChange={e => cambiar(e.target.value)}>
          {campo.opcional && <option value="">{t("Sin definir")}</option>}
          {campo.opciones?.map(o => <option key={o} value={o}>{localize(campo.textos?.[o] ?? o)}</option>)}
        </select>
      : <Input
          required={exigido}
          maxLength={campo.clave === 'sustento' ? 250 : undefined}
          inputMode={campo.tipo === 'decimal' ? 'decimal' : campo.tipo === 'entero' ? 'numeric' : undefined}
          pattern={campo.tipo === 'decimal' ? '[0-9]+([.,][0-9]+)?' : campo.tipo === 'entero' ? '[0-9]+' : undefined}
          value={String(valor ?? '')}
          onChange={e => cambiar(e.target.value)}
        />}
  </label>
}

function Propuesta({ clase, alcance, fecha, inicial }: {
  clase: Clase
  alcance: number
  fecha: string
  inicial: Fila[]
}) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const [filas, setFilas] = useState(() => inicial.length ? inicial : [nuevaFila(clase)])
  const [vigencia, setVigencia] = useState(fecha)
  const [motivo, setMotivo] = useState('')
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
  const propuesta = useMutation({
    mutationFn: () => proponerConfiguracion(clase, alcance, vigencia, motivo.trim(), filas.map(fila =>
      Object.fromEntries(CAMPOS[clase].map(c => {
        const valor = fila[c.clave]
        if (c.aplica?.(fila) === false || (c.opcional && (valor == null || String(valor).trim() === ''))) return [c.clave, c.omitirVacio ? undefined : null]
        if (c.tipo === 'entero' || c.tipo === 'usuario') return [c.clave, Number(valor)]
        if (c.clave === 'sustento') return [c.clave, String(valor).trim()]
        return [c.clave, c.tipo === 'decimal' ? String(valor).replace(',', '.') : valor]
      })),
    )),
  })

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setTocado(true)
    if (!revision?.error && !propuesta.isPending) propuesta.mutate()
  }

  if (propuesta.data) return <AvisoRequiereAprobacion idSolicitud={propuesta.data.idSolicitud} />
  return <form onSubmit={enviar} className={seccion}>
    <h2 className="text-lg font-semibold">{t("Programar versión de")} {localize(CLASES[clase]).toLowerCase()}</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1">{t("Inicio de vigencia")}<Input type="date" required min={fecha} value={vigencia} onChange={e => setVigencia(e.target.value)} /></label>
      <label className="grid gap-1">{t("Motivo")}<Input required minLength={3} maxLength={250} value={motivo} onChange={e => setMotivo(e.target.value)} /></label>
    </div>
    {clase === 'niveles' && <p className="text-sm text-muted-foreground">{t('Empieza en USD 0. Cada rango incluye ambos extremos y el siguiente empieza un centavo después. Si el último rango tiene tope, los montos superiores pasan al Consejo de Administración.')}</p>}
    {clase === 'escalamientos' && <p className="text-sm text-muted-foreground">{t('Cada criterio solo puede subir el nivel o las firmas. Los créditos de personas sujetas a cupo o vinculadas siempre van al Consejo de Administración, aunque no agregues su fila.')}</p>}
    {clase === 'aprobadores' && <p className="text-sm text-muted-foreground">{t('Desde su vigencia, solo aprueban las personas de esta lista. Incluye tantos miembros del Consejo de Administración como firmas se exijan. Cada persona aporta una sola firma, aunque su ponderación sea mayor.')}</p>}
    {filas.map((fila, i) => <fieldset key={i} className="grid min-w-0 gap-3 rounded-lg border p-3">
      <legend className="px-2 font-medium">{t("Fila")} {i + 1}</legend>
      <div className={clase === 'niveles' ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-5" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3"}>{CAMPOS[clase].filter(c => c.aplica?.(fila) !== false).map(c =>
        <CampoFila key={c.clave} campo={c} exigido={!c.opcional || c.exigido?.(fila) === true} valor={fila[c.clave]} cambiar={valor => cambiarFilas(filas.map((f, j) => j === i ? { ...f, [c.clave]: valor } : f))} />,
      )}</div>
      {clase !== 'condiciones' && <Button type="button" variant="ghost" className="w-fit" onClick={() => cambiarFilas(filas.filter((_, j) => i !== j))}>{t("Quitar fila")}</Button>}
    </fieldset>)}
    {clase === 'niveles' && revision && <SimulacionNivel revision={revision} />}
    {(clase === 'niveles' || clase === 'escalamientos') && <AvisoAlcanzable filas={filas} />}
    {tocado && revision?.error && <Aviso tono="error">{t(revision.error, { fila: revision.fila })}</Aviso>}
    {clase !== 'niveles' && filas.length === 0 && <Aviso>{t("La versión dejará este conjunto vacío desde su vigencia.")}</Aviso>}
    {propuesta.isError && <Aviso tono="error">{errorCredito(t, propuesta.error)}</Aviso>}
    <div className="flex flex-wrap gap-3">
      {clase !== 'condiciones' && <Button type="button" variant="outline" disabled={filas.length >= 100} onClick={agregarFila}>{t("Añadir fila")}</Button>}
      <Button disabled={propuesta.isPending || (tocado && !!revision?.error)} type="submit">{propuesta.isPending ? t("Enviando…") : t("Solicitar aprobación")}</Button>
    </div>
  </form>
}

function Historial({ datos, clase }: { datos: Configuracion; clase: Clase }) {
  const localize = useTranslateKnown()
  const t = useTranslate()
  if (!datos.versiones.length) {
    if (!datos.baseHeredada?.length) return <Aviso>{t("Este alcance todavía no tiene una versión propia.")}</Aviso>
    return <section className={seccion}>
      <h2 className="font-semibold">{t("Configuración heredada")} {datos.basePorConfirmar && t("· A confirmar")}</h2>
      <ul className="grid list-disc gap-2 pl-5">{datos.baseHeredada.map((fila, i) =>
        <li key={i}><ResumenFila clase={clase} fila={fila} /></li>,
      )}</ul>
    </section>
  }
  // Quién la pidió y con qué motivo constan en la solicitud aprobada
  const solicitudes = new Map(datos.versiones.map(v => [v.idConfiguracion, v.idSolicitud]))
  return <LineaVigencias acciones={!DE_APROBACION.includes(clase) ? undefined : ({ id }) => solicitudes.get(id) != null
    && <Link className="w-fit rounded text-sm font-medium text-link underline" to={`/aprobaciones/${solicitudes.get(id)}`}>{t('Ver quién la solicitó y el motivo')}</Link>} eventos={datos.versiones.map(v => {
    const estado = v.vigenciaDesde > datos.fechaConsulta ? t('Programada')
      : v.vigenciaHasta && v.vigenciaHasta < datos.fechaConsulta ? t('Histórica') : t('Vigente')
    return {
      id: v.idConfiguracion,
      titulo: DE_APROBACION.includes(clase) ? t('{clase} · Versión {id}', { clase: localize(CLASES[clase]), id: v.idConfiguracion }) : localize(CLASES[clase]),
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

function Configurar({ clase, alcance, puedeEditar }: { clase: Clase; alcance: number; puedeEditar: boolean }) {
  const t = useTranslate()
  const consulta = useQuery({
    queryKey: ['credito', 'configuracion', clase, alcance],
    queryFn: ({ signal }) => consultarConfiguracion(clase, alcance, signal),
  })
  if (consulta.isPending) return <Cargando texto={t("Cargando vigencias…")} />
  if (consulta.isError) return <Aviso tono="error">{errorCredito(t, consulta.error)}</Aviso>
  const datos = consulta.data
  return <>
    <Historial datos={datos} clase={clase} />
    {DE_APROBACION.includes(clase) && <SimulacionVigente alcance={alcance} fecha={datos.fechaConsulta} />}
    {puedeEditar && <Propuesta clase={clase} alcance={alcance} fecha={datos.fechaConsulta} inicial={datos.versiones[0]?.filas ?? datos.baseHeredada ?? []} />}
  </>
}

function FormularioPolitica({ parametro, fecha }: { parametro: Politica['parametros'][number]; fecha: string }) {
  const t = useTranslate()
  const [valor, setValor] = useState(parametro.valor ?? '')
  const [vigencia, setVigencia] = useState(fecha)
  const propuesta = useMutation({ mutationFn: () => proponerPolitica(parametro.clave, valor.replace(',', '.'), vigencia) })
  if (propuesta.data) return <AvisoRequiereAprobacion idSolicitud={propuesta.data.idSolicitud} />
  return <form className={seccion} onSubmit={e => { e.preventDefault(); propuesta.mutate() }}>
    <label className="grid gap-1">{t("Valor")} {parametro.unidad && `(${parametro.unidad})`}<Input required value={valor} onChange={e => setValor(e.target.value)} /></label>
    <label className="grid gap-1">{t("Inicio de vigencia")}<Input required type="date" min={fecha} value={vigencia} onChange={e => setVigencia(e.target.value)} /></label>
    {propuesta.isError && <Aviso tono="error">{errorCredito(t, propuesta.error)}</Aviso>}
    <Button type="submit" className="w-fit" disabled={propuesta.isPending}>{t("Solicitar aprobación")}</Button>
  </form>
}

function Politicas() {
  const t = useTranslate()
  const [fecha, setFecha] = useState('')
  const consulta = useQuery({
    queryKey: ['credito', 'politica', fecha],
    queryFn: ({ signal }) => consultarPolitica(fecha, signal),
  })
  const datos = consulta.data
  return <>
    <label className="grid max-w-xs gap-1">{t("Consultar vigencia al")}<Input type="date" value={fecha} onChange={e => setFecha(e.target.value)} /></label>
    {consulta.isPending && <Cargando texto={t("Cargando política…")} />}
    {consulta.isError && <Aviso tono="error">{errorCredito(t, consulta.error)}</Aviso>}
    {datos?.parametros.map(p => <details key={p.clave} className={seccion}>
      <summary className="cursor-pointer font-medium">{p.descripcion} · {p.valor ?? t("Sin valor vigente")} {p.porConfirmar && t("· A confirmar")}</summary>
      <FormularioPolitica key={`${p.clave}:${fecha}`} parametro={p} fecha={datos.fechaContable} />
    </details>)}
  </>
}

export function ConfiguracionCreditoPage() {
  const localize = useTranslateKnown()
  const t = useTranslate()
  const [clase, setClase] = useState<Clase | 'politica'>('tasas')
  const [subproducto, setSubproducto] = useState(0)
  const [tipo, setTipo] = useState(0)
  const esAdmin = useAuthStore(s => s.user?.roles.includes('ADMIN') ?? false)
  const tienePermiso = useAuthStore(s => s.user?.permisos.includes('prd-condicion') ?? false)
  const puedeEditar = esAdmin && tienePermiso
  const usaSubproducto = clase !== 'politica' && POR_SUBPRODUCTO.includes(clase)
  const productos = useQuery({ queryKey: ['credito', 'productos'], queryFn: listarProductos, enabled: usaSubproducto })
  const tipos = useTiposCredito()
  const soloGeneral = clase !== 'politica' && SOLO_GENERAL.includes(clase)
  const alcance = usaSubproducto ? subproducto : soloGeneral ? 0 : tipo

  return <main className="mx-auto grid w-full max-w-6xl gap-5">
    <h1 className="text-2xl font-semibold">{t("Configuración de créditos")}</h1>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1">{t("Categoría")}<select className={control} value={clase} onChange={e => setClase(e.target.value as Clase | 'politica')}>
        {gruposConfiguracion.map(grupo => <optgroup key={grupo.titulo} label={localize(grupo.titulo)}>
          {grupo.clases.map(codigo => <option key={codigo} value={codigo}>{localize(CLASES[codigo])}</option>)}
        </optgroup>)}
        {esAdmin && <option value="politica">{t("Política de crédito")}</option>}
      </select></label>
      {usaSubproducto
        ? <label className="grid gap-1">{t("Modelo comercial (subproducto)")}
            <select className={control} value={subproducto} onChange={e => setSubproducto(Number(e.target.value))}>
              <option value={0}>{t("Seleccionar modelo")}</option>
              {productos.data?.filter(p => p.tipoProducto === 'Credito').map(p =>
                <optgroup key={p.idProducto} label={p.nombreProducto}>
                  {p.subproductos.filter(s => s.estadoCatalogo !== 'Retirado').map(s => <option key={s.idSubProducto} value={s.idSubProducto}>{s.nombreSubProducto}</option>)}
                </optgroup>,
              )}
            </select>
          </label>
        : clase !== 'politica' && !soloGeneral && <label className="grid gap-1">{t("Tipo de crédito")}
            <select className={control} value={tipo} onChange={e => setTipo(Number(e.target.value))}>
              <option value={0}>{t("General")}</option>
              {tipos.data?.map(t => <option key={t.idTipoCredito} value={t.idTipoCredito}>{t.nombre}</option>)}
            </select>
          </label>}
    </div>
    <p className="text-sm text-muted-foreground">
      {clase === 'politica' || soloGeneral ? t("Alcance institucional.") : usaSubproducto
        ? t("Cada versión aplica al subproducto seleccionado.")
        : t("Consulta la regla general o la versión de un tipo de crédito.")}
    </p>
    {esAdmin && <Link to="/parametros" className="w-fit text-link underline">
      {t("Administrar parámetros institucionales, incluido el débito parcial")}
    </Link>}
    {usaSubproducto && productos.isSuccess && !productos.data.some(p => p.tipoProducto === 'Credito' && p.subproductos.some(s => s.estadoCatalogo !== 'Retirado'))
      && <Aviso>{t("No hay modelos comerciales de crédito disponibles.")}</Aviso>}
    {usaSubproducto && productos.isError && <Aviso tono="error">{errorCredito(t, productos.error)}</Aviso>}
    {usaSubproducto && productos.isPending && <Cargando texto={t("Cargando modelos comerciales…")} />}
    {!usaSubproducto && clase !== 'politica' && tipos.isError && <Aviso tono="error">{errorCredito(t, tipos.error)}</Aviso>}
    {clase === 'politica'
      ? <Politicas />
      : (!usaSubproducto || alcance > 0) && <Configurar key={`${clase}:${alcance}`} clase={clase} alcance={alcance} puedeEditar={puedeEditar} />}
  </main>
}
