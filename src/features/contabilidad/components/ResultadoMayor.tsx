import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Paginacion } from '@/shared/ui'
import type { MayorCuenta } from '@/features/contabilidad/api/libros.contract'
import { CifraLibro } from '@/features/contabilidad/components/CamposLibros'
import { TablaMayor } from '@/features/contabilidad/components/TablaMayor'
import { fechaLibro } from '@/features/contabilidad/lib/localizacion-libros'
import { etiquetaNaturaleza } from '@/features/contabilidad/lib/cuenta-contable'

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
  const t = useTranslate()
  const language = useLanguage()
  const naturaleza = mayor.naturaleza.trim().toUpperCase()
  const naturalezaEtiqueta = naturaleza === 'DEUDORA' ? t('deudora') : naturaleza === 'ACREEDORA' ? t('acreedora') : etiquetaNaturaleza(mayor.naturaleza).toLowerCase()
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-xl font-bold text-heading">
          {mayor.codigoCuenta} · {mayor.nombreCuenta}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('Del {desde} al {hasta} · Naturaleza {naturaleza}', { desde: fechaLibro(language, mayor.fechaDesde), hasta: fechaLibro(language, mayor.fechaHasta), naturaleza: naturalezaEtiqueta })}
          {mayor.idAgencia ? ` · ${agencias.get(mayor.idAgencia) ?? mayor.idAgencia}` : ` · ${t('Todas las agencias')}`}
          {mayor.esGrupo && ` · ${t('Incluye sus subcuentas')}`}
        </p>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <CifraLibro titulo={t('Saldo inicial')} valor={mayor.saldoInicial} />
        <CifraLibro titulo={t('Débitos')} valor={mayor.totalDebito} />
        <CifraLibro titulo={(language === 'en' ? 'Credits' : 'Créditos')} valor={mayor.totalCredito} />
        <CifraLibro titulo={t('Saldo final')} valor={mayor.saldoFinal} destacada />
      </dl>

      {mayor.total === 0 ? (
        <Aviso>{t('No hay movimientos contabilizados en este rango.')}</Aviso>
      ) : (
        <>
          <TablaMayor movimientos={mayor.movimientos} mostrarCuenta={mayor.esGrupo} agencias={agencias} onVerAsiento={onVerAsiento} />
          <Paginacion
            resumen={t(mayor.total === 1 ? 'Página {pagina} de {paginas} · {total} movimiento' : 'Página {pagina} de {paginas} · {total} movimientos', { pagina: page, paginas: Math.max(1, Math.ceil(mayor.total / mayor.pageSize)), total: mayor.total })}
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
