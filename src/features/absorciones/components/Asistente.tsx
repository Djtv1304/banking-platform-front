import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'

import { useAuthStore } from '@/features/auth'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Button, ErrorApi, Input, Label } from '@/shared/ui'
import { cargarAnexo, prepararAbsorcion, simularAbsorcion, solicitarCorte } from '@/features/absorciones/api/absorciones.api'
import { ANEXOS, type Absorcion, type Anexo } from '@/features/absorciones/api/absorciones.contract'
import { Equivalencias } from '@/features/absorciones/components/Equivalencias'
import { Resultado } from '@/features/absorciones/components/Resultado'

const PASO = 'flex flex-col gap-4 rounded-2xl border border-border bg-card p-5'
const TITULO = 'text-xl font-semibold text-heading'
const ARCHIVOS = {
  CLIENTES: ['Clientes', 'Columnas: numeroAnterior, los datos del alta, esPEP (SI o NO), antecedentes (códigos separados por punto y coma) y observaciones.'],
  CUENTAS: ['Cuentas', 'Columnas: numeroAnterior, clienteAnterior, codigoSubProducto, saldo, estado y motivo.'],
  BALANCE: ['Balance', 'Columnas: codigoCuenta y saldo.'],
} as const

/** PAR-I09 · Pasos de una absorción: archivos, equivalencias, simulación y confirmación */
export function Asistente({ absorcion }: { absorcion: Absorcion }) {
  const t = useTranslate()
  const cliente = useQueryClient()
  const esAdmin = useAuthStore((s) => s.user?.roles.includes('ADMIN') ?? false)
  const id = absorcion.idAbsorcion
  const abierta = absorcion.estado !== 'CONFIRMADA'
  const preparada = absorcion.estado === 'SIMULADA'
  const [pendientes, setPendientes] = useState<number | null>(null)

  const simulacion = useQuery({ queryKey: ['absorciones', id, 'simulacion'], queryFn: () => simularAbsorcion(id), enabled: abierta })
  const actualizar = () => void cliente.invalidateQueries({ queryKey: ['absorciones'] })

  const cargar = useMutation({
    mutationFn: ({ anexo, archivo }: { anexo: Anexo; archivo: File }) => cargarAnexo(id, anexo, archivo),
    onSettled: actualizar,
  })
  const preparar = useMutation({ mutationFn: () => prepararAbsorcion(id, setPendientes), onSettled: actualizar })
  const corte = useMutation({ mutationFn: () => solicitarCorte(id), onSettled: actualizar })

  const puede = simulacion.data?.puedeConfirmar === true

  if (!abierta) return <p className={PASO}>{t('La absorción está confirmada: los saldos y el asiento de apertura ya se registraron.')}</p>

  return (
    <>
      <section className={PASO}>
        <h2 className={TITULO}>{t('1. Archivos de la entidad absorbida')}</h2>
        {ANEXOS.map((anexo) => (
          <div key={anexo} className="flex flex-col gap-1">
            <Label htmlFor={`anexo-${anexo}`}>
              {t(ARCHIVOS[anexo][0])} {absorcion.anexos.includes(anexo) && <span className="text-xs text-muted-foreground">({t('cargado')})</span>}
            </Label>
            <p className="text-xs text-muted-foreground">{t(ARCHIVOS[anexo][1])}</p>
            <Input
              id={`anexo-${anexo}`}
              type="file"
              accept=".xlsx,.xml,.json"
              disabled={cargar.isPending}
              onChange={(e) => {
                const archivo = e.target.files?.[0]
                if (archivo) cargar.mutate({ anexo, archivo })
                e.target.value = ''
              }}
            />
          </div>
        ))}
        {cargar.isError && <ErrorApi error={cargar.error} />}
      </section>

      <section className={PASO}>
        <h2 className={TITULO}>{t('2. Equivalencias de catálogos')}</h2>
        <Equivalencias id={id} faltan={simulacion.data?.sinEquivalencia ?? []} alGuardar={actualizar} />
      </section>

      <section className={PASO}>
        <h2 className={TITULO}>{t('3. Simulación y personas repetidas')}</h2>
        <Button variant="outline" className="w-fit" disabled={simulacion.isFetching} onClick={() => void simulacion.refetch()}>
          {simulacion.isFetching ? t('Procesando…') : t('Simular de nuevo')}
        </Button>
        {simulacion.isError && <ErrorApi error={simulacion.error} />}
        {simulacion.data && <Resultado simulacion={simulacion.data} preparada={preparada} />}
      </section>

      <section className={PASO}>
        <h2 className={TITULO}>{t('4. Confirmación')}</h2>
        <p className="text-sm text-muted-foreground">{t('Primero se crean los clientes y las cuentas, sin saldo. Después otra persona aprueba el corte que carga los saldos.')}</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!esAdmin || !puede || preparar.isPending} onClick={() => preparar.mutate()}>
            {preparar.isPending ? t('Procesando…') : t('Preparar clientes y cuentas')}
          </Button>
          <Button disabled={!preparada || !puede || corte.isPending || preparar.isPending} onClick={() => corte.mutate()}>
            {t('Pedir aprobación del corte')}
          </Button>
        </div>
        {!esAdmin && <p className="text-sm text-muted-foreground">{t('La preparación la realiza un administrador.')}</p>}
        {pendientes !== null && <p role="status" className="text-sm">{t('Pendientes de preparar: {cantidad}', { cantidad: pendientes })}</p>}
        {preparar.isError && <ErrorApi error={preparar.error} />}
        {corte.isError && <ErrorApi error={corte.error} />}
        {corte.data !== undefined && (
          <p role="status" className="text-sm">
            {t('Corte enviado a aprobación.')} <Link className="underline" to={`/aprobaciones/${corte.data}`}>{t('Solicitud {id}', { id: corte.data })}</Link>
          </p>
        )}
      </section>
    </>
  )
}
