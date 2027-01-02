import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router'

import { Button, InsigniaEstado, TablaPaginada, type ColumnaTabla } from '@/shared/ui'
import { CUENTAS_ROLES, hasAnyRole, obtenerContextoAgencias, useAuthStore } from '@/features/auth'
import { useAgencias, useCanales } from '@/features/catalogos'
import { CONTABILIDAD_ROLES } from '@/features/contabilidad'
import { puedeVerHistorialAprobaciones } from '@/features/aprobaciones'
import { puedeSolicitarReverso } from '@/features/caja'
import { REVERSO_ROLES, type CampoOrden } from '@/features/transacciones/api/transacciones.contract'
import { DetalleTransaccionDialog } from '@/features/transacciones/components/DetalleTransaccionDialog'
import { FiltrosTransacciones, type Opcion } from '@/features/transacciones/components/FiltrosTransacciones'
import { useTransacciones } from '@/features/transacciones/hooks/useTransacciones'
import {
  alternarOrden,
  errorConsulta,
  etiquetaCodigo,
  armarParametros,
  etiquetaTipo,
  filaTransaccion,
  filtrosIniciales,
  formatearDinero,
  formatearFechaHora,
  ORDEN_INICIAL,
  resumenPaginacion,
  tonoEstado,
  totalPaginas,
  type FilaTransaccion,
} from '@/features/transacciones/lib/transacciones'

/** E7-12 · Búsqueda de transacciones (TRX-01), su detalle (TRX-02) y el reverso: inmediato para el pago de crédito y con aprobación para la ventanilla (TRX-03, E7-08): SUPERVISOR de su agencia, AUDITOR, CONTADOR y ADMIN */
export function TransaccionesPage() {
  const t = useTranslate()
  const idioma = useLanguage()
  const [filtros, setFiltros] = useState(filtrosIniciales)
  const [orden, setOrden] = useState(ORDEN_INICIAL)
  const [page, setPage] = useState(1)
  // El detalle de un asiento enlaza a la transacción que lo originó con ?transaccion=<id>
  const [parametros, setParametros] = useSearchParams()
  const [seleccionada, setSeleccionada] = useState<number | null>(() => {
    const id = Number(parametros.get('transaccion'))
    return Number.isSafeInteger(id) && id > 0 ? id : null
  })
  const cerrarDetalle = () => {
    setSeleccionada(null)
    if (parametros.has('transaccion')) setParametros((actuales) => { actuales.delete('transaccion'); return actuales }, { replace: true })
  }

  const roles = useAuthStore((s) => s.user?.roles)
  const puedeVerCuentas = hasAnyRole(roles ?? [], CUENTAS_ROLES.consultar)
  const puedeReversar = hasAnyRole(roles ?? [], REVERSO_ROLES)
  const permisos = useAuthStore((s) => s.user?.permisos)
  const solicitaReverso = puedeSolicitarReverso(roles, permisos)
  const contexto = useQuery({ queryKey: ['auth', 'agencias'], queryFn: ({ signal }) => obtenerContextoAgencias(signal), retry: false })
  const global = contexto.data?.alcanceGlobal ?? false
  // Los asientos se consultan desde la matriz (RequireMatriz en el router)
  const puedeVerAsientos = hasAnyRole(roles ?? [], CONTABILIDAD_ROLES.consultar) && contexto.data?.agenciaEsMatriz === true
  const puedeVerAprobaciones = puedeVerHistorialAprobaciones(roles)
  const agencias = useAgencias()
  const canales = useCanales()

  const nombresAgencia = useMemo(() => new Map(agencias.data.map((a) => [a.idAgencia, `${a.idAgencia} · ${a.nombre}`])), [agencias.data])
  const opcionesCanal = useMemo<Opcion[]>(() => canales.data.map((c) => ({ valor: String(c.idCanal), texto: c.nombreCanal })), [canales.data])
  const nombreAgencia = (idAgencia: string) => nombresAgencia.get(idAgencia) ?? idAgencia
  const nombreCanal = (idCanal: number) => opcionesCanal.find((c) => c.valor === String(idCanal))?.texto ?? `${t('Canal')} ${idCanal}`

  // Sin alcance global la agencia es la de la sesión: no se envía y el backend la toma del contexto
  const consulta = useTransacciones(armarParametros(global ? filtros : { ...filtros, idAgencia: '' }, page, orden))
  const filas = (consulta.data?.items ?? []).map(filaTransaccion)

  const verCuenta = (idCuenta: number) =>
    puedeVerCuentas ? (
      <Link to={`/cuentas/${idCuenta}`} className="font-medium text-link underline-offset-4 hover:underline">
        {t('Ver cuenta')}
      </Link>
    ) : (
      `ID ${idCuenta}`
    )

  const verAsiento = (idAsiento: number, numero: string) =>
    puedeVerAsientos ? (
      <Link to={`/contabilidad/asientos?asiento=${idAsiento}`} className="font-medium text-link underline-offset-4 hover:underline">
        {numero}
      </Link>
    ) : (
      numero
    )

  const verAprobacion = (idSolicitud: number) =>
    puedeVerAprobaciones ? (
      <Link to={`/aprobaciones/${idSolicitud}`} className="font-medium text-link underline-offset-4 hover:underline">
        {t('Solicitud')} {idSolicitud}
      </Link>
    ) : (
      `${t('Solicitud')} ${idSolicitud}`
    )

  const columnas: ColumnaTabla<FilaTransaccion>[] = [
    { id: 'fechaHoraSistema', titulo: t('Fecha y hora'), ordenable: true, celda: (f) => formatearFechaHora(f.fechaHora, idioma), csv: (f) => f.fechaHora },
    {
      id: 'comprobante',
      titulo: t('Comprobante'),
      celda: (f) =>
        f.idTransaccion === null ? (
          f.comprobante
        ) : (
          <Button variant="link" className="h-auto p-0" onClick={() => setSeleccionada(f.idTransaccion)}>
            {f.comprobante === '—' ? `${t('Transacción')} ${f.idTransaccion}` : f.comprobante}
          </Button>
        ),
      csv: (f) => f.comprobante,
    },
    { id: 'tipo', titulo: t('Tipo'), celda: (f) => f.nombreTipoPropio ?? etiquetaTipo(f.tipo, idioma), csv: (f) => f.nombreTipoPropio ?? f.tipo },
    {
      id: 'cuenta',
      titulo: t('Cuenta'),
      celda: (f) => {
        if (f.idCuenta !== null) return verCuenta(f.idCuenta)
        return f.cuentaSolicitada === null ? '—' : `${f.cuentaSolicitada} (${t('no existe')})`
      },
      csv: (f) => f.idCuenta ?? f.cuentaSolicitada,
    },
    { id: 'agencia', titulo: t('Agencia'), celda: (f) => nombreAgencia(f.idAgencia), csv: (f) => f.idAgencia },
    { id: 'canal', titulo: t('Canal'), celda: (f) => (f.idCanal === null ? '—' : nombreCanal(f.idCanal)), csv: (f) => f.idCanal },
    { id: 'monto', titulo: t('Monto'), ordenable: true, derecha: true, celda: (f) => formatearDinero(f.monto, idioma), csv: (f) => f.monto },
    { id: 'estado', titulo: t('Estado'), celda: (f) => <InsigniaEstado tono={tonoEstado(f.estado)}>{etiquetaCodigo(f.estado, idioma)}</InsigniaEstado>, csv: (f) => f.estado },
  ]

  const aplicar = (nuevos: typeof filtros) => {
    setFiltros(nuevos)
    setPage(1)
  }

  const agenciaSesion = contexto.data?.idAgencia

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <header>
        <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{t('Transacciones')}</h1>
        {!global && agenciaSesion && <p className="mt-2 text-base text-muted-foreground">{t('Agencia')} {nombreAgencia(agenciaSesion)}</p>}
      </header>

      <section aria-label={t('Filtros')} className="rounded-3xl border border-border bg-card p-6 sm:p-8">
        <FiltrosTransacciones
          agencias={global ? agencias.data.map((a) => ({ valor: a.idAgencia, texto: nombreAgencia(a.idAgencia) })) : null}
          canales={opcionesCanal}
          consultando={consulta.isFetching}
          onAplicar={aplicar}
        />
      </section>

      <section aria-label={t('Resultados')} className="rounded-3xl border border-border bg-card p-4 sm:p-6">
        <TablaPaginada
          etiqueta={t('Transacciones')}
          columnas={columnas}
          filas={filas}
          claveFila={(f) => f.clave}
          orden={orden}
          onOrdenar={(campo) => {
            setOrden((actual) => alternarOrden(actual, campo as CampoOrden))
            setPage(1)
          }}
          paginacion={{
            resumen: resumenPaginacion(page, consulta.data?.total ?? 0, idioma),
            page,
            totalPaginas: totalPaginas(consulta.data?.total ?? 0),
            ocupado: consulta.isFetching,
            onCambiar: setPage,
          }}
          exportar={{ nombreArchivo: `transacciones-${filtros.desde}-${filtros.hasta}` }}
          estado={{
            cargando: consulta.isPending,
            error: errorConsulta(consulta.error, idioma),
            reintentar: () => void consulta.refetch(),
            vacio: { titulo: t('No hay transacciones con esos filtros'), descripcion: t('Prueba con otras fechas, tipo, estado o canal.') },
          }}
          anchoMinimo="min-w-[960px]"
        />
      </section>

      <DetalleTransaccionDialog
        idTransaccion={seleccionada}
        nombreAgencia={nombreAgencia}
        nombreCanal={nombreCanal}
        verCuenta={verCuenta}
        verAsiento={verAsiento}
        verAprobacion={verAprobacion}
        puedeReversar={puedeReversar}
        puedeSolicitarReverso={solicitaReverso}
        onAbrir={setSeleccionada}
        onCerrar={cerrarDetalle}
      />
    </div>
  )
}
