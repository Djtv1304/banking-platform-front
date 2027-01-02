import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'

import { useAgencias } from '@/features/catalogos'
import type { Cliente } from '@/features/clientes/api/clientes.contract'
import {
  compararFichas, MOTIVO_UNION_MAX, unionClienteKey, type ComparacionFichas, type FichaComparada, type UnionFichas,
} from '@/features/clientes/api/fichas-repetidas'
import { ErrorCliente } from '@/features/clientes/components/ErrorCliente'
import { Field, fieldClassName } from '@/features/clientes/components/form-fields'
import { AvisoUnion } from '@/features/clientes/components/ResumenUnion'
import { useBuscarClientes } from '@/features/clientes/hooks/useConsultaClientes'
import { esEstadoCliente, formatearFecha, nombreVisible } from '@/features/clientes/lib/consulta'
import { clasesConDatos, ETIQUETA_CLASE, filtroFicha, textoImpedimento } from '@/features/clientes/lib/fichas-repetidas'
import { LOCALES } from '@/shared/i18n/language-store'
import { useLanguage, useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { Aviso, Button, Cargando, Input } from '@/shared/ui'

/** CLI-I02 · Elegir la otra ficha, comparar las dos y pedir que se unan */
export function UnirFichasForm({ cliente, ocupado, error, unir, onBorrador }: {
  cliente: Cliente
  ocupado: boolean
  error: unknown
  unir: (union: UnionFichas) => void
  onBorrador?: (sucio: boolean) => void
}) {
  const t = useTranslate()
  const [otra, setOtra] = useState<number | null>(null)
  const [quedaOtra, setQuedaOtra] = useState(false)
  const [motivo, setMotivo] = useState('')
  const hayBorrador = otra !== null || motivo !== ''
  useEffect(() => onBorrador?.(hayBorrador), [hayBorrador, onBorrador])

  const [idRepetida, idPrincipal] = quedaOtra ? [cliente.idCliente, otra] : [otra, cliente.idCliente]
  const comparacion = useQuery<ComparacionFichas>({
    queryKey: [...unionClienteKey, idRepetida, idPrincipal],
    queryFn: ({ signal }) => compararFichas(idRepetida as number, idPrincipal as number, signal),
    enabled: otra !== null,
    retry: false,
    gcTime: 0,
    // Al cambiar cuál queda se mantienen las mismas dos fichas a la vista
    placeholderData: (previa) =>
      previa && [previa.repetida.idCliente, previa.principal.idCliente].includes(otra ?? 0) ? previa : undefined,
  })
  const alDia = comparacion.isSuccess && !comparacion.isPlaceholderData && !comparacion.isFetching
  const listo = alDia && comparacion.data.impedimentos.length === 0 && motivo.trim() !== '' && !ocupado

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!listo || idRepetida === null || idPrincipal === null) return
    unir({ idRepetida, idPrincipal, motivo: motivo.trim() })
  }

  return (
    <form className="grid gap-5" onSubmit={enviar}>
      <fieldset disabled={ocupado} className="grid min-w-0 gap-5">
        <SelectorFicha cliente={cliente} elegir={(id) => { setOtra(id); setQuedaOtra(false) }} />
        {otra !== null && (comparacion.isError
          ? <ErrorCliente error={comparacion.error} reintentar={() => void comparacion.refetch()} />
          : comparacion.isPending
            ? <Cargando texto={t('Comparando fichas…')} />
            : <div className="grid gap-5" aria-busy={!alDia}>
              <TablaFichas datos={comparacion.data} idActual={cliente.idCliente} queda={quedaOtra ? otra : cliente.idCliente}
                elegir={(id) => setQuedaOtra(id !== cliente.idCliente)} />
              {alDia && <Resultado datos={comparacion.data}>
                <Field id="union-motivo" label={t('Motivo')}>
                  <textarea id="union-motivo" required maxLength={MOTIVO_UNION_MAX} value={motivo}
                    className="min-h-24 rounded-xl border border-border bg-field p-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    onChange={(evento) => setMotivo(evento.target.value)} />
                </Field>
              </Resultado>}
            </div>)}
        {Boolean(error) && <ErrorCliente error={error} />}
        {otra !== null && <Button type="submit" className="justify-self-start" disabled={!listo}>
          {ocupado ? t('Enviando…') : t('Enviar a aprobación')}
        </Button>}
      </fieldset>
    </form>
  )
}

function SelectorFicha({ cliente, elegir }: { cliente: Cliente; elegir: (id: number | null) => void }) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const campo = useId()
  const [texto, setTexto] = useState('')
  const [aplicado, setAplicado] = useState('')
  useEffect(() => {
    const espera = setTimeout(() => setAplicado(texto.trim()), 300)
    return () => clearTimeout(espera)
  }, [texto])
  const filtro = filtroFicha(aplicado)
  const consulta = useBuscarClientes(filtro && { ...filtro, tipoCliente: cliente.tipoCliente, pageSize: 50 })
  const vigente = filtro !== null && texto.trim() === aplicado && !consulta.isPlaceholderData
  const fichas = consulta.data?.items.filter((ficha) => ficha.idCliente !== cliente.idCliente && ficha.estado !== 'Eliminado') ?? []

  return (
    <div className="grid gap-4">
      <Field id={campo} label={t('¿Con qué ficha se une?')}>
        <Input id={campo} className={fieldClassName} value={texto} maxLength={100} autoComplete="off"
          placeholder={t('Nombre o documento completo')}
          onChange={(evento) => { setTexto(evento.target.value); elegir(null) }} />
      </Field>
      {vigente && (consulta.isError
        ? <ErrorCliente error={consulta.error} reintentar={() => void consulta.refetch()} />
        : consulta.isPending
          ? <Cargando texto={t('Buscando clientes…')} />
          : fichas.length === 0
            ? <p role="status">{t('Sin coincidencias.')}</p>
            : <Field id={`${campo}-ficha`} label={t('Ficha encontrada')}>
              <select id={`${campo}-ficha`} key={aplicado} defaultValue=""
                className={`${fieldClassName} w-full border text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/50 dark:scheme-dark`}
                onChange={(evento) => elegir(Number(evento.target.value))}>
                <option value="" disabled hidden>{t('Selecciona una ficha')}</option>
                {fichas.map((ficha) => <option key={ficha.idCliente} value={ficha.idCliente}>
                  {nombreVisible(ficha)} · {ficha.identificacion} · {localize(ficha.estado)}
                </option>)}
              </select>
            </Field>)}
    </div>
  )
}

function TablaFichas({ datos, idActual, queda, elegir }: {
  datos: ComparacionFichas
  idActual: number
  queda: number
  elegir: (id: number) => void
}) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const locale = LOCALES[useLanguage()]
  const grupo = useId()
  const agencias = useAgencias()
  // La ficha abierta va siempre primero: elegir cuál queda no mueve las columnas
  const fichas = datos.repetida.idCliente === idActual ? [datos.repetida, datos.principal] : [datos.principal, datos.repetida]
  const agencia = ({ idAgenciaRegistro: codigo }: FichaComparada) =>
    codigo ? agencias.data.find(({ idAgencia }) => idAgencia === codigo)?.nombre ?? codigo : t('Sin agencia registrada')
  const fila = (titulo: string, valor: (ficha: FichaComparada) => ReactNode) => (
    <tr key={titulo} className="border-t border-border">
      <th scope="row" className="p-3 font-medium text-muted-foreground">{titulo}</th>
      {fichas.map((ficha) => <td key={ficha.idCliente} className="p-3 break-words text-heading">{valor(ficha)}</td>)}
    </tr>
  )

  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[480px] text-left text-sm">
        <caption className="sr-only">{t('Comparación de las dos fichas')}</caption>
        <thead className="bg-muted/50 align-top">
          <tr>
            <th scope="col" className="p-3 font-medium">{t('¿Cuál queda?')}</th>
            {fichas.map((ficha) => <th key={ficha.idCliente} scope="col" className="p-3">
              <label className="flex cursor-pointer items-start gap-2 font-semibold text-heading">
                <input type="radio" name={grupo} className="mt-0.5 size-4 accent-primary" checked={queda === ficha.idCliente}
                  onChange={() => elegir(ficha.idCliente)} />
                <span>{ficha.nombre} <span className="font-normal text-muted-foreground">#{ficha.idCliente}</span></span>
              </label>
            </th>)}
          </tr>
        </thead>
        <tbody>
          {fila(t('Documento'), (ficha) => ficha.documento)}
          {fila(t('Estado'), (ficha) => esEstadoCliente(ficha.estado) ? localize(ficha.estado) : ficha.estado)}
          {fila(t('Fecha de registro'), (ficha) => formatearFecha(ficha.fechaRegistro, locale))}
          {fila(t('Agencia de registro'), agencia)}
          {clasesConDatos(fichas).map((clase) => fila(t(ETIQUETA_CLASE[clase]), (ficha) => ficha.cantidades[clase].toLocaleString(locale)))}
        </tbody>
      </table>
    </div>
  )
}

/** Lo que impide unirlas o, si nada lo impide, qué va a pasar y el motivo */
function Resultado({ datos, children }: { datos: ComparacionFichas; children: ReactNode }) {
  const t = useTranslate()
  if (datos.impedimentos.length > 0) return (
    <Aviso tono="error">
      <p className="font-semibold">{t('Estas fichas no se pueden unir')}</p>
      <ul className="list-disc space-y-1 pl-4">
        {datos.impedimentos.map((impedimento) => <li key={impedimento.codigo}>{textoImpedimento(impedimento, t)}</li>)}
      </ul>
    </Aviso>
  )
  return <>
    <AvisoUnion idRepetida={datos.repetida.idCliente} idPrincipal={datos.principal.idCliente} reevaluarRiesgo={datos.reevaluarRiesgo}
      estadoNuevo={datos.estadoResultante === datos.principal.estado ? undefined : datos.estadoResultante} />
    {children}
  </>
}
