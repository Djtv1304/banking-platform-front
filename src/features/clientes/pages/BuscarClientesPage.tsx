import { useExportacion } from '@/features/aprobaciones/useExportacion'
import { Link, useLocation } from 'react-router'
import { useEffect, useState, type MouseEvent } from 'react'
import { condicionesDesdeNavegacion, type CondicionesSimulacion } from '@/features/credito/simulacion'
import { ChevronLeft, ChevronRight, Download, Info, LoaderCircle, RotateCcw, Search, SearchX } from 'lucide-react'

import { cn } from '@/shared/lib'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { LOCALES } from '@/shared/i18n/language-store'
import { ErrorCliente } from '@/features/clientes/components/ErrorCliente'
import { Badge, Button, Input } from '@/shared/ui'
import { usePuedeFuncion, useAuthStore, usePermisos } from '@/features/auth'
import { useAgencias } from '@/features/catalogos'
import { exportarClientes } from '@/features/clientes/api/clientes.api'
import { ESTADOS_CLIENTE, TIPOS_CLIENTE, type PaginaClientes, type ParametrosBusqueda } from '@/features/clientes/api/clientes.contract'
import { Field, fieldClassName } from '@/features/clientes/components/form-fields'
import { useBuscarClientes } from '@/features/clientes/hooks/useConsultaClientes'
import { useFiltrosClientes } from '@/features/clientes/hooks/useFiltrosClientes'
import { useRetornoBusquedaClientes } from '@/features/clientes/lib/retorno-busqueda'
import { accesoDatosSensibles } from '@/features/clientes/lib/gestion-clientes'
import {
  armarBusqueda,
  FILTROS_TEXTO,
  NOMBRE_MAX,
  nombreVisible,
  ORDENES,
  TIPO_CLIENTE_LABEL,
  totalPaginas,
  esEstadoCliente,
  varianteEstado,
} from '@/features/clientes/lib/consulta'

/*
 * C-03 / E5-05 · Búsqueda de clientes (POST /clientes/busqueda).
 *
 * Los filtros viven en el estado del componente y viajan en el cuerpo del POST, nunca en la URL:
 * documento, nombre, teléfono y correo no deben quedar en el historial ni en los logs (ASVS 14.2.1).
 * Sin al menos un filtro no se consulta. Los resultados llegan enmascarados.
 */

const selectClassName = cn(
  fieldClassName,
  'w-full border text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:scheme-dark',
)

type FiltroTexto = (typeof FILTROS_TEXTO)[number]

export function BuscarClientesPage({ modo = 'clientes' }: { modo?: 'clientes' | 'solicitudes' }) {
  const ubicacion = useLocation()
  const simulacion = modo === 'solicitudes' ? condicionesDesdeNavegacion(ubicacion.state) : undefined
  const t = useTranslate()
  const localize = useTranslateKnown()
  const language = useLanguage()
  const retorno = useRetornoBusquedaClientes()
  const inicial = modo === 'clientes' ? retorno?.leer() : undefined
  const [restaurada] = useState(() => inicial !== undefined)
  const { filtros, busqueda, cambiar, limpiar, buscar, irAPagina, iniciarComposicion, terminarComposicion } = useFiltrosClientes(inicial)
  const aplicada = armarBusqueda(busqueda.filtros, busqueda.page)
  const borrador = armarBusqueda(filtros, 1)
  const consulta = useBuscarClientes(aplicada.params, restaurada)
  useEffect(() => {
    if (modo === 'clientes') retorno?.limpiar()
  }, [retorno, modo])
  useEffect(() => {
    if (modo === 'clientes' && !consulta.isPlaceholderData && consulta.isSuccess && aplicada.params) {
      const ultima = totalPaginas(consulta.data.total, consulta.data.pageSize)
      if (busqueda.page > ultima) irAPagina(ultima)
    }
  }, [consulta.isPlaceholderData, consulta.isSuccess, consulta.data, aplicada.params, busqueda.page, irAPagina, modo])
  const agencias = useAgencias()
  const roles = useAuthStore((estado) => estado.user?.roles)
  const permisos = usePermisos()
  const puedeExportar = usePuedeFuncion('clientes.exportar', accesoDatosSensibles(roles ?? [], permisos).exportar)
  // El backend exige además el permiso org-exportar de WorkOS, aunque la función esté concedida.
  const faltaPermisoExportar = !permisos.includes('organizacionExportar')
  const exportacion = useExportacion({
    recurso: puedeExportar && !faltaPermisoExportar ? 'clientes' : undefined,
    mutationFn: (params: ParametrosBusqueda, signal) => exportarClientes(params, signal) })
  const esperandoTexto = FILTROS_TEXTO.some((campo) => filtros[campo].trim() !== busqueda.filtros[campo].trim())
  const actualizando = aplicada.params !== null && (esperandoTexto || consulta.isFetching)
  const texto = (campo: FiltroTexto) => ({
    value: filtros[campo],
    onChange: (event: { target: { value: string } }) => cambiar(campo, event.target.value),
    onCompositionStart: iniciarComposicion,
    onCompositionEnd: (event: { currentTarget: { value: string } }) => terminarComposicion(campo, event.currentTarget.value),
  })
  const aplicarSiValido = () => { if (!borrador.aviso) buscar() }

  return (
    <div className="mx-auto w-full max-w-6xl">
      <h1 className="text-[40px] leading-tight font-bold tracking-tight text-heading">{modo === 'solicitudes' ? t("Solicitudes de crédito") : t("Consultar clientes")}</h1>
      <p className="mt-2 text-base text-muted-foreground">
        {modo === 'solicitudes'
          ? t("Busca al cliente para consultar sus solicitudes o registrar una nueva.")
          : t("Busca por documento, nombre, teléfono, correo, estado o agencia de registro y abre la ficha del cliente que atiendes.")}
      </p>

      <form
        onSubmit={(event) => { event.preventDefault(); aplicarSiValido() }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
          if ((event.target as HTMLElement).tagName !== 'INPUT') return
          event.preventDefault()
          aplicarSiValido()
        }}
        noValidate
        role="search"
        aria-label={t("Filtros de clientes")}
        className="mt-8 grid gap-5 rounded-2xl border border-border bg-card p-5 sm:grid-cols-2 sm:p-6 lg:grid-cols-3"
      >
        <Field id="clientes-identificacion" label={t("Documento exacto")}>
          <Input id="clientes-identificacion" autoComplete="off" maxLength={13} placeholder={t("Cédula, RUC o pasaporte")}
            className={fieldClassName} {...texto('identificacion')} />
        </Field>

        <Field id="clientes-nombre" label={t("Nombre o razón social")}>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input id="clientes-nombre" type="search" autoComplete="off" maxLength={NOMBRE_MAX}
              placeholder={t("Al menos 3 letras del inicio de un nombre o apellido")} className={cn(fieldClassName, 'pl-12')}
              aria-describedby="clientes-busqueda-ayuda" {...texto('nombre')} />
          </div>
        </Field>

        <Field id="clientes-telefono" label={t("Teléfono")}>
          <Input id="clientes-telefono" type="tel" autoComplete="off" maxLength={25} placeholder={t("Celular o convencional completo")}
            className={fieldClassName} {...texto('telefono')} />
        </Field>

        <Field id="clientes-email" label={t("Correo exacto")}>
          <Input id="clientes-email" type="email" autoComplete="off" maxLength={150} placeholder="nombre@example.com"
            className={fieldClassName} {...texto('email')} />
        </Field>

        <Field id="clientes-numero-anterior" label={t("Número anterior (entidad absorbida)")}>
          <Input id="clientes-numero-anterior" autoComplete="off" maxLength={40}
            className={fieldClassName} {...texto('numeroAnterior')} />
        </Field>

        <Field id="clientes-estado" label={t("Estado")}>
          <select id="clientes-estado" className={selectClassName} value={filtros.estado}
            onChange={(event) => cambiar('estado', ESTADOS_CLIENTE.find((estado) => estado === event.target.value) ?? '')}>
            <option value="">{t("Todos")}</option>
            {ESTADOS_CLIENTE.map((estado) => (
              <option key={estado} value={estado}>
                {localize(estado)}
              </option>
            ))}
          </select>
        </Field>

        <Field id="clientes-agencia" label={t("Agencia de registro")}>
          <select id="clientes-agencia" className={selectClassName} value={filtros.idAgenciaRegistro}
            onChange={(event) => cambiar('idAgenciaRegistro', event.target.value)}>
            <option value="">{agencias.isPending ? t('Cargando agencias…') : t('Todas')}</option>
            {agencias.data.map((agencia) => (
              <option key={agencia.idAgencia} value={agencia.idAgencia}>
                {agencia.idAgencia} · {agencia.nombre}
              </option>
            ))}
          </select>
        </Field>

        <Field id="clientes-tipo" label={t("Tipo de cliente")}>
          <select id="clientes-tipo" className={selectClassName} value={filtros.tipoCliente}
            onChange={(event) => cambiar('tipoCliente', TIPOS_CLIENTE.find((tipo) => tipo === event.target.value) ?? '')}>
            <option value="">{t("Todos")}</option>
            {TIPOS_CLIENTE.map((tipo) => (
              <option key={tipo} value={tipo}>
                {localize(TIPO_CLIENTE_LABEL[tipo])}
              </option>
            ))}
          </select>
        </Field>

        <Field id="clientes-orden" label={t("Ordenar por")}>
          <select id="clientes-orden" className={selectClassName} value={filtros.sort}
            onChange={(event) => cambiar('sort', ORDENES.find((orden) => orden.value === event.target.value)?.value ?? ORDENES[0].value)}>
            {ORDENES.map((orden) => (
              <option key={orden.value} value={orden.value}>
                {localize(orden.label)}
              </option>
            ))}
          </select>
        </Field>

        <p id="clientes-busqueda-ayuda" className="text-sm text-muted-foreground sm:col-span-2 lg:col-span-3">
          {t("Indica al menos un filtro (el tipo de cliente solo acota). La lista se actualiza al dejar de escribir o cambiar un filtro; Enter busca de inmediato.")}
        </p>
        {borrador.aviso && (
          <p role="status" className="flex items-center gap-2 text-sm text-heading sm:col-span-2 lg:col-span-3">
            <Info aria-hidden className="size-4 shrink-0" />
            {localize(borrador.aviso)}
          </p>
        )}
        <div className="flex flex-col-reverse gap-3 sm:col-span-2 sm:flex-row sm:justify-end lg:col-span-3">
          {puedeExportar && (
            <Button type="button" variant="outline" className="h-[52px] rounded-xl px-6 text-base"
              disabled={!aplicada.params || exportacion.isPending || faltaPermisoExportar}
              aria-describedby={faltaPermisoExportar ? 'clientes-exportar-ayuda' : undefined}
              onClick={() => { if (aplicada.params) exportacion.mutate(aplicada.params) }}>
              <Download aria-hidden />
              {exportacion.ocupado ? t('Preparando CSV…') : t('Exportar CSV')}
            </Button>
          )}
          <Button type="button" variant="outline" onClick={limpiar} className="h-[52px] rounded-xl px-6 text-base">
            <RotateCcw />
            {t("Limpiar")}
          </Button>
          <Button type="submit" disabled={borrador.aviso !== null} className="h-[52px] rounded-xl px-6 text-base">
            <Search aria-hidden />
            {t("Buscar")}
          </Button>
        </div>
        {puedeExportar && faltaPermisoExportar && (
          <p id="clientes-exportar-ayuda" className="text-sm text-muted-foreground sm:col-span-2 lg:col-span-3">
            {t("Para exportar, tu usuario necesita el permiso org-exportar en WorkOS. Pídeselo al administrador.")}
          </p>
        )}
        {exportacion.isSuccess && (
          <p role="status" className="text-sm text-link sm:col-span-2 lg:col-span-3">{t("Se descargó clientes.csv con los datos enmascarados.")}</p>
        )}
        {exportacion.aviso}
      </form>

      <section aria-label={t("Resultados")} className="mt-8" aria-busy={actualizando}>
        <p role="status" aria-atomic="true" className="mb-3 text-sm text-muted-foreground">
          {actualizando
            ? t('Actualizando resultados…')
            : consulta.isSuccess && aplicada.params
              ? t(consulta.data.total === 1 ? '{total} cliente encontrado' : '{total} clientes encontrados', { total: consulta.data.total.toLocaleString(LOCALES[language]) })
              : ''}
        </p>
        {!aplicada.params ? (
          <div role="status" className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card px-6 py-12 text-center">
            <Search aria-hidden className="size-8 text-muted-foreground" />
            <p className="font-semibold text-heading">{t("Escribe un filtro para buscar clientes")}</p>
            <p className="text-sm text-muted-foreground">{t("Por seguridad no se listan todos los clientes.")}</p>
          </div>
        ) : consulta.isError ? (
          <div><p>{t('No se pudo buscar clientes.')}</p><ErrorCliente error={consulta.error} reintentar={() => void consulta.refetch()} /></div>
        ) : consulta.isPending ? (
          <p role="status" className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
            <LoaderCircle className="size-5 animate-spin" />
            {t('Buscando clientes…')}
          </p>
        ) : (
          <Resultados
            pagina={consulta.data}
            solicitudes={modo === 'solicitudes'}
            simulacion={simulacion}
            cambiando={consulta.isPlaceholderData || actualizando}
            onCambiarPagina={irAPagina}
            onAbrir={(event) => {
              if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
              if (modo === 'clientes' && retorno) {
                retorno.guardar({ filtros, busqueda: esperandoTexto ? { filtros, page: 1 } : busqueda })
              }
            }}
          />
        )}
      </section>
    </div>
  )
}

interface ResultadosProps {
  pagina: PaginaClientes
  solicitudes: boolean
  simulacion?: CondicionesSimulacion
  /** Mientras llega otra página se sigue viendo la anterior */
  cambiando: boolean
  onCambiarPagina: (page: number) => void
  onAbrir: (event: MouseEvent<HTMLAnchorElement>) => void
}

function Resultados({ pagina, cambiando, onCambiarPagina, onAbrir, solicitudes, simulacion }: ResultadosProps) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const language = useLanguage()
  const { items, page, pageSize, total } = pagina
  const paginas = totalPaginas(total, pageSize)

  return (
    <div className="flex flex-col gap-4">
      {items.length === 0 ? (
        <div
          role="status"
          className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card px-6 py-12 text-center"
        >
          <SearchX className="size-8 text-muted-foreground" />
          <p className="font-semibold text-heading">{t("No se encontraron clientes con esos filtros")}</p>
          <p className="text-sm text-muted-foreground">{t("Revisa lo que escribiste o limpia los filtros.")}</p>
        </div>
      ) : (
        <div
          aria-busy={cambiando}
          className={cn(
            'overflow-x-auto rounded-2xl border border-border bg-card transition-opacity',
            cambiando && 'opacity-60',
          )}
        >
          <table className="w-full min-w-[640px] text-left text-sm">
            <caption className="sr-only">{t("Clientes encontrados")}</caption>
            <thead className="border-b border-border text-muted-foreground">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">
                  {t("Cliente")}
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  {t("Identificación")}
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  {t("Tipo")}
                </th>
                <th scope="col" className="px-5 py-3 font-medium">
                  {t("Estado")}
                </th>
                <th scope="col" className="w-12 px-5 py-3">
                  <span className="sr-only">{t("Abrir ficha")}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map((cliente) => (
                <tr key={cliente.idCliente} className="relative transition-colors hover:bg-muted/60">
                  <td className="px-5 py-4">
                    {/* El enlace cubre toda la fila (after:inset-0) */}
                    <Link
                      to={solicitudes ? `/creditos/solicitudes/${cliente.idCliente}` : `/clientes-busqueda/${cliente.idCliente}`}
                      state={solicitudes ? { simulacion, origen: 'solicitudes' } : undefined}
                      onClick={onAbrir}
                      className="font-semibold text-heading outline-none after:absolute after:inset-0 after:rounded-sm focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                    >
                      {nombreVisible(cliente)}
                    </Link>
                  </td>
                  <td className="px-5 py-4 text-muted-foreground tabular-nums">{cliente.identificacion}</td>
                  <td className="px-5 py-4 text-muted-foreground">{localize(TIPO_CLIENTE_LABEL[cliente.tipoCliente])}</td>
                  <td className="px-5 py-4">
                    <Badge variant={varianteEstado(cliente.estado)}>{esEstadoCliente(cliente.estado) ? localize(cliente.estado) : cliente.estado}</Badge>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <ChevronRight aria-hidden className="ml-auto size-4 text-muted-foreground" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {total > 0 && (
        <nav aria-label={t("Paginación")} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {t(total === 1 ? 'Página {page} de {paginas} · {total} resultado' : 'Página {page} de {paginas} · {total} resultados', { page, paginas, total: total.toLocaleString(LOCALES[language]) })}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={cambiando || page <= 1}
              onClick={() => onCambiarPagina(page - 1)}
              className="h-10 rounded-xl px-4"
            >
              <ChevronLeft />
              {t("Anterior")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={cambiando || page >= paginas}
              onClick={() => onCambiarPagina(page + 1)}
              className="h-10 rounded-xl px-4"
            >
              {t("Siguiente")}
              <ChevronRight />
            </Button>
          </div>
        </nav>
      )}
    </div>
  )
}
