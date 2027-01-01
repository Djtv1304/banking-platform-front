import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { aportesAutomaticosKey, consultarOpcionesAporte, registrarAporteAutomatico, type NuevaAutorizacion } from '@/features/cuenta/api/aportes-automaticos.api'
import { autorizacionDesde, vigenciaMaxima, type CamposAporte } from '@/features/cuenta/lib/aporte-automatico'
import { useTranslate } from '@/shared/i18n/use-translate'
import { fechaEcuador } from '@/shared/lib/fecha-partes'
import { Aviso, Button, Cargando, ErrorApi, Input, Label, MontoInput } from '@/shared/ui'

const selectClass = 'w-full rounded-md border border-border bg-background p-2'

/** GOB-I03 · Registro de la autorización firmada; otra persona la verifica antes del primer cobro */
export function NuevoAporteAutomatico({ idCuenta, idCliente, onCerrar }: { idCuenta: number; idCliente: number; onCerrar: () => void }) {
  const t = useTranslate()
  const cache = useQueryClient()
  const [hoy] = useState(() => fechaEcuador())
  const [campos, setCampos] = useState<CamposAporte>({
    cuenta: '', monto: '', modalidad: 'DIA_FIJO', dia: '', credito: '', desde: hoy, hasta: vigenciaMaxima(hoy), archivo: '',
  })
  const [incompleto, setIncompleto] = useState(false)
  const opciones = useQuery({ queryKey: [...aportesAutomaticosKey(idCuenta), 'opciones'], queryFn: () => consultarOpcionesAporte(idCuenta) })
  const registrar = useMutation({
    mutationFn: (datos: NuevaAutorizacion) => registrarAporteAutomatico(idCuenta, datos),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: aportesAutomaticosKey(idCuenta) })
      onCerrar()
    },
  })
  const cambiar = (campo: keyof CamposAporte) => (valor: string) => setCampos((previos) => ({ ...previos, [campo]: valor }))

  function enviar(evento: FormEvent) {
    evento.preventDefault()
    const datos = autorizacionDesde(campos, hoy)
    setIncompleto(datos === null)
    if (datos) registrar.mutate(datos)
  }

  if (opciones.isPending) return <Cargando texto={t('Consultando las cuentas del cliente…')} />
  if (opciones.isError) return <ErrorApi error={opciones.error} reintentar={() => void opciones.refetch()} />
  const { cuentas, creditos, documentos } = opciones.data
  return (
    <form noValidate className="grid gap-4 rounded-xl border border-border p-4 sm:grid-cols-2" onSubmit={enviar}>
      {cuentas.length === 0 && <div className="sm:col-span-2"><Aviso>{t('El cliente no tiene ahorros activos en esta agencia.')}</Aviso></div>}
      {documentos.length === 0 && (
        <div className="sm:col-span-2"><Aviso>
          {t('Falta la autorización de débito firmada. Súbela en los archivos del cliente.')}{' '}
          <Link className="underline" to={`/clientes-busqueda/${idCliente}`}>{t('Ver ficha del cliente')}</Link>
        </Aviso></div>
      )}
      <div className="grid content-start gap-2">
        <Label htmlFor="aporte-cuenta">{t('Cuenta de ahorros que se debita')}</Label>
        <select id="aporte-cuenta" className={selectClass} value={campos.cuenta} onChange={(e) => cambiar('cuenta')(e.target.value)}>
          <option value="" disabled>{t('Selecciona una cuenta')}</option>
          {cuentas.map((c) => <option key={c.idCuenta} value={c.idCuenta}>{`${c.producto} ····${c.terminacion}`}</option>)}
        </select>
      </div>
      <div className="grid content-start gap-2">
        <Label htmlFor="aporte-monto">{t('Monto de cada aporte')}</Label>
        <MontoInput id="aporte-monto" value={campos.monto} onChange={cambiar('monto')} />
      </div>
      <div className="grid content-start gap-2">
        <Label htmlFor="aporte-modalidad">{t('Cuándo se cobra')}</Label>
        <select id="aporte-modalidad" className={selectClass} value={campos.modalidad} onChange={(e) => cambiar('modalidad')(e.target.value)}>
          <option value="DIA_FIJO">{t('Un día fijo del mes')}</option>
          <option value="CON_CUOTA" disabled={creditos.length === 0}>{t('Junto con la cuota del crédito')}</option>
        </select>
      </div>
      {campos.modalidad === 'DIA_FIJO' ? (
        <div className="grid content-start gap-2">
          <Label htmlFor="aporte-dia">{t('Día del mes (1 a 28)')}</Label>
          <Input id="aporte-dia" type="number" inputMode="numeric" min={1} max={28} value={campos.dia} onChange={(e) => cambiar('dia')(e.target.value)} />
        </div>
      ) : (
        <div className="grid content-start gap-2">
          <Label htmlFor="aporte-credito">{t('Crédito')}</Label>
          <select id="aporte-credito" className={selectClass} value={campos.credito} onChange={(e) => cambiar('credito')(e.target.value)}>
            <option value="" disabled>{t('Selecciona un crédito')}</option>
            {creditos.map((credito) => <option key={credito} value={credito}>{credito}</option>)}
          </select>
        </div>
      )}
      <div className="grid content-start gap-2">
        <Label htmlFor="aporte-desde">{t('Desde')}</Label>
        <Input id="aporte-desde" type="date" min={hoy} value={campos.desde} onChange={(e) => cambiar('desde')(e.target.value)} />
      </div>
      <div className="grid content-start gap-2">
        <Label htmlFor="aporte-hasta">{t('Hasta')}</Label>
        <Input id="aporte-hasta" type="date" min={campos.desde} max={campos.desde && vigenciaMaxima(campos.desde)} value={campos.hasta}
          aria-describedby="aporte-hasta-ayuda" onChange={(e) => cambiar('hasta')(e.target.value)} />
        <p id="aporte-hasta-ayuda" className="text-sm text-muted-foreground">{t('Dura dos años como máximo y no se renueva sola.')}</p>
      </div>
      <div className="grid content-start gap-2 sm:col-span-2">
        <Label htmlFor="aporte-documento">{t('Autorización firmada por el cliente')}</Label>
        <select id="aporte-documento" className={selectClass} value={campos.archivo} onChange={(e) => cambiar('archivo')(e.target.value)}>
          <option value="" disabled>{t('Selecciona un documento')}</option>
          {documentos.map((d) => <option key={d.idArchivo} value={d.idArchivo}>{`${d.idArchivo} · ${d.nombre}`}</option>)}
        </select>
      </div>
      <div className="grid gap-3 sm:col-span-2">
        {incompleto && <Aviso tono="error">{t('Revisa los datos: completa todos los campos con valores válidos.')}</Aviso>}
        {registrar.isError && <ErrorApi error={registrar.error} />}
        <p className="text-sm text-muted-foreground">{t('El cobro empieza cuando otra persona verifique la autorización.')}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={registrar.isPending}>{registrar.isPending ? t('Guardando…') : t('Registrar autorización')}</Button>
          <Button type="button" variant="outline" disabled={registrar.isPending} onClick={onCerrar}>{t('Cancelar')}</Button>
        </div>
      </div>
    </form>
  )
}
