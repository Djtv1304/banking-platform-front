import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth'
import {
  listarConsultas, operarConsulta, type OpcionConsulta, type OperacionConsulta,
} from '@/features/clientes/api/consultas-externas'
import { ErrorClientes } from '@/features/clientes/components/consulta-clientes'
import { useArchivosCliente } from '@/features/clientes/hooks/useConsultaClientes'
import { formatearFechaHistorial } from '@/features/clientes/lib/historial'
import { Button, Input } from '@/shared/ui'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'

const finalidades = {
  CONSULTA_IDENTIDAD: 'Identificación',
  CONSULTA_SRI: 'Inscripción tributaria',
} as const
const resultados = {
  ENCONTRADO: 'Encontrado', NO_ENCONTRADO: 'No encontrado', NO_DISPONIBLE: 'No disponible',
  ACTIVO: 'Activo', SUSPENDIDO: 'Suspendido', CANCELADO: 'Cancelado',
} as const

type Props = {
  id: number; editable: boolean; verArchivos: boolean; juridico: boolean; bloqueado: boolean
}

export function ConsultasExternasCliente({ id, editable, verArchivos, juridico, bloqueado }: Props) {
  const t = useTranslate()
  const idioma = useLanguage()
  const cache = useQueryClient()
  const organizacion = useAuthStore(estado => estado.user?.idOrganizacion)
  const actor = useAuthStore(estado => estado.user?.idUsuario)
  const agencia = useAuthStore(estado => estado.user?.idAgencia)
  const clave = ['clientes', id, 'consultas-externas', organizacion, actor, agencia] as const
  const [paginas, setPaginas] = useState<number[]>([])
  const [aviso, setAviso] = useState('')
  const antes = paginas.at(-1) ?? null
  const consulta = useQuery({
    queryKey: [...clave, antes],
    queryFn: ({ signal }) => listarConsultas(id, antes, signal),
    staleTime: 0,
    gcTime: 0,
  })
  const accion = useMutation({
    mutationFn: (operacion: OperacionConsulta) => operarConsulta(id, operacion),
    onMutate: () => setAviso(''),
    onSuccess: async (_, operacion) => {
      setAviso(operacion.tipo === 'otorgar' ? t('Consentimiento registrado.')
        : operacion.tipo === 'retirar' ? t('Consentimiento retirado.') : t('Consulta registrada.'))
      if (operacion.tipo === 'consultar') setPaginas([])
      await cache.invalidateQueries({ queryKey: clave })
    },
    onError: async () => cache.invalidateQueries({ queryKey: clave }),
  })

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        {t('Consultas simuladas. Los resultados no provienen de un proveedor oficial.')}
      </p>
      {consulta.isPending && <p role="status">{t('Cargando consultas…')}</p>}
      {consulta.isError && <ErrorClientes error={consulta.error} reintentar={() => void consulta.refetch()} />}
      {accion.isError && <ErrorClientes error={accion.error} />}
      {aviso && <p role="status">{aviso}</p>}
      {consulta.data?.opciones.filter(opcion => opcion.aplicable || opcion.idConsentimiento !== null).map(opcion => (
        <ConsentimientoConsulta key={`${opcion.finalidad}-${opcion.versionAviso}-${opcion.idConsentimiento}`}
          id={id} opcion={opcion} editable={editable} verArchivos={verArchivos} juridico={juridico}
          bloqueado={bloqueado} ocupado={accion.isPending || consulta.isFetching} operar={accion.mutate} />
      ))}
      {consulta.data && (
        <section className="grid gap-3">
          <h3 className="font-semibold">{t('Historial de consultas')}</h3>
          {consulta.data.historial.length === 0 ? <p>{t('Sin consultas registradas.')}</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead><tr className="border-b border-border">
                  <th scope="col" className="p-2">{t('Finalidad')}</th>
                  <th scope="col" className="p-2">{t('Fecha')}</th>
                  <th scope="col" className="p-2">{t('Consentimiento')}</th>
                  <th scope="col" className="p-2">{t('Resultado')}</th>
                </tr></thead>
                <tbody>{consulta.data.historial.map(fila => (
                  <tr key={fila.idConsulta} className="border-b border-border">
                    <td className="p-2">{t(finalidades[fila.finalidad])}</td>
                    <td className="p-2"><time dateTime={fila.fecha}>{formatearFechaHistorial(fila.fecha, idioma)}</time></td>
                    <td className="p-2">#{fila.idConsentimiento} · {t('Versión')} {fila.versionAviso}
                      <br /><time dateTime={fila.fechaConsentimiento}>{formatearFechaHistorial(fila.fechaConsentimiento, idioma)}</time>
                    </td>
                    <td className="p-2">{t(resultados[fila.resultado])}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {antes !== null && <Button type="button" variant="outline"
              onClick={() => setPaginas(previas => previas.slice(0, -1))}>{t('Más recientes')}</Button>}
            {consulta.data.siguiente !== null && <Button type="button" variant="outline" onClick={() => {
              const siguiente = consulta.data.siguiente
              if (siguiente !== null) setPaginas(previas => [...previas, siguiente])
            }}>{t('Más antiguas')}</Button>}
          </div>
        </section>
      )}
    </div>
  )
}

function ConsentimientoConsulta({
  id, editable, verArchivos, juridico, bloqueado, opcion, ocupado, operar,
}: Props & { opcion: OpcionConsulta; ocupado: boolean; operar: (operacion: OperacionConsulta) => void }) {
  const t = useTranslate()
  const [archivo, setArchivo] = useState('')
  const [firmante, setFirmante] = useState('')
  const [firmado, setFirmado] = useState(false)
  const [motivo, setMotivo] = useState<'ALTA_CLIENTE' | 'ACTUALIZACION_FICHA' | ''>('')
  const [confirmarRetiro, setConfirmarRetiro] = useState(false)
  const puedeOtorgar = editable && opcion.aplicable && !bloqueado && verArchivos && opcion.idConsentimiento === null
  const archivos = useArchivosCliente(id, puedeOtorgar)
  const respaldos = archivos.data?.archivos.filter(item =>
    item.claseDocumento === 'CONSENTIMIENTO' && item.estadoAnalisis === 'Limpio' && !item.reemplazado,
  ) ?? []
  const idFirmante = Number(firmante)
  const idArchivo = Number(archivo)
  const claseSelector = 'rounded-md border border-input bg-background px-3 py-2 text-foreground'
  return (
    <section className="grid gap-3 rounded-xl border border-border p-4">
      <h3 className="font-semibold text-heading">{t(finalidades[opcion.finalidad])}</h3>
      <p className="text-sm">{opcion.aviso}</p>
      <p className="text-sm text-muted-foreground">
        {t('Versión')} {opcion.versionAviso} · {opcion.vigente ? t('Consentimiento vigente') : t('Sin consentimiento vigente')}
      </p>
      {puedeOtorgar && (
        <form className="grid gap-3" onSubmit={evento => {
          evento.preventDefault()
          if (!firmado || !respaldos.some(item => item.idArchivo === idArchivo) ||
            (juridico && (!Number.isInteger(idFirmante) || idFirmante < 1))) return
          operar({ tipo: 'otorgar', finalidad: opcion.finalidad, versionAviso: opcion.versionAviso,
            idArchivo, ...(juridico ? { idRepresentante: idFirmante } : {}) })
        }}>
          {archivos.isError && <ErrorClientes error={archivos.error} />}
          {archivos.isSuccess && respaldos.length === 0 && (
            <p className="text-sm">{t('Carga un consentimiento firmado en la sección Archivos.')}</p>
          )}
          <label className="grid gap-1 text-sm">
            {t('Documento de consentimiento firmado')}
            <select className={claseSelector} required value={archivo} onChange={evento => setArchivo(evento.target.value)}>
              <option value="">{t('Selecciona un archivo')}</option>
              {respaldos.map(item => <option key={item.idArchivo} value={item.idArchivo}>{item.nombreOriginal}</option>)}
            </select>
          </label>
          {juridico && <label className="grid gap-1 text-sm">
            {t('ID del representante firmante')}
            <Input required type="number" min={1} max={2147483647} value={firmante}
              onChange={evento => setFirmante(evento.target.value)} />
          </label>}
          <label className="flex gap-2 text-sm">
            <input type="checkbox" required checked={firmado} onChange={evento => setFirmado(evento.target.checked)} />
            {t('Verifiqué que la firma autoriza la finalidad y la versión del aviso mostradas.')}
          </label>
          <Button className="justify-self-start" type="submit" disabled={ocupado || !archivo || !firmado}>
            {t('Registrar consentimiento')}
          </Button>
        </form>
      )}
      {editable && opcion.idConsentimiento !== null && (
        <div className="flex flex-wrap gap-2">
          {confirmarRetiro ? <>
            <Button variant="destructive" type="button" disabled={ocupado} onClick={() => {
              const idConsentimiento = opcion.idConsentimiento
              if (idConsentimiento !== null) operar({ tipo: 'retirar', idConsentimiento })
            }}>{t('Confirmar retiro')}</Button>
            <Button variant="outline" type="button" onClick={() => setConfirmarRetiro(false)}>{t('Volver')}</Button>
          </> : <Button variant="outline" type="button" disabled={ocupado} onClick={() => setConfirmarRetiro(true)}>
            {t('Retirar consentimiento')}
          </Button>}
        </div>
      )}
      {editable && opcion.aplicable && opcion.vigente && !bloqueado && (
        <form className="flex flex-wrap items-end gap-2" onSubmit={evento => {
          evento.preventDefault()
          if (motivo) operar({ tipo: 'consultar', finalidad: opcion.finalidad, motivo })
        }}>
          <label className="grid gap-1 text-sm">
            {t('Motivo de consulta')}
            <select className={claseSelector} required value={motivo} onChange={evento => {
              const valor = evento.target.value
              setMotivo(valor === 'ALTA_CLIENTE' || valor === 'ACTUALIZACION_FICHA' ? valor : '')
            }}>
              <option value="">{t('Selecciona un motivo')}</option>
              <option value="ALTA_CLIENTE">{t('Alta del cliente')}</option>
              <option value="ACTUALIZACION_FICHA">{t('Actualización de ficha')}</option>
            </select>
          </label>
          <Button type="submit" disabled={ocupado || !motivo}>{t('Ejecutar consulta simulada')}</Button>
        </form>
      )}
    </section>
  )
}
