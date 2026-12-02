import { Aviso, Paginacion } from '@/shared/ui'
import type { MayorCuenta } from '@/features/contabilidad/api/libros.contract'
import { CifraLibro } from '@/features/contabilidad/components/CamposLibros'
import { TablaMayor } from '@/features/contabilidad/components/TablaMayor'
import { formatearFechaAsiento } from '@/features/contabilidad/lib/asientos'
import { etiquetaNaturaleza } from '@/features/contabilidad/lib/cuenta-contable'
import { resumenPaginacionMayor } from '@/features/contabilidad/lib/libros'

interface ResultadoMayorProps {
  mayor: MayorCuenta
  page: number
  ocupado: boolean
  agencias: ReadonlyMap<string, string>
  onCambiarPagina: (page: number) => void
  onVerAsiento: (idAsiento: number) => void
}

/** E4-02 · Cabecera, saldos del rango y líneas del mayor */
export function ResultadoMayor({ mayor, page, ocupado, agencias, onCambiarPagina, onVerAsiento }: ResultadoMayorProps) {
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-bold text-heading">
          {mayor.codigoCuenta} · {mayor.nombreCuenta}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Del {formatearFechaAsiento(mayor.fechaDesde)} al {formatearFechaAsiento(mayor.fechaHasta)} · Naturaleza {etiquetaNaturaleza(mayor.naturaleza).toLowerCase()}
          {mayor.idAgencia ? ` · ${agencias.get(mayor.idAgencia) ?? mayor.idAgencia}` : ' · Todas las agencias'}
          {mayor.esGrupo && ' · Incluye sus subcuentas'}
        </p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <CifraLibro titulo="Saldo inicial" valor={mayor.saldoInicial} />
        <CifraLibro titulo="Débitos" valor={mayor.totalDebito} />
        <CifraLibro titulo="Créditos" valor={mayor.totalCredito} />
        <CifraLibro titulo="Saldo final" valor={mayor.saldoFinal} destacada />
      </dl>

      {mayor.total === 0 ? (
        <Aviso>No hay movimientos contabilizados en este rango.</Aviso>
      ) : (
        <>
          <TablaMayor movimientos={mayor.movimientos} mostrarCuenta={mayor.esGrupo} agencias={agencias} onVerAsiento={onVerAsiento} />
          <Paginacion
            resumen={resumenPaginacionMayor(page, mayor.total, mayor.pageSize)}
            page={page}
            totalPaginas={Math.max(1, Math.ceil(mayor.total / mayor.pageSize))}
            ocupado={ocupado}
            onCambiar={onCambiarPagina}
          />
        </>
      )}
    </div>
  )
}
