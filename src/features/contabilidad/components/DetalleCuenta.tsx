import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { cn } from '@/shared/lib'
import { Badge, Button } from '@/shared/ui'
import { etiquetaCodigoContable } from '@/features/contabilidad/lib/etiquetas'
import type { NodoCuenta } from '@/features/contabilidad/lib/arbol'
import {
  esNivelRegulador,
  estaActiva,
  formatearSaldo,
} from '@/features/contabilidad/lib/cuenta-contable'

interface DetalleCuentaProps {
  nodo: NodoCuenta
  padre: NodoCuenta | undefined
  /** Acciones de mantenimiento (funciones contabilidad.cuentas.*; por defecto, CONTADOR) */
  acciones?: ReactNode
  /** E4-02 · enlace al libro mayor de la cuenta (función contabilidad.libros.consultar) */
  verMayor?: boolean
}

function Dato({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn('flex flex-col gap-0.5', className)}>
      <dt className="text-xs font-semibold text-muted-foreground uppercase">{label}</dt>
      <dd className="text-sm text-heading">{children}</dd>
    </div>
  )
}

/** Datos de la cuenta seleccionada en el árbol */
export function DetalleCuenta({ nodo, padre, acciones, verMayor = false }: DetalleCuentaProps) {
  const t = useTranslate()
  const language = useLanguage()
  const { cuenta } = nodo
  const activa = estaActiva(cuenta)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <p className="font-mono text-sm text-muted-foreground tabular-nums">{cuenta.codigoCuenta}</p>
        <h2 className="text-xl font-bold tracking-tight text-heading">{cuenta.nombreCuenta}</h2>
        <div className="flex flex-wrap gap-2">
          <Badge className={cn('h-6 px-2.5', activa ? 'bg-primary/15 text-foreground' : 'bg-muted text-muted-foreground')}>
            {activa ? t('Activa') : t('Inactiva')}
          </Badge>
          {esNivelRegulador(cuenta.codigoCuenta) && (
            <Badge variant="outline" className="h-6 px-2.5">{t("Catálogo del regulador")}
            </Badge>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-4">
        <Dato label={t("Saldo")}>
          <span className="text-lg font-bold tabular-nums">{formatearSaldo(cuenta.saldo)}</span>
        </Dato>
        <Dato label={t("Tipo")}>{etiquetaCodigoContable(cuenta.tipoCuenta, language)}</Dato>
        <Dato label={t("Naturaleza")}>{etiquetaCodigoContable(cuenta.naturaleza, language)}</Dato>
        <Dato label={t("Imputable")}>{cuenta.esImputable ? t('Sí, recibe movimientos') : t('No, agrupa subcuentas')}</Dato>
        <Dato label={t("Nivel")}>{nodo.nivel}</Dato>
        <Dato label={t("Subcuentas")}>{nodo.hijos.length}</Dato>
        <Dato label={t("Cuenta superior")} className="col-span-2">
          {padre ? `${padre.cuenta.codigoCuenta} · ${padre.cuenta.nombreCuenta}` : t('Ninguna (primer nivel)')}
        </Dato>
      </dl>

      {verMayor && (
        <Button asChild variant="outline" className="w-fit">
          <Link to={`/contabilidad/mayor?cuenta=${encodeURIComponent(cuenta.codigoCuenta)}`}>{t("Ver libro mayor")}</Link>
        </Button>
      )}

      {acciones}
    </div>
  )
}
