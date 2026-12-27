import { useTranslate } from '@/shared/i18n/use-translate'
import { SelectCampo } from '@/features/caja/components/OperacionVentanilla'
import type { useAgenciasCaja } from '@/features/caja/hooks/useAgenciasCaja'
import { Label } from '@/shared/ui'

export function FiltroAgencia({ agencias, valor, alCambiar }: {
  agencias: ReturnType<typeof useAgenciasCaja>
  valor: string
  alCambiar: (valor: string) => void
}) {
  const t = useTranslate()
  return <div className="grid gap-2">
    <Label htmlFor="caja-filtro-agencia">{t("Agencia")}</Label>
    <SelectCampo id="caja-filtro-agencia" disabled={!agencias.alcanceGlobal && agencias.visibles.length <= 1} value={valor || (agencias.alcanceGlobal ? '' : agencias.idAgencia ?? '')} onChange={evento => alCambiar(evento.target.value)}>
      <option value="">{agencias.alcanceGlobal ? t("Todas las agencias") : t("Agencia de la sesión")}</option>
      {agencias.idAgencia && !agencias.visibles.some(agencia => agencia.idAgencia === agencias.idAgencia) && <option value={agencias.idAgencia}>{agencias.nombreAgencia(agencias.idAgencia)}</option>}
      {agencias.visibles.map(agencia => <option key={agencia.idAgencia} value={agencia.idAgencia}>{agencias.nombreAgencia(agencia.idAgencia)}</option>)}
    </SelectCampo>
  </div>
}

export function EncabezadoConsultaCaja({ titulo, descripcion }: { titulo: string; descripcion: string }) {
  return <header>
    <h1 className="text-[32px] leading-tight font-bold tracking-tight text-heading sm:text-[40px]">{titulo}</h1>
    <p className="mt-2 max-w-2xl text-base text-muted-foreground">{descripcion}</p>
  </header>
}
