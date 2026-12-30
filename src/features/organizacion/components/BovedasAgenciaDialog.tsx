import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, ErrorApi, Input, Label } from '@/shared/ui'
import { mensajeErrorAgenciaLocalizado } from '@/features/organizacion/lib/agencia-form'
import { erroresBoveda } from '@/features/organizacion/lib/errores-campo'
import { tipoBovedaAgencia, type AgenciaDetalle, type AltaBovedaAgencia } from '@/features/organizacion/api/agencias.contract'
import { cambiarEstadoBovedaAgencia, claveBovedasAgencia, consultarBovedasAgencia, crearBovedaAgencia, nombreTipoBoveda, type BajaBoveda, type BovedaAgencia } from '@/features/organizacion/api/bovedas-agencia'

interface Props {
  agencia: AgenciaDetalle | null
  puedeEditar: boolean
  onCerrar: () => void
  onRestaurarFoco: () => void
}

export function BovedasAgenciaDialog({ agencia, puedeEditar, onCerrar, onRestaurarFoco }: Props) {
  const t = useTranslate()
  return (
    <Dialog open={agencia !== null} onOpenChange={abierto => { if (!abierto) onCerrar() }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg" onCloseAutoFocus={event => { event.preventDefault(); onRestaurarFoco() }}>
        <DialogHeader>
          <DialogTitle>{t('Bóvedas de {codigo}', { codigo: agencia?.codigo ?? '' })}</DialogTitle>
          <DialogDescription>{t('Para activar la agencia, la Pulmón debe estar activa y vinculada a una Mayor activa de la misma agencia.')}</DialogDescription>
        </DialogHeader>
        {agencia && <Configuracion key={agencia.idAgencia} agencia={agencia} puedeEditar={puedeEditar} />}
      </DialogContent>
    </Dialog>
  )
}

function Configuracion({ agencia, puedeEditar }: { agencia: AgenciaDetalle; puedeEditar: boolean }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const client = useQueryClient()
  const id = agencia.idAgencia
  const consulta = useQuery({
    queryKey: claveBovedasAgencia(id),
    queryFn: ({ signal }) => consultarBovedasAgencia(id, signal),
    retry: false,
  })
  const [tipo, setTipo] = useState<AltaBovedaAgencia['tipoBoveda']>('Mayor')
  const [superior, setSuperior] = useState('')
  const [codigo, setCodigo] = useState('')
  const [minimo, setMinimo] = useState('')
  const [maximo, setMaximo] = useState('')
  const [confirmacion, setConfirmacion] = useState<{ boveda: BovedaAgencia; estado: BajaBoveda }>()
  const actualizarListas = () => Promise.all([
    client.invalidateQueries({ queryKey: ['organizacion', 'agencias'] }),
    client.invalidateQueries({ queryKey: ['bovedas'] }),
  ])
  const guardar = useMutation({
    mutationFn: (datos: AltaBovedaAgencia) => crearBovedaAgencia(id, datos),
    onSuccess: async () => {
      setCodigo('')
      setMinimo('')
      setMaximo('')
      await actualizarListas()
    },
  })
  const baja = useMutation({
    mutationFn: ({ boveda, estado }: { boveda: BovedaAgencia; estado: BajaBoveda }) =>
      cambiarEstadoBovedaAgencia(id, boveda.idBoveda, estado),
    onSuccess: async () => {
      setConfirmacion(undefined)
      await actualizarListas()
    },
  })
  const datos = consulta.data
  if (consulta.isError) return <ErrorApi error={consulta.error} />
  if (!datos) return <Cargando texto={t('Consultando bóvedas…')} />
  const candidatas = tipo === 'Menor'
    ? datos.bovedas.filter(boveda => boveda.tipoBoveda === 'Mayor' && boveda.estado === 'A')
    : datos.superioresMayor
  const opcionesTipo: readonly AltaBovedaAgencia['tipoBoveda'][] = agencia.tipoAgencia === 'Matriz'
    ? tipoBovedaAgencia.options
    : ['Mayor', 'Menor']
  const tipoSeleccionado = opcionesTipo.includes(tipo) ? tipo : 'Mayor'
  const errores = erroresBoveda(codigo, minimo, maximo)
  const crear = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (errores.codigo || errores.minimo || errores.maximo) return
    guardar.mutate({
      tipoBoveda: tipoSeleccionado,
      codigoBoveda: codigo.trim().toUpperCase(),
      ...(tipoSeleccionado === 'General' ? {} : { idBovedaSuperior: Number(superior) }),
      limiteMinimo: minimo.replace(',', '.'),
      limiteMaximo: maximo.replace(',', '.'),
    })
  }
  return (
    <>
      {datos.bloqueosActivacion.length > 0 && (
        <Aviso>
          <p>{t('Requisitos pendientes de activación')}</p>
          <ul className="list-disc pl-5">{datos.bloqueosActivacion.map(bloqueo => <li key={bloqueo}>{bloqueo}</li>)}</ul>
        </Aviso>
      )}
      {datos.bovedas.length === 0 && <Aviso>{t('No hay bóvedas registradas.')}</Aviso>}
      {datos.bovedas.length > 0 && <ul className="divide-y divide-border rounded-md border border-border">
        {datos.bovedas.map(boveda => <li key={boveda.idBoveda} className="grid gap-2 px-3 py-2 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{boveda.codigoBoveda} · {tKnown(nombreTipoBoveda[boveda.tipoBoveda])}</span>
            <span>{tKnown({ A: 'Activa', I: 'Inactiva', E: 'Eliminada' }[boveda.estado])}</span>
          </div>
          {puedeEditar && boveda.estado === 'I' && agencia.estado === 'A' && (
            <p className="text-muted-foreground">{agencia.tipoAgencia === 'Matriz'
              ? t('La Matriz permanece activa. Sus bóvedas inactivas se conservan.')
              : t('Desactiva la agencia para habilitar la eliminación.')}</p>
          )}
          {puedeEditar && (boveda.estado === 'A' || (boveda.estado === 'I' && agencia.estado !== 'A')) && (
            <Button
              className="justify-self-start"
              variant="outline"
              size="sm"
              disabled={baja.isPending || guardar.isPending || confirmacion !== undefined}
              aria-label={t(boveda.estado === 'A' ? 'Desactivar bóveda {codigo}' : 'Eliminar bóveda {codigo}', { codigo: boveda.codigoBoveda })}
              onClick={() => {
                baja.reset()
                guardar.reset()
                setConfirmacion({ boveda, estado: boveda.estado === 'A' ? 'I' : 'E' })
              }}
            >
              {t(boveda.estado === 'A' ? 'Desactivar' : 'Eliminar')}
            </Button>
          )}
          {confirmacion?.boveda.idBoveda === boveda.idBoveda && (
            <div role="group" aria-label={t('Confirmar cambio de {codigo}', { codigo: boveda.codigoBoveda })} className="grid gap-2">
              <p>{confirmacion.estado === 'I'
                ? t('¿Desactivar la bóveda {codigo}?', { codigo: boveda.codigoBoveda })
                : t('¿Eliminar la bóveda {codigo}? Se conservará su historial.', { codigo: boveda.codigoBoveda })}</p>
              {baja.isError && <Aviso tono="error" error={baja.error}>{mensajeErrorAgenciaLocalizado(toApiError(baja.error), tKnown)}</Aviso>}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant={confirmacion.estado === 'E' ? 'destructive' : 'default'} disabled={baja.isPending} onClick={() => baja.mutate(confirmacion)}>
                  {baja.isPending ? t('Guardando…') : confirmacion.estado === 'E' ? t('Confirmar eliminación') : t('Confirmar desactivación')}
                </Button>
                <Button variant="ghost" size="sm" disabled={baja.isPending} onClick={() => setConfirmacion(undefined)}>{t('Cancelar')}</Button>
              </div>
            </div>
          )}
        </li>)}
      </ul>}
      {baja.isSuccess && <Aviso>{t(baja.data.estado === 'E' ? 'Bóveda {codigo} eliminada.' : 'Bóveda {codigo} desactivada.', { codigo: baja.data.codigoBoveda })}</Aviso>}
      {puedeEditar && <form className="grid gap-3" onSubmit={crear}>
        <div className="grid gap-1">
          <Label htmlFor="tipo-boveda-agencia">{t('Tipo de bóveda')}</Label>
          <select id="tipo-boveda-agencia" className="rounded-md border border-input bg-field p-2" value={tipoSeleccionado} disabled={guardar.isPending}
            onChange={event => { setTipo(tipoBovedaAgencia.parse(event.target.value)); setSuperior('') }}>
            {opcionesTipo.map(opcion => <option key={opcion} value={opcion}>{tKnown(nombreTipoBoveda[opcion])}</option>)}
          </select>
        </div>
        {tipoSeleccionado !== 'General' && <div className="grid gap-1">
          <Label htmlFor="superior-boveda-agencia">{t('Bóveda superior')}</Label>
          <select id="superior-boveda-agencia" className="rounded-md border border-input bg-field p-2" value={superior} required disabled={guardar.isPending}
            onChange={event => setSuperior(event.target.value)}>
            <option value="">{candidatas.length ? t('Selecciona la bóveda') : t('Aún no hay una bóveda superior activa')}</option>
            {candidatas.map(boveda => <option key={boveda.idBoveda} value={boveda.idBoveda}>{boveda.codigoBoveda} · {t('Agencia {id}', { id: boveda.idAgencia })}</option>)}
          </select>
        </div>}
        <div className="grid gap-1">
          <Label htmlFor="codigo-boveda-agencia">{t('Código')}</Label>
          <Input id="codigo-boveda-agencia" value={codigo} required autoComplete="off" readOnly={guardar.isPending} onChange={event => setCodigo(event.target.value)} aria-invalid={Boolean(errores.codigo)} aria-describedby="codigo-boveda-agencia-regla" />
          <p id="codigo-boveda-agencia-regla" role={errores.codigo ? 'alert' : undefined} className={errores.codigo ? 'text-sm text-destructive' : 'text-xs text-muted-foreground'}>{t(errores.codigo ?? 'Máximo 10 caracteres: letras sin tilde, números, guion (-) y guion bajo (_).')}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-1">
            <Label htmlFor="minimo-boveda-agencia">{t('Límite mínimo (USD)')}</Label>
            <Input id="minimo-boveda-agencia" inputMode="decimal" required value={minimo} readOnly={guardar.isPending} onChange={event => setMinimo(event.target.value)} aria-invalid={Boolean(errores.minimo)} />
            {errores.minimo && <p role="alert" className="text-sm text-destructive">{t(errores.minimo)}</p>}
          </div>
          <div className="grid gap-1">
            <Label htmlFor="maximo-boveda-agencia">{t('Límite máximo (USD)')}</Label>
            <Input id="maximo-boveda-agencia" inputMode="decimal" required value={maximo} readOnly={guardar.isPending} onChange={event => setMaximo(event.target.value)} aria-invalid={Boolean(errores.maximo)} />
            {errores.maximo && <p role="alert" className="text-sm text-destructive">{t(errores.maximo)}</p>}
          </div>
        </div>
        {guardar.isError && <Aviso tono="error" error={guardar.error}>{mensajeErrorAgenciaLocalizado(toApiError(guardar.error), tKnown)}</Aviso>}
        {guardar.isSuccess && <Aviso>{t('Bóveda {codigo} registrada.', { codigo: guardar.data.codigoBoveda })}</Aviso>}
        <Button type="submit" disabled={guardar.isPending || confirmacion !== undefined || baja.isPending || (tipoSeleccionado !== 'General' && !superior)}>{t('Registrar bóveda')}</Button>
      </form>}
    </>
  )
}
