import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Eye } from 'lucide-react'

import type { Message } from '@/shared/i18n/catalog'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  ErrorApi,
  Input,
  InsigniaEstado,
  Label,
  Paginacion,
} from '@/shared/ui'
import { CLIENTES_ROLES, hasAnyRole, useAuthStore } from '@/features/auth'
import { listarEnvios, obtenerEnvio } from '@/features/notificaciones/api/notificaciones.api'
import { CANALES, ESTADOS_ENVIO, filtrosEnviosSchema, type Envio, type FiltrosEnvios } from '@/features/notificaciones/api/notificaciones.contract'
import { SelectorCliente } from '@/features/notificaciones/components/SelectorCliente'
import {
  diaEcuador,
  fechaHora,
  NOMBRE_CANAL,
  NOMBRE_CATEGORIA,
  NOMBRE_ESTADO,
  textoMotivo,
  TONO_ESTADO,
  TONO_INTENTO,
} from '@/features/notificaciones/lib/presentacion'

const PAGE_SIZE = 25
const SELECT = 'h-9 rounded-xl border border-border bg-field px-3 text-sm text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50'

/** NOT-I01 · Avisos enviados por la entidad de la sesión, con cada intento por canal. Solo lectura. */
export function HistorialAvisosPage() {
  const t = useTranslate()
  const validar = useTranslateKnown()
  const idioma = useLanguage()
  const roles = useAuthStore((state) => state.user?.roles) ?? []
  // El auditor no puede buscar clientes por nombre: filtra por el número que ve en la tabla
  const buscaClientes = hasAnyRole(roles, CLIENTES_ROLES.consultar)
  const { register, handleSubmit, setValue, formState: { errors } } = useForm<FiltrosEnvios>({
    resolver: zodResolver(filtrosEnviosSchema),
    defaultValues: { desde: diaEcuador(-6), hasta: diaEcuador(), idCliente: '', evento: '', canal: '', estado: '' },
  })
  const [filtros, setFiltros] = useState<FiltrosEnvios>(() => ({ desde: diaEcuador(-6), hasta: diaEcuador(), idCliente: '', evento: '', canal: '', estado: '' }))
  const [page, setPage] = useState(1)
  const [elegido, setElegido] = useState<number | null>(null)

  const envios = useQuery({
    queryKey: ['notificaciones', 'envios', filtros, page],
    queryFn: () => listarEnvios(filtros, page, PAGE_SIZE),
    gcTime: 0,
  })
  const totalPaginas = envios.data ? Math.max(1, Math.ceil(envios.data.total / PAGE_SIZE)) : 1
  const buscar = handleSubmit((form) => {
    setPage(1)
    setFiltros(form)
  })
  const destinatario = (envio: Envio) =>
    envio.idCliente !== null
      ? `${envio.cliente ?? t('Cliente')} · #${envio.idCliente}`
      : t('Usuario #{id}', { id: envio.idUsuario ?? '—' })

  const error = (campo: keyof FiltrosEnvios) =>
    errors[campo] && <p id={`not-${campo}-error`} role="alert" className="text-xs text-destructive">{validar(errors[campo].message ?? '')}</p>
  const a11y = (campo: keyof FiltrosEnvios) => ({
    id: `not-${campo}`,
    'aria-invalid': !!errors[campo],
    'aria-describedby': errors[campo] ? `not-${campo}-error` : undefined,
  })

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Historial de avisos')}</h1>
        <p className="text-muted-foreground">{t('Avisos enviados a clientes y usuarios, con cada intento por canal. Fechas en hora de Ecuador.')}</p>
      </div>

      <form noValidate onSubmit={(e) => void buscar(e)} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(['desde', 'hasta'] as const).map((campo) => (
            <div key={campo} className="flex flex-col gap-1.5">
              <Label htmlFor={`not-${campo}`}>{campo === 'desde' ? t('Desde') : t('Hasta')} {t('(obligatorio)')}</Label>
              <Input type="date" {...a11y(campo)} {...register(campo)} />
              {error(campo)}
            </div>
          ))}
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor="not-idCliente">{buscaClientes ? t('Cliente') : t('Número de cliente')}</Label>
            {buscaClientes
              ? <SelectorCliente id="not-idCliente" onChange={(id) => setValue('idCliente', id)} />
              : <Input inputMode="numeric" autoComplete="off" {...a11y('idCliente')} {...register('idCliente')} />}
            {error('idCliente')}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="not-evento">{t('Código del evento')}</Label>
            <Input autoComplete="off" maxLength={40} {...a11y('evento')} {...register('evento', { setValueAs: (v: string) => v.toUpperCase() })} />
            {error('evento')}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="not-canal">{t('Canal')}</Label>
            <select id="not-canal" className={SELECT} {...register('canal')}>
              <option value="">{t('Todos')}</option>
              {CANALES.map((canal) => <option key={canal} value={canal}>{t(NOMBRE_CANAL[canal])}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="not-estado">{t('Estado')}</Label>
            <select id="not-estado" className={SELECT} {...register('estado')}>
              <option value="">{t('Todos')}</option>
              {ESTADOS_ENVIO.map((estado) => <option key={estado} value={estado}>{t(NOMBRE_ESTADO[estado])}</option>)}
            </select>
          </div>
        </div>
        <Button type="submit" className="self-start" disabled={envios.isFetching}>{t('Buscar')}</Button>
      </form>

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        {envios.isPending && <p role="status">{t('Cargando avisos…')}</p>}
        {envios.isError && <ErrorApi error={envios.error} reintentar={() => void envios.refetch()} />}
        {envios.data && (
          <>
            {envios.data.items.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">{t('Historial de avisos')}</caption>
                  <thead>
                    <tr className="border-b border-border">
                      {(['Fecha', 'Destinatario', 'Evento', 'Tipo de aviso', 'Estado', 'Motivo', 'Acciones'] as const).map((titulo) => (
                        <th key={titulo} scope="col" className="p-2">{t(titulo)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {envios.data.items.map((envio) => (
                      <tr key={envio.idEnvio} className="border-b border-border">
                        <td className="p-2 whitespace-nowrap">{fechaHora(envio.creadoUtc, idioma)}</td>
                        <td className="p-2 wrap-break-word">{destinatario(envio)}</td>
                        <td className="p-2">{envio.evento}</td>
                        <td className="p-2">{t(NOMBRE_CATEGORIA[envio.categoria])}</td>
                        <td className="p-2"><InsigniaEstado tono={TONO_ESTADO[envio.estado]}>{t(NOMBRE_ESTADO[envio.estado])}</InsigniaEstado></td>
                        <td className="p-2">{textoMotivo(envio.motivoNoEnvio, t)}</td>
                        <td className="p-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            aria-label={t('Ver intentos del aviso #{id}', { id: envio.idEnvio })}
                            onClick={() => setElegido(envio.idEnvio)}
                          >
                            <Eye className="size-4" />
                            {t('Detalle')}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p role="status">{t('No hay avisos con esos filtros.')}</p>
            )}
            <Paginacion
              resumen={t('Página {page} de {totalPaginas} · {total} avisos', { page, totalPaginas, total: envios.data.total })}
              page={page}
              totalPaginas={totalPaginas}
              ocupado={envios.isFetching}
              onCambiar={setPage}
            />
          </>
        )}
      </section>

      <Dialog open={elegido !== null} onOpenChange={(abierto) => { if (!abierto) setElegido(null) }}>
        <DialogContent className="max-h-[85vh] gap-5 overflow-y-auto p-6 sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-heading">{t('Aviso #{id}', { id: elegido ?? '' })}</DialogTitle>
            <DialogDescription>{t('El contacto se muestra enmascarado. Esta consulta queda registrada en la bitácora.')}</DialogDescription>
          </DialogHeader>
          {elegido !== null && <DetalleAviso key={elegido} idEnvio={elegido} destinatario={destinatario} />}
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function DetalleAviso({ idEnvio, destinatario }: { idEnvio: number; destinatario: (envio: Envio) => string }) {
  const t = useTranslate()
  const idioma = useLanguage()
  const detalle = useQuery({
    queryKey: ['notificaciones', 'envio', idEnvio],
    queryFn: () => obtenerEnvio(idEnvio),
    gcTime: 0,
    // Cada lectura deja constancia: no se repite al volver a la ventana
    refetchOnWindowFocus: false,
  })
  if (detalle.isPending) return <p role="status">{t('Cargando avisos…')}</p>
  if (detalle.isError) return <ErrorApi error={detalle.error} reintentar={() => void detalle.refetch()} />
  const envio = detalle.data
  return (
    <div className="flex flex-col gap-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <InsigniaEstado tono={TONO_ESTADO[envio.estado]}>{t(NOMBRE_ESTADO[envio.estado])}</InsigniaEstado>
        {envio.motivoNoEnvio && <span className="text-muted-foreground">{textoMotivo(envio.motivoNoEnvio, t)}</span>}
      </div>
      <dl className="grid gap-3 rounded-xl border border-border bg-muted/30 p-4 sm:grid-cols-2">
        {([
          ['Destinatario', destinatario(envio)],
          ['Remitente', envio.remitente],
          ['Evento', envio.evento],
          ['Creado', fechaHora(envio.creadoUtc, idioma)],
          [envio.proximoUtc ? 'Próximo intento' : 'Terminado', fechaHora(envio.proximoUtc ?? envio.finUtc, idioma)],
        ] satisfies [Message, string][]).map(([titulo, valor]) => (
          <div key={titulo}>
            <dt className="text-xs text-muted-foreground">{t(titulo)}</dt>
            <dd className="wrap-break-word">{valor}</dd>
          </div>
        ))}
        <div className="sm:col-span-2">
          <dt className="text-xs text-muted-foreground">{envio.contenidos.length ? t('Texto del sistema') : t('Texto enviado')}</dt>
          <dd className="wrap-break-word whitespace-pre-wrap"><strong>{envio.asunto}</strong>{'\n'}{envio.texto}</dd>
        </div>
        {envio.contenidos.map((c) => (
          <div key={c.canal} className="sm:col-span-2">
            <dt className="text-xs text-muted-foreground">{t('Texto por {canal} · versión {version}', { canal: t(NOMBRE_CANAL[c.canal]), version: c.version ?? '—' })}</dt>
            <dd className="wrap-break-word whitespace-pre-wrap"><strong>{c.asunto}</strong>{'\n'}{c.texto}</dd>
          </div>
        ))}
        {envio.motivoSinPlantilla && (
          <div className="sm:col-span-2">
            <dt className="text-xs text-muted-foreground">{t('Por qué se usó el texto del sistema')}</dt>
            <dd>{textoMotivo(envio.motivoSinPlantilla, t)}</dd>
          </div>
        )}
      </dl>
      <h3 className="text-base font-semibold text-heading">{t('Intentos por canal')}</h3>
      {envio.intentos.length === 0 ? (
        <p role="status">{t('Todavía no hay intentos.')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <caption className="sr-only">{t('Intentos por canal')}</caption>
            <thead>
              <tr className="border-b border-border">
                {(['Hora', 'Canal', 'Contacto', 'Resultado', 'Motivo'] as const).map((titulo) => (
                  <th key={titulo} scope="col" className="p-2">{t(titulo)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {envio.intentos.map((intento) => (
                <tr key={`${intento.canal}-${intento.numero}`} className="border-b border-border">
                  <td className="p-2 whitespace-nowrap">{fechaHora(intento.finUtc ?? intento.inicioUtc, idioma)}</td>
                  <td className="p-2 whitespace-nowrap">{t(NOMBRE_CANAL[intento.canal])} · {intento.numero}</td>
                  <td className="p-2">{intento.destino}</td>
                  <td className="p-2"><InsigniaEstado tono={TONO_INTENTO[intento.resultado]}>{t(NOMBRE_ESTADO[intento.resultado])}</InsigniaEstado></td>
                  <td className="p-2">{textoMotivo(intento.detalle, t)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {envio.aplazamientos.length > 0 && (
        <>
          <h3 className="text-base font-semibold text-heading">{t('Aplazamientos')}</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <caption className="sr-only">{t('Aplazamientos')}</caption>
              <thead>
                <tr className="border-b border-border">
                  {(['Hora', 'En espera hasta', 'Motivo'] as const).map((titulo) => (
                    <th key={titulo} scope="col" className="p-2">{t(titulo)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {envio.aplazamientos.map((aplazamiento, i) => (
                  <tr key={i} className="border-b border-border">
                    <td className="p-2 whitespace-nowrap">{fechaHora(aplazamiento.registradoUtc, idioma)}</td>
                    <td className="p-2 whitespace-nowrap">{fechaHora(aplazamiento.hastaUtc, idioma)}</td>
                    <td className="p-2">{textoMotivo(aplazamiento.motivo, t)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
