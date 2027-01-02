import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState, type SubmitEvent } from 'react'

import { useAuthStore } from '@/features/auth'
import { guardarTipoPropio, listarTiposPropios, type GuardarTipoPropio, type TipoBase, type TipoPropio, type TiposPropios as Configuracion } from '@/features/catalogos/api/tipos-propios.api'
import { useProductos } from '@/features/catalogos/hooks/useCatalogos'
import { toApiError } from '@/shared/api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, InsigniaEstado, Input } from '@/shared/ui'

const BASES: readonly TipoBase[] = ['Deposito', 'Retiro']
const NOMBRE_BASE = { Deposito: 'Depósito', Retiro: 'Retiro' } as const

interface Opcion {
  id: number
  nombre: string
}

/** PAR-I04 · Tipos de transacción de la cooperativa: nacen de Depósito o de Retiro y se usan en ventanilla */
export function TiposPropios({ puedeCrear, puedeEditar }: { puedeCrear: boolean; puedeEditar: boolean }) {
  const usuario = useAuthStore(s => s.user)
  if (!usuario?.idOrganizacion) return null
  const sesion = [usuario.idOrganizacion, usuario.idUsuario] as const
  return <Panel key={JSON.stringify(sesion)} sesion={sesion} puedeCrear={puedeCrear} puedeEditar={puedeEditar} />
}

function Panel({ sesion, puedeCrear, puedeEditar }: { sesion: readonly [string, string]; puedeCrear: boolean; puedeEditar: boolean }) {
  const t = useTranslate()
  const titulo = useId()
  const cache = useQueryClient()
  const clave = ['catalogos', 'tipos-propios', ...sesion] as const
  const [edicion, setEdicion] = useState<TipoPropio | 'nuevo'>()
  const consulta = useQuery({ queryKey: clave, queryFn: ({ signal }) => listarTiposPropios(signal), gcTime: 0, retry: false })
  const productos = useProductos('Cuenta')
  // Los certificados tienen su propia operación (aporte y redención): no admiten un depósito ni un retiro
  const cuentas: Opcion[] = productos.data.filter(p => p.tipoCuenta !== 'CERTIFICADO_APORTACION').flatMap(p => p.subproductos.map(s => ({ id: s.idSubProducto, nombre: `${p.nombreProducto} · ${s.nombreSubProducto}` })))
  const nombres = (ids: readonly number[], opciones: readonly Opcion[]) =>
    ids.map(id => opciones.find(o => o.id === id)?.nombre ?? `ID ${id}`).join(', ')

  function guardado() {
    setEdicion(undefined)
    void cache.invalidateQueries({ queryKey: clave, exact: true })
  }

  return (
    <section aria-labelledby={titulo} className="grid gap-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={titulo} className="font-semibold text-heading">{t('Tipos de transacción')}</h2>
        {puedeCrear && consulta.data && <Button type="button" onClick={() => setEdicion('nuevo')}>{t('Crear tipo')}</Button>}
      </div>
      {consulta.isPending && <Cargando texto={t('Cargando tipos de transacción…')} />}
      {consulta.isError && <Aviso tono="error" error={consulta.error}>{toApiError(consulta.error).message}</Aviso>}
      {consulta.data?.tipos.length === 0 && <p className="text-sm text-muted-foreground">{t('Todavía no hay tipos de transacción propios.')}</p>}
      {!!consulta.data?.tipos.length && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-muted-foreground">
              <tr className="border-b border-border">
                <th scope="col" className="p-2">{t('Nombre')}</th>
                <th scope="col" className="p-2">{t('Nace de')}</th>
                <th scope="col" className="p-2">{t('Canales')}</th>
                <th scope="col" className="p-2">{t('Cuentas que lo admiten')}</th>
                <th scope="col" className="p-2">{t('Estado')}</th>
                {puedeEditar && <th scope="col" className="p-2"><span className="sr-only">{t('Editar')}</span></th>}
              </tr>
            </thead>
            <tbody>{consulta.data.tipos.map(tipo => (
              <tr key={tipo.codigo} className="border-b border-border last:border-0">
                <td className="p-2 font-medium text-heading">{tipo.nombre}<span className="block text-xs font-normal text-muted-foreground">{tipo.codigo}</span></td>
                <td className="p-2">{t(NOMBRE_BASE[tipo.tipoBase])}</td>
                <td className="p-2">{nombres(tipo.idCanales, consulta.data.canalesDisponibles.map(c => ({ id: c.idCanal, nombre: c.nombre })))}</td>
                <td className="p-2">{tipo.idSubProductos.length === 0 ? t('Todas') : nombres(tipo.idSubProductos, cuentas)}</td>
                <td className="p-2"><InsigniaEstado tono={tipo.activo ? 'exito' : 'neutro'}>{tipo.activo ? t('Activo') : t('Inactivo')}</InsigniaEstado></td>
                {puedeEditar && <td className="p-2 text-right">
                  <Button type="button" size="sm" variant="outline" aria-label={t('Editar {nombre}', { nombre: tipo.nombre })} onClick={() => setEdicion(tipo)}>{t('Editar')}</Button>
                </td>}
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <Dialog open={edicion !== undefined} onOpenChange={abierto => !abierto && setEdicion(undefined)}>
        <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-heading">
              {edicion && edicion !== 'nuevo' ? t('Editar {nombre}', { nombre: edicion.nombre }) : t('Crear tipo de transacción')}
            </DialogTitle>
            <DialogDescription>{t('Usa la autorización, los límites y el asiento contable del depósito o del retiro del que nace.')}</DialogDescription>
          </DialogHeader>
          {edicion && consulta.data && (productos.isPending ? <Cargando texto={t('Cargando cuentas…')} /> : (
            <FormularioTipo
              tipo={edicion === 'nuevo' ? undefined : edicion}
              canales={consulta.data.canalesDisponibles}
              cuentas={cuentas}
              cuentasIncompletas={productos.isError}
              alGuardar={guardado}
              alCancelar={() => setEdicion(undefined)}
            />
          ))}
        </DialogContent>
      </Dialog>
    </section>
  )
}

interface FormularioProps {
  tipo?: TipoPropio
  canales: Configuracion['canalesDisponibles']
  cuentas: readonly Opcion[]
  cuentasIncompletas: boolean
  alGuardar: () => void
  alCancelar: () => void
}

export function FormularioTipo({ tipo, canales, cuentas, cuentasIncompletas, alGuardar, alCancelar }: FormularioProps) {
  const t = useTranslate()
  const id = useId()
  const [base, setBase] = useState<TipoBase>(tipo?.tipoBase ?? 'Deposito')
  const [sinCanal, setSinCanal] = useState(false)
  const guardar = useMutation({ mutationFn: (datos: GuardarTipoPropio) => guardarTipoPropio(datos), onSuccess: alGuardar })
  const admitidos = canales.filter(c => c.tiposBase.includes(base))
  // Una cuenta dada de baja sigue marcada: quitarla es una decisión de quien edita
  const opciones = [...cuentas, ...(tipo?.idSubProductos ?? []).filter(s => !cuentas.some(c => c.id === s)).map(s => ({ id: s, nombre: `ID ${s}` }))]

  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (guardar.isPending) return
    const datos = new FormData(evento.currentTarget)
    const idCanales = datos.getAll('canal').map(Number)
    setSinCanal(idCanales.length === 0)
    if (idCanales.length === 0) return
    guardar.mutate({
      codigo: tipo?.codigo ?? String(datos.get('codigo') ?? '').trim(),
      nombre: String(datos.get('nombre') ?? '').trim(),
      tipoBase: base,
      activo: tipo ? datos.has('activo') : true,
      version: tipo?.version,
      idCanales,
      idSubProductos: datos.getAll('cuenta').map(Number),
    })
  }

  return (
    <form className="grid gap-4" onSubmit={enviar} aria-busy={guardar.isPending}>
      <fieldset disabled={guardar.isPending} className="grid min-w-0 gap-4">
        {!tipo && (
          <>
            <label htmlFor={`${id}-base`} className="grid gap-1 text-sm">{t('Nace de')}
              <select id={`${id}-base`} className="rounded-lg border bg-field px-3 py-2" value={base} onChange={e => setBase(e.target.value === 'Retiro' ? 'Retiro' : 'Deposito')}>
                {BASES.map(b => <option key={b} value={b}>{t(NOMBRE_BASE[b])}</option>)}
              </select>
            </label>
            <label htmlFor={`${id}-codigo`} className="grid gap-1 text-sm">{t('Código')}
              <Input id={`${id}-codigo`} name="codigo" required minLength={3} maxLength={30} pattern="[A-Za-z][A-Za-z0-9_]{2,29}"
                title={t('De 3 a 30 letras, números o guiones bajos. Empieza con una letra.')} autoComplete="off" />
            </label>
          </>
        )}
        <label htmlFor={`${id}-nombre`} className="grid gap-1 text-sm">{t('Nombre')}
          <Input id={`${id}-nombre`} name="nombre" required maxLength={80} defaultValue={tipo?.nombre} autoComplete="off" />
        </label>
        <fieldset key={base} className="grid gap-2 text-sm">
          <legend className="mb-1">{t('Canales')}</legend>
          {admitidos.map(c => (
            <label key={c.idCanal} className="flex items-center gap-2">
              <input type="checkbox" name="canal" value={c.idCanal} defaultChecked={tipo ? tipo.idCanales.includes(c.idCanal) : admitidos.length === 1} /> {c.nombre}
            </label>
          ))}
          {sinCanal && <p role="alert" className="text-destructive">{t('Elige al menos un canal.')}</p>}
        </fieldset>
        <fieldset className="grid gap-2 text-sm">
          <legend className="mb-1">{t('Cuentas que lo admiten')}</legend>
          <p className="text-muted-foreground">{t('Sin marcar ninguna, lo admiten todas.')}</p>
          {cuentasIncompletas && <Aviso tono="error">{t('No pudimos consultar los productos de cuenta.')}</Aviso>}
          <div className="grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">
            {opciones.map(c => (
              <label key={c.id} className="flex items-center gap-2">
                <input type="checkbox" name="cuenta" value={c.id} defaultChecked={tipo?.idSubProductos.includes(c.id)} /> {c.nombre}
              </label>
            ))}
          </div>
        </fieldset>
        {tipo && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="activo" defaultChecked={tipo.activo} /> {t('Activo')}</label>}
      </fieldset>
      {guardar.isError && <Aviso tono="error" error={guardar.error}>{toApiError(guardar.error).message}</Aviso>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={alCancelar}>{t('Cancelar')}</Button>
        <Button type="submit" disabled={guardar.isPending}>{guardar.isPending ? t('Guardando…') : t('Guardar')}</Button>
      </DialogFooter>
    </form>
  )
}
