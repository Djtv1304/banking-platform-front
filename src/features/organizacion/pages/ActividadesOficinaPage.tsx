import { useState } from 'react'
import { Link } from 'react-router'
import { ArrowLeft, LoaderCircle, Save } from 'lucide-react'

import { hasAnyRole, useAuthStore, usePuedeFuncion } from '@/features/auth'
import { toApiError } from '@/shared/api'
import type { Message } from '@/shared/i18n/catalog'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { etiquetaTipo } from '@/shared/lib/tipos-transaccion'
import { Aviso, AvisoRequiereAprobacion, Button, Cargando, ErrorApi, Input, Label } from '@/shared/ui'
import type { ActividadOficina, TipoAgencia } from '@/features/organizacion/api/agencias.contract'
import { useActividadesOficina, useGuardarActividades, useTransaccionesInterbancarias } from '@/features/organizacion/hooks/useAgenciasAdmin'
import { useProductosAdmin } from '@/features/organizacion/hooks/useProductosAdmin'
import { claveFila, filasDelTipo, type Fila } from '@/features/organizacion/lib/actividades'
import { mensajeErrorAgenciaLocalizado } from '@/features/organizacion/lib/agencia-form'
import { ETIQUETA_TIPO, TIPOS_AGENCIA } from '@/features/organizacion/lib/agencias'

const selectClass = 'block h-9 rounded-md border border-input bg-field px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring'

/** PAR-006 · Actividades permitidas por tipo de oficina. La matriz rige cuando la aprueba otra persona */
export function ActividadesOficinaPage() {
  const t = useTranslate()
  const roles = useAuthStore((s) => s.user?.roles) ?? []
  const puedeEditar = usePuedeFuncion('agencias.editar', hasAnyRole(roles, ['ADMIN']))
  const actividades = useActividadesOficina()
  const interbancarias = useTransaccionesInterbancarias()
  const [tipo, setTipo] = useState<TipoAgencia>('Matriz')

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <Button asChild variant="ghost" className="-ml-2.5 w-fit text-muted-foreground">
        <Link to="/organizacion/agencias"><ArrowLeft aria-hidden /> {t('Volver a agencias')}</Link>
      </Button>
      <header>
        <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">{t('Actividades permitidas')}</h1>
        <p className="mt-2 text-base text-muted-foreground">{t('Qué transacciones se pueden operar en cada tipo de oficina.')}</p>
      </header>
      <div className="space-y-2">
        <Label htmlFor="matriz-tipo">{t('Tipo de oficina')}</Label>
        <select id="matriz-tipo" className={selectClass} value={tipo} onChange={(e) => setTipo(e.target.value as TipoAgencia)}>
          {TIPOS_AGENCIA.map((valor) => <option key={valor} value={valor}>{t(ETIQUETA_TIPO[valor] as Message)}</option>)}
        </select>
      </div>
      {actividades.isError ? <ErrorApi error={actividades.error} reintentar={() => void actividades.refetch()} />
        // Sin los códigos interbancarios, guardar los dejaría bloqueados: no se edita a ciegas
        : interbancarias.isError ? <ErrorApi error={interbancarias.error} reintentar={() => void interbancarias.refetch()} />
          : actividades.isPending || interbancarias.isPending ? <Cargando texto={t('Cargando actividades…')} />
            : <Matriz key={tipo} tipo={tipo} actividades={actividades.data} interbancarias={interbancarias.data} puedeEditar={puedeEditar} />}
    </div>
  )
}

function Matriz({ tipo, actividades, interbancarias, puedeEditar }: { tipo: TipoAgencia; actividades: ActividadOficina[]; interbancarias: string[]; puedeEditar: boolean }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const productos = useProductosAdmin()
  const guardar = useGuardarActividades()
  const [{ configurado, filas: iniciales }] = useState(() => filasDelTipo(actividades, tipo, interbancarias))
  const [filas, setFilas] = useState<Fila[]>(iniciales)
  const [motivo, setMotivo] = useState('')
  const [sinMotivo, setSinMotivo] = useState(false)
  const [nueva, setNueva] = useState({ codigoTransaccion: '', idProducto: '', permitida: false })
  const nombreTipo = t(ETIQUETA_TIPO[tipo] as Message)
  const transaccion = (codigo: string) => tKnown(etiquetaTipo(codigo))
  const producto = (id: number) => productos.data?.find((p) => p.idProducto === id)?.nombreProducto ?? t('Producto {id}', { id })
  const generales = filas.filter((f) => f.idProducto === null)
  const excepciones = filas.filter((f) => f.idProducto !== null)
  const cambiar = (clave: string, permitida: boolean) => setFilas((previas) => previas.map((f) => claveFila(f) === clave ? { ...f, permitida } : f))

  const agregar = () => {
    if (!nueva.codigoTransaccion || !nueva.idProducto) return
    const fila = { codigoTransaccion: nueva.codigoTransaccion, idProducto: Number(nueva.idProducto), permitida: nueva.permitida }
    setFilas((previas) => [...previas.filter((f) => claveFila(f) !== claveFila(fila)), fila])
    setNueva({ codigoTransaccion: '', idProducto: '', permitida: false })
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-6 rounded-3xl border border-border bg-card p-6"
      aria-label={t('Matriz de actividades')}
      onSubmit={(event) => {
        event.preventDefault()
        const texto = motivo.trim()
        setSinMotivo(!texto)
        if (texto) guardar.mutate({ tipo, body: { actividades: filas, motivo: texto } })
      }}
    >
      {!configurado && <Aviso>{t('Este tipo de oficina aún no está configurado: hoy admite todas las transacciones.')}</Aviso>}
      <Aviso>{t('Al guardar se envía la matriz completa del tipo {tipo}: todo lo que no quede permitido se bloquea en sus oficinas. Una vez configurado, el tipo no vuelve a quedar sin matriz.', { tipo: nombreTipo })}</Aviso>
      <fieldset disabled={!puedeEditar || guardar.isPending} className="flex flex-col gap-6">
        <fieldset>
          <legend className="mb-3 font-semibold text-heading">{t('Transacciones (todos los productos)')}</legend>
          <ul className="grid gap-2 sm:grid-cols-2">
            {generales.map((f) => (
              <li key={claveFila(f)}>
                <label className="flex items-center gap-2 text-sm text-heading">
                  <input type="checkbox" className="size-4" checked={f.permitida} onChange={(e) => cambiar(claveFila(f), e.target.checked)} />
                  {transaccion(f.codigoTransaccion)}
                </label>
              </li>
            ))}
          </ul>
          {interbancarias.length === 0 && <p className="mt-3 text-sm text-muted-foreground">{t('La institución no tiene transferencias interbancarias configuradas.')}</p>}
        </fieldset>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 font-semibold text-heading">{t('Excepciones por producto')}</legend>
          <p className="text-sm text-muted-foreground">{t('La regla de un producto manda sobre la general.')}</p>
          {excepciones.length > 0 && (
            <ul className="space-y-2">
              {excepciones.map((f) => {
                const nombre = `${transaccion(f.codigoTransaccion)} · ${producto(f.idProducto!)}`
                return (
                  <li key={claveFila(f)} className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2 text-sm">
                    <label className="flex items-center gap-2 text-heading">
                      <input type="checkbox" className="size-4" checked={f.permitida} onChange={(e) => cambiar(claveFila(f), e.target.checked)} />
                      {nombre}
                    </label>
                    <Button type="button" variant="ghost" size="sm" aria-label={t('Quitar la excepción {nombre}', { nombre })} onClick={() => setFilas((previas) => previas.filter((x) => claveFila(x) !== claveFila(f)))}>{t('Quitar')}</Button>
                  </li>
                )
              })}
            </ul>
          )}
          {puedeEditar && (
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-2">
                <Label htmlFor="excepcion-transaccion">{t('Transacción')}</Label>
                <select id="excepcion-transaccion" className={selectClass} value={nueva.codigoTransaccion} onChange={(e) => setNueva({ ...nueva, codigoTransaccion: e.target.value })}>
                  <option value="">{t('Elige la transacción')}</option>
                  {generales.map((f) => <option key={f.codigoTransaccion} value={f.codigoTransaccion}>{transaccion(f.codigoTransaccion)}</option>)}
                </select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="excepcion-producto">{t('Producto')}</Label>
                <select id="excepcion-producto" className={selectClass} value={nueva.idProducto} onChange={(e) => setNueva({ ...nueva, idProducto: e.target.value })}>
                  <option value="">{t('Elige el producto')}</option>
                  {productos.data?.map((p) => <option key={p.idProducto} value={p.idProducto}>{p.nombreProducto}</option>)}
                </select>
              </div>
              <label className="flex h-9 items-center gap-2 text-sm text-heading">
                <input type="checkbox" className="size-4" checked={nueva.permitida} onChange={(e) => setNueva({ ...nueva, permitida: e.target.checked })} />
                {t('Permitida para ese producto')}
              </label>
              <Button type="button" variant="outline" onClick={agregar} disabled={!nueva.codigoTransaccion || !nueva.idProducto}>{t('Agregar excepción')}</Button>
            </div>
          )}
          {productos.isError && <ErrorApi error={productos.error} mensaje={t('No pudimos cargar los productos.')} />}
        </fieldset>
        {puedeEditar && (
          <div className="space-y-2">
            <Label htmlFor="matriz-motivo">{t('Motivo')}</Label>
            <Input id="matriz-motivo" maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} aria-invalid={sinMotivo} aria-describedby={sinMotivo ? 'matriz-motivo-error' : undefined} />
            {sinMotivo && <p id="matriz-motivo-error" role="alert" className="text-sm text-destructive">{t('Escribe el motivo.')}</p>}
          </div>
        )}
      </fieldset>
      {guardar.isError && <Aviso tono="error" error={guardar.error}>{mensajeErrorAgenciaLocalizado(toApiError(guardar.error), tKnown)}</Aviso>}
      {guardar.isSuccess && <AvisoRequiereAprobacion idSolicitud={guardar.data.idSolicitud} />}
      {puedeEditar && (
        <Button type="submit" size="lg" className="w-fit self-end" disabled={guardar.isPending}>
          {guardar.isPending ? <LoaderCircle className="animate-spin" /> : <Save />}
          {t('Solicitar aprobación de la matriz')}
        </Button>
      )}
    </form>
  )
}
