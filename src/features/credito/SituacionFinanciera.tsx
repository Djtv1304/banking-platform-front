import { dineroCreditoExacto, relacionLaboralCredito } from '@/features/credito/presentacion'
import { useLanguage, useTranslate } from '@/shared/i18n/use-translate'
import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Input } from '@/shared/ui'
import { consultarSituacion, guardarSituacion, relacionesLaborales, type EntradaSituacion } from '@/features/credito/situacion'

const campos = [
  { id: 'ingresoMensual', label: 'Ingresos mensuales', obligatorio: true },
  { id: 'gastoMensual', label: 'Gastos mensuales', obligatorio: true },
  { id: 'cuotaDeudaExterna', label: 'Cuotas de deudas externas' },
  { id: 'ingresosAnuales', label: 'Ingresos anuales' },
  { id: 'patrimonioNeto', label: 'Patrimonio neto', admiteNegativo: true },
  { id: 'ingresosDeclarados', label: 'Ingresos declarados' },
] as const

export function IndicadorCapacidadPago({ monto }: { monto: string | null }) {
  const t = useTranslate()
  const language = useLanguage()
  return <p className="rounded-lg bg-muted p-3 font-semibold">{t("Capacidad de pago")} {monto === null ? t("Sin dato") : dineroCreditoExacto(language, monto)}</p>
}

export function SituacionFinanciera({ id, editable }: { id: number; editable: boolean }) {
  const t = useTranslate()
  const language = useLanguage()
  const [abierto, setAbierto] = useState(false)
  const [guardado, setGuardado] = useState(false)
  const intento = useRef<{ contenido: string; peticion: string } | null>(null)
  const cache = useQueryClient()
  const queryKey = ['creditos', 'situacion-financiera', id]
  const consulta = useQuery({ queryKey, queryFn: ({ signal }) => consultarSituacion(id, signal), retry: false, gcTime: 0 })
  const cambio = useMutation({
    mutationFn: ({ entrada, peticion }: { entrada: EntradaSituacion; peticion: string }) => guardarSituacion(id, entrada, peticion),
    retry: false,
    gcTime: 0,
    async onSuccess() {
      intento.current = null
      setAbierto(false)
      setGuardado(true)
      await cache.invalidateQueries({ queryKey })
    },
  })

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (cambio.isPending) return
    const datos = new FormData(evento.currentTarget)
    const valor = (campo: string) => String(datos.get(campo) ?? '').trim().replace(',', '.')
    const entrada: EntradaSituacion = {
      relacionLaboral: valor('relacionLaboral'),
      antiguedadLaboralMeses: Number(valor('antiguedadLaboralMeses')),
      ingresoMensual: valor('ingresoMensual'),
      gastoMensual: valor('gastoMensual'),
      cuotaDeudaExterna: valor('cuotaDeudaExterna') || undefined,
      ingresosAnuales: valor('ingresosAnuales') || undefined,
      patrimonioNeto: valor('patrimonioNeto') || undefined,
      ingresosDeclarados: valor('ingresosDeclarados') || undefined,
    }
    const contenido = JSON.stringify(entrada)
    if (intento.current?.contenido !== contenido) {
      intento.current = { contenido, peticion: crypto.randomUUID() }
    }
    cambio.mutate({ entrada, peticion: intento.current.peticion })
  }

  const vigente = consulta.data
  return (
    <div className="grid gap-4">
      {consulta.isPending && <p role="status">{t("Consultando situación financiera…")}</p>}
      {consulta.isError && (
        <div role="alert">
          <p>{t("No se pudo consultar la situación financiera.")}</p>
          <Button variant="outline" onClick={() => void consulta.refetch()}>{t("Reintentar")}</Button>
        </div>
      )}
      {consulta.isSuccess && vigente === null && <p>{t("El cliente no tiene una situación financiera vigente.")}</p>}
      {vigente && (
        <>
          <p>{t("Vigente hasta")} <time dateTime={vigente.vigenteHasta}>{vigente.vigenteHasta}</time></p>
          {vigente.enmascarada ? <p>{t("Datos reservados. Se requiere permiso para ver los valores.")}</p> : (
            <>
              <IndicadorCapacidadPago monto={vigente.capacidadPago} />
              <dl className="grid gap-4 sm:grid-cols-2">
                <div><dt>{t("Relación laboral")}</dt><dd>{relacionLaboralCredito(t, vigente.relacionLaboral)}</dd></div>
                <div><dt>{t("Antigüedad laboral")}</dt><dd>{vigente.antiguedadLaboralMeses} {t("meses")}</dd></div>
                {campos.map(({ id: campo, label }) => (
                  <div key={campo}><dt>{t(label)}</dt><dd>{vigente[campo] === null ? t("Sin dato") : dineroCreditoExacto(language, vigente[campo])}</dd></div>
                ))}
              </dl>
            </>
          )}
        </>
      )}
      {guardado && <p role="status">{t("Situación financiera guardada.")}</p>}
      {editable && !abierto && (
        <Button className="justify-self-start" onClick={() => { cambio.reset(); setGuardado(false); setAbierto(true) }}>
          {t("Registrar situación financiera")}
        </Button>
      )}
      {editable && abierto && (
        <form className="grid gap-4" onSubmit={enviar}>
          <fieldset className="grid gap-4 sm:grid-cols-2" disabled={cambio.isPending}>
            <label className="grid gap-1">
              {t("Relación laboral")}
              <select className="rounded-md border border-border bg-card p-2" name="relacionLaboral" required defaultValue="">
                <option value="" disabled>{t("Seleccione la relación")}</option>
                <option value={relacionesLaborales[0]}>{t("Dependiente")}</option>
                <option value={relacionesLaborales[1]}>{t("Independiente")}</option>
                <option value={relacionesLaborales[2]}>{t("Empresarial")}</option>
              </select>
            </label>
            <label className="grid gap-1">
              {t("Antigüedad laboral en meses")}
              <Input name="antiguedadLaboralMeses" type="number" min={0} max={32767} step={1} required />
            </label>
            {campos.map((campo) => (
              <label className="grid gap-1" key={campo.id}>
                {t(campo.label)}
                <Input name={campo.id} inputMode="decimal" maxLength={20}
                  pattern={('admiteNegativo' in campo ? '-?' : '') + '[0-9]{1,16}([.,][0-9]{1,2})?'}
                  required={'obligatorio' in campo} />
              </label>
            ))}
          </fieldset>
          {cambio.isError && <p role="alert">{t("No se pudo guardar. Verifique los datos y su acceso a la agencia del cliente.")}</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={cambio.isPending}>{t("Guardar situación financiera")}</Button>
            <Button type="button" variant="outline" disabled={cambio.isPending} onClick={() => setAbierto(false)}>{t("Cancelar")}</Button>
          </div>
        </form>
      )}
    </div>
  )
}
