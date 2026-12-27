import { useTranslate, useLanguage, useTranslateKnown } from '@/shared/i18n/use-translate'
import { useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'

import { useAuthStore } from '@/features/auth'
import { consultarJornadas } from '@/features/caja/api/caja.api'
import { ESTADOS_JORNADA, type Jornada } from '@/features/caja/api/caja.contract'
import { EncabezadoConsultaCaja, FiltroAgencia } from '@/features/caja/components/ConsultaCaja'
import { SelectCampo } from '@/features/caja/components/OperacionVentanilla'
import { CAJA_KEY } from '@/features/caja/hooks/useCaja'
import { useAgenciasCaja } from '@/features/caja/hooks/useAgenciasCaja'
import { ESTADO_JORNADA, formatearFechaHora, formatearMonto } from '@/features/caja/lib/formato'
import { Button, Input, InsigniaEstado, Label, TablaPaginada, type ColumnaTabla } from '@/shared/ui'

const POR_PAGINA = 20
const VACIOS = { agencia: '', estado: '', desde: '', hasta: '' }

export function JornadasCajaPage() {
  const t = useTranslate()
  const language = useLanguage()
  const known = useTranslateKnown()
  const agencias = useAgenciasCaja()
  const usuario = useAuthStore(s => s.user)
  const [campos, setCampos] = useState(VACIOS)
  const [filtros, setFiltros] = useState(VACIOS)
  const [page, setPage] = useState(1)
  const [rangoInvalido, setRangoInvalido] = useState(false)
  const params = {
    idAgencia: filtros.agencia && agencias.puedeConsultar(filtros.agencia) ? filtros.agencia : undefined,
    estado: filtros.estado || undefined,
    desde: filtros.desde || undefined,
    hasta: filtros.hasta || undefined,
    page,
    pageSize: POR_PAGINA,
  }
  const consulta = useQuery({
    queryKey: [...CAJA_KEY, 'consulta-jornadas', usuario?.idUsuario, usuario?.idAgencia, params],
    queryFn: ({ signal }) => consultarJornadas(params, signal),
    retry: false,
  })
  const columnas: ColumnaTabla<Jornada>[] = [
    { id: 'jornada', titulo: t("N.º de jornada"), celda: fila => fila.idJornadaCaja },
    { id: 'agencia', titulo: t("Agencia"), celda: fila => agencias.nombreAgencia(fila.idAgencia) },
    { id: 'apertura', titulo: t("Apertura"), celda: fila => formatearFechaHora(fila.fechaHoraApertura, language) },
    { id: 'cierre', titulo: t("Cierre"), celda: fila => fila.fechaHoraCierre ? formatearFechaHora(fila.fechaHoraCierre, language) : t("Sin cierre") },
    { id: 'inicial', titulo: t("Efectivo inicial"), derecha: true, celda: fila => formatearMonto(fila.dineroInicial, language) },
    { id: 'estado', titulo: t("Estado"), celda: fila => <InsigniaEstado tono={ESTADO_JORNADA[fila.estado].tono}>{known(ESTADO_JORNADA[fila.estado].texto)}</InsigniaEstado> },
  ]
  const total = consulta.data?.total ?? 0

  function buscar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const invalido = !!(campos.desde && campos.hasta && campos.desde > campos.hasta)
    setRangoInvalido(invalido)
    if (invalido) return
    setPage(1)
    setFiltros(campos)
  }

  return <div className="flex w-full min-w-0 flex-col gap-8">
    <EncabezadoConsultaCaja titulo={t("Jornadas de caja")} descripcion={t("Consulta aperturas y cierres por agencia.")} />
    <TablaPaginada etiqueta={t("Jornadas de caja")} columnas={columnas} filas={consulta.data?.items ?? []} claveFila={fila => fila.idJornadaCaja}
      estado={{ cargando: consulta.isPending, error: consulta.error, reintentar: () => void consulta.refetch(), vacio: { titulo: t("No hay jornadas para los filtros seleccionados") } }}
      paginacion={{ resumen: t('{cantidad} jornadas', { cantidad: total }), page, totalPaginas: Math.max(1, Math.ceil(total / POR_PAGINA)), ocupado: consulta.isFetching, onCambiar: setPage }}
      filtros={<form className="grid gap-4" onSubmit={buscar}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <FiltroAgencia agencias={agencias} valor={campos.agencia} alCambiar={agencia => setCampos({ ...campos, agencia })} />
          <div className="grid gap-2"><Label htmlFor="jornada-estado">{t("Estado")}</Label><SelectCampo id="jornada-estado" value={campos.estado} onChange={evento => setCampos({ ...campos, estado: evento.target.value })}><option value="">{t("Todos")}</option>{ESTADOS_JORNADA.map(estado => <option key={estado} value={estado}>{known(ESTADO_JORNADA[estado].texto)}</option>)}</SelectCampo></div>
          <div className="grid gap-2"><Label htmlFor="jornada-desde">{t("Desde")}</Label><Input id="jornada-desde" type="date" className="h-10" value={campos.desde} onChange={evento => { setRangoInvalido(false); setCampos({ ...campos, desde: evento.target.value }) }} /></div>
          <div className="grid gap-2"><Label htmlFor="jornada-hasta">{t("Hasta")}</Label><Input id="jornada-hasta" type="date" className="h-10" value={campos.hasta} aria-invalid={rangoInvalido} aria-describedby={rangoInvalido ? 'error-rango-jornadas' : undefined} onChange={evento => { setRangoInvalido(false); setCampos({ ...campos, hasta: evento.target.value }) }} /></div>
        </div>
        {rangoInvalido && <p id="error-rango-jornadas" role="alert" className="text-sm text-destructive">{t("La fecha final debe ser igual o posterior a la inicial.")}</p>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{t("Buscar")}</Button>
          <Button type="button" variant="outline" onClick={() => { setCampos(VACIOS); setFiltros(VACIOS); setPage(1); setRangoInvalido(false) }}>{t("Limpiar filtros")}</Button>
        </div>
      </form>}
    />
  </div>
}
