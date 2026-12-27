import { useMemo, type ReactNode } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'

import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { toApiError } from '@/shared/api'
import { cn } from '@/shared/lib'
import { Aviso, Button, Cargando, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui'
import { hasAnyRole, useAuthStore } from '@/features/auth'
import { TRANSACCIONES_ROLES } from '@/features/transacciones'
import { useAsiento } from '@/features/contabilidad/hooks/useAsientos'
import { AccionesAsiento } from '@/features/contabilidad/components/AccionesAsiento'
import { EstadoAsientoBadge } from '@/features/contabilidad/components/EstadoAsientoBadge'
import { usePlanCuentas } from '@/features/contabilidad/hooks/usePlanCuentas'
import {
  cuadreAsiento,
  esAsientoAnulado,
  esAsientoReversado,
  esReverso,
  etiquetaCuenta,
  etiquetaOrigenAsiento,
  etiquetaUsuarioAsiento,
  formatearFechaHoraAsiento,
  hayLineasEnCuentasDeGrupo,
  idsCuentasDeGrupo,
  lineaEnCuentaDeGrupo,
  MENSAJE_ASIENTO_ANULADO,
  MENSAJE_ASIENTO_REVERSADO,
  MENSAJE_CUENTA_DE_GRUPO,
  mensajeErrorAsientos,
  motivoDescuadre,
  totalesDeLineas,
} from '@/features/contabilidad/lib/asientos'
import { creditoContable, fechaLibro, importeLibro } from '@/features/contabilidad/lib/localizacion-libros'

/** Aviso que no es error: algo a tener en cuenta (mismo tratamiento ámbar que otras confirmaciones) */
function AvisoAdvertencia({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="flex items-start gap-3 rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm text-heading">
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-link" />
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  )
}

interface DetalleAsientoDialogProps {
  /** Asiento abierto; null = cerrado */
  idAsiento: number | null
  /** Nombre de la agencia por id; si falta, se muestra el id */
  agencias: ReadonlyMap<string, string>
  onCerrar: () => void
  /** Abre otro asiento (el que reversó a este) sin cerrar el diálogo */
  onAbrir: (idAsiento: number) => void
}

/** CON-05 · Cabecera y líneas del asiento, con el nombre de cada cuenta tomado del plan de cuentas */
export function DetalleAsientoDialog({ idAsiento, agencias, onCerrar, onAbrir }: DetalleAsientoDialogProps) {
  const t = useTranslate()
  return (
    <Dialog open={idAsiento !== null} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold text-heading">{t('Detalle del asiento')}</DialogTitle>
          <DialogDescription>{t('Cabecera y líneas del asiento, con débitos y créditos por cuenta.')}</DialogDescription>
        </DialogHeader>
        {idAsiento !== null && <Detalle key={idAsiento} idAsiento={idAsiento} agencias={agencias} onAbrir={onAbrir} />}
      </DialogContent>
    </Dialog>
  )
}

function Dato({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-0.5', className)}>
      <dt className="text-xs font-semibold text-muted-foreground uppercase">{label}</dt>
      <dd className="text-sm text-heading">{children}</dd>
    </div>
  )
}

/** #456 · Quién y cuándo; null si el backend no trae a nadie (p. ej. la aprobación de un asiento automático) */
function Responsable({ label, nombre, id, fechaHora }: {
  label: string
  nombre: string | null | undefined
  id: number | null | undefined
  fechaHora: string | null | undefined
}) {
  const usuario = etiquetaUsuarioAsiento(nombre, id)
  if (!usuario) return null
  return (
    <Dato label={label}>
      <span className="block">{usuario}</span>
      {fechaHora && <span className="text-xs text-muted-foreground tabular-nums">{formatearFechaHoraAsiento(fechaHora)}</span>}
    </Dato>
  )
}

/** E7-08 · La transacción que originó la línea; el enlace solo si el usuario puede consultarla */
function TransaccionDeLinea({ idTransaccion }: { idTransaccion: number }) {
  const roles = useAuthStore((estado) => estado.user?.roles)
  const t = useTranslate()
  const texto = t('Transacción n.º {numero}', { numero: idTransaccion })
  if (!hasAnyRole(roles ?? [], TRANSACCIONES_ROLES)) return <span className="text-xs text-muted-foreground">{texto}</span>
  return (
    <Link to={`/transacciones?transaccion=${idTransaccion}`} className="text-xs font-medium text-link underline-offset-4 hover:underline">
      {texto}
    </Link>
  )
}

/** Este asiento es el reverso de otro: muestra el número del original (el id mientras carga) y lo abre */
function ReversoDe({ idOriginal, onAbrir }: { idOriginal: number; onAbrir: (idAsiento: number) => void }) {
  const t = useTranslate()
  const original = useAsiento(idOriginal)
  const numero = original.data?.numeroAsiento
  return (
    <Aviso>
      <p>{t('Reverso del asiento {numero}', { numero: numero ?? `n.º ${idOriginal}` })}</p>
      <Button
        variant="outline"
        size="sm"
        onClick={() => onAbrir(idOriginal)}
        aria-label={t('Abrir el asiento original {numero}', { numero: numero ?? `n.º ${idOriginal}` })}
        className="w-fit"
      >
        {t('Ver el asiento original')}
      </Button>
    </Aviso>
  )
}

function Detalle({ idAsiento, agencias, onAbrir }: Pick<DetalleAsientoDialogProps, 'agencias' | 'onAbrir'> & { idAsiento: number }) {
  const t = useTranslate()
  const language = useLanguage()
  const tKnown = useTranslateKnown()
  const asiento = useAsiento(idAsiento)
  // El nombre es un extra: si el plan aún carga o falla, las líneas se muestran solo con el código
  const plan = usePlanCuentas()
  const nombres = useMemo(
    () => new Map((plan.data ?? []).map((cuenta) => [cuenta.idCuentaContable, cuenta.nombreCuenta])),
    [plan.data],
  )
  const cuentasDeGrupo = useMemo(() => idsCuentasDeGrupo(plan.data ?? []), [plan.data])

  if (asiento.isError) {
    const error = toApiError(asiento.error)
    const mensaje = mensajeErrorAsientos(error, tKnown)
    return (
      <Aviso tono="error">
        {mensaje}
        <Button variant="outline" size="sm" onClick={() => asiento.refetch()} className="w-fit">
          {t('Reintentar')}
        </Button>
      </Aviso>
    )
  }
  if (asiento.isPending) return <Cargando texto={t('Cargando el asiento…')} />

  const { data } = asiento
  const motivo = motivoDescuadre(data)
  const { debitos, creditos } = cuadreAsiento(data)
  const debitosLinea = (tipo: string) => tipo.trim().toUpperCase() === 'DEBITO'
  const creditosLinea = (tipo: string) => tipo.trim().toUpperCase() === 'CREDITO'

  return (
    <div className="flex flex-col gap-5">
      <dl className="grid gap-4 sm:grid-cols-3">
        <Dato label={t('Número')}>
          <span className="font-semibold">{data.numeroAsiento}</span>
        </Dato>
        <Dato label={t('Fecha')}>{fechaLibro(language, data.fechaAsiento)}</Dato>
        <Dato label={t('Estado')}>
          <EstadoAsientoBadge estado={data.estado} />
        </Dato>
        <Dato label={t("Origen")}>{etiquetaOrigenAsiento(data.origen)}</Dato>
        <Dato label={t("Agencia")}>{agencias.get(data.idAgencia) ?? data.idAgencia}</Dato>
        {data.documentoSoporte && (
          <Dato label={t("Documento de soporte")}>
            {data.documentoSoporte.tipo} {data.documentoSoporte.numero}
          </Dato>
        )}
        <Dato label={t("Concepto")} className="sm:col-span-3">
          {data.concepto}
        </Dato>
        <Responsable label={t("Registró")} nombre={data.nombreUsuarioRegistro} id={data.idUsuarioRegistro} fechaHora={data.fechaHoraRegistro} />
        <Responsable
          label={t("Aprobó")}
          nombre={data.nombreUsuarioAprobacion}
          id={data.idUsuarioAprobacion}
          fechaHora={data.fechaHoraAprobacion}
        />
      </dl>

      {esAsientoAnulado(data.estado) && <Aviso>{t(MENSAJE_ASIENTO_ANULADO)}</Aviso>}
      {esAsientoReversado(data.estado) && <AvisoAdvertencia>{t(MENSAJE_ASIENTO_REVERSADO)}</AvisoAdvertencia>}
      {esReverso(data) && <ReversoDe idOriginal={data.idAsientoReversion as number} onAbrir={onAbrir} />}

      {motivo && (
        <Aviso tono="error">
          <p className="flex items-center gap-2 font-semibold">
            <TriangleAlert aria-hidden="true" className="size-4" />
            {t('Este asiento no cuadra')}
          </p>
          <p>{!totalesDeLineas(data.detalle).cuadra ? t('Los débitos ({debitos}) y los créditos ({creditos}) de las líneas no son iguales.', { debitos: importeLibro(language, debitos), creditos: importeLibro(language, creditos) }) : Math.round(data.totalDebito * 100) !== Math.round(data.totalCredito * 100) ? t('El total de débito ({debitos}) y el de crédito ({creditos}) de la cabecera no son iguales.', { debitos: importeLibro(language, data.totalDebito), creditos: importeLibro(language, data.totalCredito) }) : t('Las líneas no suman lo mismo que los totales de la cabecera.')}</p>
        </Aviso>
      )}

      {hayLineasEnCuentasDeGrupo(data.detalle, cuentasDeGrupo) && (
        <AvisoAdvertencia>
          <p>{t('Hay líneas en cuentas de grupo.')} {t(MENSAJE_CUENTA_DE_GRUPO)}</p>
        </AvisoAdvertencia>
      )}

      {data.detalle.length === 0 ? (
        <Aviso>{t('Este asiento no tiene líneas registradas.')}</Aviso>
      ) : (
        <div className="overflow-x-auto">
          <table aria-label={t('Líneas del asiento')} className="w-full min-w-[520px] text-left text-sm">
            <thead className="border-b border-border text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-3 font-medium">
                  {t('Cuenta')}
                </th>
                <th scope="col" className="px-3 py-3 text-right font-medium">
                  {t('Débito')}
                </th>
                <th scope="col" className="px-3 py-3 text-right font-medium">
                  {creditoContable(language)}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.detalle.map((linea) => (
                <tr key={linea.idMovimientoContable} className="border-b border-border">
                  <th scope="row" className="px-3 py-3 text-left font-normal text-heading">
                    <span className="block">{etiquetaCuenta(linea.codigoCuenta, nombres.get(linea.idCuentaContable))}</span>
                    {linea.glosa && <span className="block text-xs text-muted-foreground">{linea.glosa}</span>}
                    {lineaEnCuentaDeGrupo(linea, cuentasDeGrupo) && (
                      <span title={t(MENSAJE_CUENTA_DE_GRUPO)} className="mt-0.5 flex items-center gap-1 text-xs font-medium text-link">
                        <TriangleAlert aria-hidden="true" className="size-3.5" />
                        {t('Cuenta de grupo')}
                        <span className="sr-only">. {t(MENSAJE_CUENTA_DE_GRUPO)}</span>
                      </span>
                    )}
                    {linea.idTransaccion !== null && (
                      <TransaccionDeLinea idTransaccion={linea.idTransaccion} />
                    )}
                  </th>
                  <td className="px-3 py-3 text-right text-heading tabular-nums">
                    {debitosLinea(linea.tipoMovimiento) ? importeLibro(language, linea.monto) : ''}
                  </td>
                  <td className="px-3 py-3 text-right text-heading tabular-nums">
                    {creditosLinea(linea.tipoMovimiento) ? importeLibro(language, linea.monto) : ''}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold text-heading">
                <th scope="row" className="px-3 py-3 text-left">
                  {t('Totales')}
                </th>
                <td className="px-3 py-3 text-right tabular-nums">{importeLibro(language, debitos)}</td>
                <td className="px-3 py-3 text-right tabular-nums">{importeLibro(language, creditos)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <AccionesAsiento asiento={data} />
    </div>
  )
}
