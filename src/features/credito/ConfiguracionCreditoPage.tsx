import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useMutation, useQuery } from '@tanstack/react-query'

import { useAuthStore } from '@/features/auth'
import { useTiposCredito } from '@/features/catalogos'
import { listarProductos } from '@/features/organizacion/api/productos.api'
import { LineaVigencias } from '@/features/organizacion/components/LineaVigencias'
import { toApiError } from '@/shared/api'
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
import { CAMPOS, CLASES, POR_SUBPRODUCTO, type Clase } from '@/features/credito/configuracion.campos'

const control = 'min-h-9 w-full rounded-md border bg-background px-3 py-2 text-sm'
const gruposConfiguracion: { titulo: string; clases: Clase[] }[] = [
  { titulo: 'Productos y condiciones', clases: ['condiciones', 'tasas', 'seguros', 'impuestos'] },
  { titulo: 'Aprobación', clases: ['niveles'] },
  { titulo: 'Mora y cartera', clases: ['recargos', 'bandas', 'categorias'] },
]

const seccion = 'grid min-w-0 gap-4 rounded-xl border bg-card p-4'

function mostrar(valor: unknown) {
  if (valor == null) return '—'
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No'
  if (Array.isArray(valor)) return valor.join(', ')
  return String(valor)
}

function nuevaFila(clase: Clase): Fila {
  return Object.fromEntries(CAMPOS[clase].map(c => [c.clave, c.inicial ?? (c.tipo === 'sistemas' ? [] : c.opciones?.[0] ?? '')]))
}

function CampoFila({ campo, valor, cambiar }: {
  campo: (typeof CAMPOS)[Clase][number]
  valor: unknown
  cambiar: (valor: unknown) => void
}) {
  if (campo.tipo === 'sistemas') {
    const sistemas = Array.isArray(valor) ? valor : []
    return <fieldset className="grid gap-1">
      <legend>{campo.etiqueta}</legend>
      {[['FRANCES', 'Francés'], ['ALEMAN', 'Alemán']].map(([codigo, etiqueta]) =>
        <label key={codigo} className="flex items-center gap-2">
          <input type="checkbox" checked={sistemas.includes(codigo)} onChange={e => cambiar(e.target.checked ? [...sistemas, codigo] : sistemas.filter(s => s !== codigo))} />
          {etiqueta}
        </label>,
      )}
    </fieldset>
  }
  if (campo.tipo === 'booleano') {
    return <label className="flex items-center gap-2"><input type="checkbox" checked={valor === true} onChange={e => cambiar(e.target.checked)} />{campo.etiqueta}</label>
  }
  return <label className="grid content-start gap-1">
    {campo.etiqueta}
    {campo.tipo === 'opcion'
      ? <select className={control} value={String(valor ?? '')} onChange={e => cambiar(e.target.value)}>
          {campo.opcional && <option value="">Sin definir</option>}
          {campo.opciones?.map(o => <option key={o}>{o}</option>)}
        </select>
      : <Input
          required={!campo.opcional}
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
  const [filas, setFilas] = useState(() => inicial.length ? inicial : [nuevaFila(clase)])
  const [vigencia, setVigencia] = useState(fecha)
  const [motivo, setMotivo] = useState('')
  const propuesta = useMutation({
    mutationFn: () => proponerConfiguracion(clase, alcance, vigencia, motivo.trim(), filas.map(fila =>
      Object.fromEntries(CAMPOS[clase].map(c => {
        const valor = fila[c.clave]
        if (c.opcional && (valor === '' || valor == null)) return [c.clave, null]
        return [c.clave, c.tipo === 'decimal' ? String(valor).replace(',', '.') : valor]
      })),
    )),
  })

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    propuesta.mutate()
  }

  if (propuesta.data) return <AvisoRequiereAprobacion idSolicitud={propuesta.data.idSolicitud} />
  return <form onSubmit={enviar} className={seccion}>
    <h2 className="text-lg font-semibold">Programar versión de {CLASES[clase].toLowerCase()}</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1">Inicio de vigencia<Input type="date" required min={fecha} value={vigencia} onChange={e => setVigencia(e.target.value)} /></label>
      <label className="grid gap-1">Motivo<Input required minLength={3} maxLength={250} value={motivo} onChange={e => setMotivo(e.target.value)} /></label>
    </div>
    {filas.map((fila, i) => <fieldset key={i} className="grid gap-3 rounded-lg border p-3">
      <legend className="px-2 font-medium">Fila {i + 1}</legend>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{CAMPOS[clase].map(c =>
        <CampoFila key={c.clave} campo={c} valor={fila[c.clave]} cambiar={valor => setFilas(filas.map((f, j) => j === i ? { ...f, [c.clave]: valor } : f))} />,
      )}</div>
      {clase !== 'condiciones' && <Button type="button" variant="ghost" className="w-fit" onClick={() => setFilas(filas.filter((_, j) => i !== j))}>Quitar fila</Button>}
    </fieldset>)}
    {filas.length === 0 && <Aviso>La versión dejará este conjunto vacío desde su vigencia.</Aviso>}
    {propuesta.isError && <Aviso tono="error">{toApiError(propuesta.error).message}</Aviso>}
    <div className="flex flex-wrap gap-3">
      {clase !== 'condiciones' && <Button type="button" variant="outline" disabled={filas.length >= 100} onClick={() => setFilas([...filas, nuevaFila(clase)])}>Añadir fila</Button>}
      <Button disabled={propuesta.isPending} type="submit">{propuesta.isPending ? 'Enviando…' : 'Solicitar aprobación'}</Button>
    </div>
  </form>
}

function Historial({ datos, clase }: { datos: Configuracion; clase: Clase }) {
  if (!datos.versiones.length) {
    if (!datos.baseHeredada?.length) return <Aviso>Este alcance todavía no tiene una versión propia.</Aviso>
    return <section className={seccion}>
      <h2 className="font-semibold">Configuración heredada {datos.basePorConfirmar && '· A confirmar'}</h2>
      <ul className="grid list-disc gap-2 pl-5">{datos.baseHeredada.map((fila, i) =>
        <li key={i}>{CAMPOS[clase].map(c => `${c.etiqueta} ${mostrar(fila[c.clave])}`).join(' · ')}</li>,
      )}</ul>
    </section>
  }
  return <LineaVigencias eventos={datos.versiones.map(v => {
    const estado = v.vigenciaDesde > datos.fechaConsulta ? 'Programada'
      : v.vigenciaHasta && v.vigenciaHasta < datos.fechaConsulta ? 'Histórica' : 'Vigente'
    return {
      id: v.idConfiguracion,
      titulo: CLASES[clase],
      desde: v.vigenciaDesde,
      hasta: v.vigenciaHasta,
      estado: v.porConfirmar ? `${estado} · A confirmar` : estado,
      responsable: v.idSolicitud ? `Solicitud #${v.idSolicitud}` : 'Sistema',
      valores: Object.fromEntries(v.filas.map((fila, i) => [
        `Fila ${i + 1}`, CAMPOS[clase].map(c => `${c.etiqueta} ${mostrar(fila[c.clave])}`).join(' · '),
      ])),
    }
  })} />
}

function Configurar({ clase, alcance, puedeEditar }: { clase: Clase; alcance: number; puedeEditar: boolean }) {
  const consulta = useQuery({
    queryKey: ['credito', 'configuracion', clase, alcance],
    queryFn: ({ signal }) => consultarConfiguracion(clase, alcance, signal),
  })
  if (consulta.isPending) return <Cargando texto="Cargando vigencias…" />
  if (consulta.isError) return <Aviso tono="error">{toApiError(consulta.error).message}</Aviso>
  const datos = consulta.data
  return <>
    <Historial datos={datos} clase={clase} />
    {puedeEditar && <Propuesta clase={clase} alcance={alcance} fecha={datos.fechaConsulta} inicial={datos.versiones[0]?.filas ?? datos.baseHeredada ?? []} />}
  </>
}

function FormularioPolitica({ parametro, fecha }: { parametro: Politica['parametros'][number]; fecha: string }) {
  const [valor, setValor] = useState(parametro.valor ?? '')
  const [vigencia, setVigencia] = useState(fecha)
  const propuesta = useMutation({ mutationFn: () => proponerPolitica(parametro.clave, valor.replace(',', '.'), vigencia) })
  if (propuesta.data) return <AvisoRequiereAprobacion idSolicitud={propuesta.data.idSolicitud} />
  return <form className={seccion} onSubmit={e => { e.preventDefault(); propuesta.mutate() }}>
    <label className="grid gap-1">Valor {parametro.unidad && `(${parametro.unidad})`}<Input required value={valor} onChange={e => setValor(e.target.value)} /></label>
    <label className="grid gap-1">Inicio de vigencia<Input required type="date" min={fecha} value={vigencia} onChange={e => setVigencia(e.target.value)} /></label>
    {propuesta.isError && <Aviso tono="error">{toApiError(propuesta.error).message}</Aviso>}
    <Button type="submit" className="w-fit" disabled={propuesta.isPending}>Solicitar aprobación</Button>
  </form>
}

function Politicas() {
  const [fecha, setFecha] = useState('')
  const consulta = useQuery({
    queryKey: ['credito', 'politica', fecha],
    queryFn: ({ signal }) => consultarPolitica(fecha, signal),
  })
  const datos = consulta.data
  return <>
    <label className="grid max-w-xs gap-1">Consultar vigencia al<Input type="date" value={fecha} onChange={e => setFecha(e.target.value)} /></label>
    {consulta.isPending && <Cargando texto="Cargando política…" />}
    {consulta.isError && <Aviso tono="error">{toApiError(consulta.error).message}</Aviso>}
    {datos?.parametros.map(p => <details key={p.clave} className={seccion}>
      <summary className="cursor-pointer font-medium">{p.descripcion} · {p.valor ?? 'Sin valor vigente'} {p.porConfirmar && '· A confirmar'}</summary>
      <FormularioPolitica key={`${p.clave}:${fecha}`} parametro={p} fecha={datos.fechaContable} />
    </details>)}
  </>
}

export function ConfiguracionCreditoPage() {
  const [clase, setClase] = useState<Clase | 'politica'>('tasas')
  const [subproducto, setSubproducto] = useState(0)
  const [tipo, setTipo] = useState(0)
  const esAdmin = useAuthStore(s => s.user?.roles.includes('ADMIN') ?? false)
  const tienePermiso = useAuthStore(s => s.user?.permisos.includes('prd-condicion') ?? false)
  const puedeEditar = esAdmin && tienePermiso
  const usaSubproducto = clase !== 'politica' && POR_SUBPRODUCTO.includes(clase)
  const productos = useQuery({ queryKey: ['credito', 'productos'], queryFn: listarProductos, enabled: usaSubproducto })
  const tipos = useTiposCredito()
  const alcance = usaSubproducto ? subproducto : tipo

  return <main className="mx-auto grid w-full max-w-6xl gap-5">
    <h1 className="text-2xl font-semibold">Configuración de créditos</h1>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1">Categoría<select className={control} value={clase} onChange={e => setClase(e.target.value as Clase | 'politica')}>
        {gruposConfiguracion.map(grupo => <optgroup key={grupo.titulo} label={grupo.titulo}>
          {grupo.clases.map(codigo => <option key={codigo} value={codigo}>{CLASES[codigo]}</option>)}
        </optgroup>)}
        {esAdmin && <option value="politica">Política de crédito</option>}
      </select></label>
      {usaSubproducto
        ? <label className="grid gap-1">Modelo comercial (subproducto)
            <select className={control} value={subproducto} onChange={e => setSubproducto(Number(e.target.value))}>
              <option value={0}>Seleccionar modelo</option>
              {productos.data?.filter(p => p.tipoProducto === 'Credito').map(p =>
                <optgroup key={p.idProducto} label={p.nombreProducto}>
                  {p.subproductos.filter(s => s.estadoCatalogo !== 'Retirado').map(s => <option key={s.idSubProducto} value={s.idSubProducto}>{s.nombreSubProducto}</option>)}
                </optgroup>,
              )}
            </select>
          </label>
        : clase !== 'politica' && <label className="grid gap-1">Tipo de crédito
            <select className={control} value={tipo} onChange={e => setTipo(Number(e.target.value))}>
              <option value={0}>General</option>
              {tipos.data?.map(t => <option key={t.idTipoCredito} value={t.idTipoCredito}>{t.nombre}</option>)}
            </select>
          </label>}
    </div>
    <p className="text-sm text-muted-foreground">
      {clase === 'politica' ? 'Alcance institucional.' : usaSubproducto
        ? 'Cada versión aplica al subproducto seleccionado.'
        : 'Consulta la regla general o la versión de un tipo de crédito.'}
    </p>
    {esAdmin && <Link to="/parametros" className="w-fit text-link underline">
      Administrar parámetros institucionales, incluido el débito parcial
    </Link>}
    {usaSubproducto && productos.isSuccess && !productos.data.some(p => p.tipoProducto === 'Credito' && p.subproductos.some(s => s.estadoCatalogo !== 'Retirado'))
      && <Aviso>No hay modelos comerciales de crédito disponibles.</Aviso>}
    {usaSubproducto && productos.isError && <Aviso tono="error">{toApiError(productos.error).message}</Aviso>}
    {usaSubproducto && productos.isPending && <Cargando texto="Cargando modelos comerciales…" />}
    {!usaSubproducto && clase !== 'politica' && tipos.isError && <Aviso tono="error">{toApiError(tipos.error).message}</Aviso>}
    {clase === 'politica'
      ? <Politicas />
      : (!usaSubproducto || alcance > 0) && <Configurar key={`${clase}:${alcance}`} clase={clase} alcance={alcance} puedeEditar={puedeEditar} />}
  </main>
}
