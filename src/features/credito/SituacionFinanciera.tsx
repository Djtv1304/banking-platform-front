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

function dinero(valor: string | null) {
  return valor === null ? 'Sin dato' : `USD ${valor.replace('.', ',')}`
}

export function IndicadorCapacidadPago({ monto }: { monto: string | null }) {
  return <p className="rounded-lg bg-muted p-3 font-semibold">Capacidad de pago {dinero(monto)}</p>
}

export function SituacionFinanciera({ id, editable }: { id: number; editable: boolean }) {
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
      {consulta.isPending && <p role="status">Consultando situación financiera…</p>}
      {consulta.isError && (
        <div role="alert">
          <p>No se pudo consultar la situación financiera.</p>
          <Button variant="outline" onClick={() => void consulta.refetch()}>Reintentar</Button>
        </div>
      )}
      {consulta.isSuccess && vigente === null && <p>El cliente no tiene una situación financiera vigente.</p>}
      {vigente && (
        <>
          <p>Vigente hasta <time dateTime={vigente.vigenteHasta}>{vigente.vigenteHasta}</time></p>
          {vigente.enmascarada ? <p>Datos reservados. Se requiere permiso para ver los valores.</p> : (
            <>
              <IndicadorCapacidadPago monto={vigente.capacidadPago} />
              <dl className="grid gap-4 sm:grid-cols-2">
                <div><dt>Relación laboral</dt><dd>{vigente.relacionLaboral}</dd></div>
                <div><dt>Antigüedad laboral</dt><dd>{vigente.antiguedadLaboralMeses} meses</dd></div>
                {campos.map(({ id: campo, label }) => (
                  <div key={campo}><dt>{label}</dt><dd>{dinero(vigente[campo])}</dd></div>
                ))}
              </dl>
            </>
          )}
        </>
      )}
      {guardado && <p role="status">Situación financiera guardada.</p>}
      {editable && !abierto && (
        <Button className="justify-self-start" onClick={() => { cambio.reset(); setGuardado(false); setAbierto(true) }}>
          Registrar situación financiera
        </Button>
      )}
      {editable && abierto && (
        <form className="grid gap-4" onSubmit={enviar}>
          <fieldset className="grid gap-4 sm:grid-cols-2" disabled={cambio.isPending}>
            <label className="grid gap-1">
              Relación laboral
              <select className="rounded-md border border-border bg-card p-2" name="relacionLaboral" required defaultValue="">
                <option value="" disabled>Seleccione la relación</option>
                <option value={relacionesLaborales[0]}>Dependiente</option>
                <option value={relacionesLaborales[1]}>Independiente</option>
                <option value={relacionesLaborales[2]}>Empresarial</option>
              </select>
            </label>
            <label className="grid gap-1">
              Antigüedad laboral en meses
              <Input name="antiguedadLaboralMeses" type="number" min={0} max={32767} step={1} required />
            </label>
            {campos.map((campo) => (
              <label className="grid gap-1" key={campo.id}>
                {campo.label}
                <Input name={campo.id} inputMode="decimal" maxLength={20}
                  pattern={('admiteNegativo' in campo ? '-?' : '') + '[0-9]{1,16}([.,][0-9]{1,2})?'}
                  required={'obligatorio' in campo} />
              </label>
            ))}
          </fieldset>
          {cambio.isError && <p role="alert">No se pudo guardar. Verifique los datos y su acceso a la agencia del cliente.</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={cambio.isPending}>Guardar situación financiera</Button>
            <Button type="button" variant="outline" disabled={cambio.isPending} onClick={() => setAbierto(false)}>Cancelar</Button>
          </div>
        </form>
      )}
    </div>
  )
}
