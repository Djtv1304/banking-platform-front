import { Link } from 'react-router'

import { toApiError } from '@/shared/api'
import { Aviso, Button, Cargando } from '@/shared/ui'
import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import type { AsientoSeguro, SeguroDepositos as DatosSeguro } from '@/features/contabilidad/api/seguro-depositos.contract'
import { CifraLibro } from '@/features/contabilidad/components/CamposLibros'
import { usePlanCuentas } from '@/features/contabilidad/hooks/usePlanCuentas'
import { useSeguroDepositos } from '@/features/contabilidad/hooks/useSeguroDepositos'
import { tieneRolCierre } from '@/features/contabilidad/lib/cierre-diario'
import { formatearSaldo } from '@/features/contabilidad/lib/cuenta-contable'
import { formatearFechaLarga } from '@/features/contabilidad/lib/fecha-contable'
import type { Mes } from '@/features/contabilidad/lib/mes-contable'
import { FUNCION_CONSULTAR_SEGURO, faltantesSeguro, formatearTasaSeguro, mensajeErrorSeguro } from '@/features/contabilidad/lib/seguro-depositos'

/** E4-09 · Contribución al Seguro de Depósitos del mes que se está cerrando; con los roles del cierre */
export function SeguroDepositos({ mes }: { mes: Mes }) {
  const rolPermitido = tieneRolCierre(useAuthStore((state) => state.user?.roles))
  if (!usePuedeFuncion(FUNCION_CONSULTAR_SEGURO, rolPermitido)) return null
  return <SeguroDelMes mes={mes} />
}

function SeguroDelMes({ mes }: { mes: Mes }) {
  const seguro = useSeguroDepositos(mes)
  const error = seguro.isError ? toApiError(seguro.error) : null
  if (error?.code === 'PERIODO_NO_ENCONTRADO') return <Aviso>El período seleccionado aún no está registrado.</Aviso>

  return (
    <section aria-labelledby="seguro-depositos-titulo" className="mt-6 flex flex-col gap-4 border-t border-border pt-6">
      <div>
        <h3 id="seguro-depositos-titulo" className="font-semibold text-heading">Seguro de depósitos</h3>
        {seguro.data && !error && (
          <p className="mt-1 text-sm text-muted-foreground">Fecha de corte: {formatearFechaLarga(seguro.data.fechaCorte)}.</p>
        )}
      </div>
      {error ? (
        <Aviso tono="error">
          {mensajeErrorSeguro(error)}
          {error.bloqueos.length > 0 && (
            <ul className="list-disc pl-5">
              {faltantesSeguro(error).map((faltante) => (
                <li key={faltante} className="first-letter:uppercase">{faltante}</li>
              ))}
            </ul>
          )}
          <Button variant="outline" size="sm" onClick={() => seguro.refetch()} className="w-fit">
            Reintentar
          </Button>
        </Aviso>
      ) : seguro.data ? (
        <Calculo datos={seguro.data} />
      ) : (
        <Cargando texto="Calculando el seguro de depósitos…" />
      )}
    </section>
  )
}

const tablaClassName =
  'w-full min-w-[36rem] text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3 [&_tbody_tr]:border-t [&_tbody_tr]:border-border'
const marcoClassName = 'overflow-x-auto rounded-xl border border-border'
const numeroClassName = 'text-right tabular-nums'

const contarClientes = (total: number) => (total === 1 ? '1 cliente' : `${total} clientes`)

function Calculo({ datos }: { datos: DatosSeguro }) {
  const plan = usePlanCuentas()
  const nombreCuenta = (id: number) => {
    const cuenta = plan.data?.find((c) => c.idCuentaContable === id)
    return cuenta ? `${cuenta.codigoCuenta} · ${cuenta.nombreCuenta}` : `Cuenta ${id}`
  }
  const sinRegistrar = !datos.asientoPrima && datos.primaTotal > 0

  return (
    <>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <CifraLibro titulo={`Depósitos de ${contarClientes(datos.clientes)}`} valor={datos.base} />
        <CifraLibro titulo="Prima del mes" valor={datos.primaTotal} destacada />
        <CifraLibro titulo="Cobertura por cliente" valor={datos.cobertura} />
        <CifraLibro titulo={`No cubierto de ${contarClientes(datos.clientesNoCubiertos)}`} valor={datos.totalNoCubierto} />
      </dl>

      {sinRegistrar && <Aviso>Los asientos se registran al cerrar el último día contable del mes.</Aviso>}

      <div className={marcoClassName}>
        <table aria-label="Prima del seguro de depósitos" className={tablaClassName}>
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col">Prima</th>
              <th scope="col" className="text-right">Tasa anual</th>
              <th scope="col" className="text-right">Valor del mes</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row" className="font-medium">Fija</th>
              <td className={numeroClassName}>{formatearTasaSeguro(datos.tasaPrimaFija)}</td>
              <td className={numeroClassName}>{formatearSaldo(datos.primaFija)}</td>
            </tr>
            <tr>
              <th scope="row" className="font-medium">Variable</th>
              <td className={numeroClassName}>{formatearTasaSeguro(datos.tasaPrimaVariable)}</td>
              <td className={numeroClassName}>{formatearSaldo(datos.primaVariable)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {datos.asientoPrima && <p className="text-sm text-muted-foreground">Asiento de la prima: <EnlaceAsiento asiento={datos.asientoPrima} /></p>}

      {datos.noCubiertosPorCuenta.length > 0 && (
        <div className={marcoClassName}>
          <table aria-label="Depósitos no cubiertos por cuenta contable" className={tablaClassName}>
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col">Cuenta de no cubiertos</th>
                <th scope="col" className="text-right">Saldo anterior</th>
                <th scope="col" className="text-right">Ajuste</th>
                <th scope="col" className="text-right">Saldo del mes</th>
                <th scope="col">Asiento</th>
              </tr>
            </thead>
            <tbody>
              {datos.noCubiertosPorCuenta.map((grupo) => (
                <tr key={`${grupo.idCuentaNoCubierto}-${grupo.idCuentaContra}`}>
                  <th scope="row" className="font-medium">{nombreCuenta(grupo.idCuentaNoCubierto)}</th>
                  <td className={numeroClassName}>{formatearSaldo(grupo.saldoAnterior)}</td>
                  <td className={numeroClassName}>{formatearSaldo(grupo.ajuste)}</td>
                  <td className={numeroClassName}>{formatearSaldo(grupo.total)}</td>
                  <td>{grupo.asiento ? <EnlaceAsiento asiento={grupo.asiento} /> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function EnlaceAsiento({ asiento }: { asiento: AsientoSeguro }) {
  return (
    <Link to={`/contabilidad/asientos?asiento=${asiento.idAsiento}`} className="font-medium text-link underline-offset-4 hover:underline">
      {asiento.numeroAsiento}
    </Link>
  )
}
