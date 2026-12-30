import { CodigoSoporte } from '@/shared/ui/codigo-soporte'
import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Button, FechaInput, Input } from '@/shared/ui'
import { toApiError } from '@/shared/api'
import { comprobarDocumento } from '@/features/clientes/api/documentos-identidad'
import { usePaises } from '@/features/catalogos/hooks/useCatalogos'
import { Field, FormSection, SelectField, fieldClassName } from '@/features/clientes/components/form-fields'
import type { AltaTutor } from '@/features/clientes/api/tutores'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'

export type BorradorTutor = Omit<AltaTutor, 'idClienteRelacionado'> & {
  idClienteRelacionado: number | null
  documento: string
  documentoConsulta: { tipo: string; numero: string; pais: string }
}

const DOCUMENTO_VACIO = { tipo: 'CED', numero: '', pais: '' }
const TIPOS_DOCUMENTO = [
  { value: 'CED', label: 'Cédula' },
  { value: 'PAS', label: 'Pasaporte' },
] as const

export function TutorAltaCliente({ datos, cambiar, fechaActual, invalidarCorreo }: {
  datos: BorradorTutor
  cambiar: (actualizar: (actual: BorradorTutor) => BorradorTutor) => void
  fechaActual: string
  invalidarCorreo?: () => void
}) {
  const t = useTranslate()
  const localize = useTranslateKnown()
  const consulta = datos.documentoConsulta ?? DOCUMENTO_VACIO
  const { tipo, numero, pais } = consulta
  const [aviso, setAviso] = useState('')
  const [errorConsulta, setErrorConsulta] = useState('')
  const [causaConsulta, setCausaConsulta] = useState<unknown>(null)
  const paises = usePaises()
  const busqueda = useMutation({ mutationFn: comprobarDocumento, retry: false })
  const inFlight = useRef(false)
  const localizar = async () => {
    if (!numero.trim() || (tipo === 'PAS' && !pais) || inFlight.current) return
    inFlight.current = true
    invalidarCorreo?.()
    const doc = numero.trim().toUpperCase()
    cambiar(actual => ({ ...actual, idClienteRelacionado: null, documento: '' }))
    setAviso('')
    setErrorConsulta('')
    try {
      const r = await busqueda.mutateAsync({
        tipoDocumento: tipo, numero: doc, ...(tipo === 'PAS' ? { codigoPaisEmision: pais } : {}),
      })
      if (r.valida && r.existe && r.idCliente && r.tipoCoincidencia === 'EXACTA' &&
          r.estadoDocumento === 'VIGENTE') {
        const idClienteRelacionado = r.idCliente
        cambiar(actual => actual.documentoConsulta === consulta
          ? { ...actual, idClienteRelacionado, documento: doc.slice(-4) }
          : actual)
      } else {
        setAviso(r.existe
          ? 'Presenta un documento vigente con coincidencia exacta.'
          : 'No encontramos un tutor con ese documento.')
      }
    } catch (error) {
      setErrorConsulta(toApiError(error).message); setCausaConsulta(error)
    } finally {
      inFlight.current = false
    }
  }
  const cambiarDocumento = (cambio: Partial<BorradorTutor['documentoConsulta']>) => {
    invalidarCorreo?.()
    setAviso('')
    setErrorConsulta('')
    cambiar(actual => ({
      ...actual,
      documentoConsulta: { ...(actual.documentoConsulta ?? DOCUMENTO_VACIO), ...cambio },
      idClienteRelacionado: null,
      documento: '',
    }))
  }
  return (
    <div className="flex flex-col gap-10">
      <FormSection title={t('Tutor del menor')} description={t('Busca una persona natural adulta y activa por su documento.')}>
        <fieldset disabled={busqueda.isPending} className="grid min-w-0 gap-6 sm:grid-cols-2">
          <Field id="tipo-documento-tutor" label={t('Tipo de documento del tutor')}>
            <SelectField id="tipo-documento-tutor" value={tipo} onChange={tipo => cambiarDocumento({ tipo })}
              options={TIPOS_DOCUMENTO.map((option) => ({ ...option, label: localize(option.label) }))} placeholder={t('Selecciona el documento')} disabled={busqueda.isPending} />
          </Field>
          <Field id="numero-documento-tutor" label={t('Número de documento del tutor')}>
            <Input id="numero-documento-tutor" className={fieldClassName} value={numero} maxLength={20}
              onChange={e => cambiarDocumento({ numero: e.target.value })} />
          </Field>
          {tipo === 'PAS' && (
            <Field id="emisor-documento-tutor" label={t('País emisor del pasaporte del tutor')}>
              <SelectField id="emisor-documento-tutor" value={pais} onChange={pais => cambiarDocumento({ pais })}
                options={paises.data.map(p => ({ value: p.codigoPais, label: p.nombrePais }))}
                placeholder={t('Selecciona el país emisor')} disabled={busqueda.isPending} />
              {paises.isError && (
                <button type="button" className="self-start text-link underline" onClick={() => void paises.refetch()}>
                  {t('Reintentar países')}
                </button>
              )}
            </Field>
          )}
          <div className="flex flex-col items-start gap-3 sm:col-span-2">
            <Button type="button" variant="outline" className="h-[52px] w-full rounded-xl px-6 text-base sm:w-auto"
              onClick={() => void localizar()} disabled={!numero.trim() || (tipo === 'PAS' && !pais)}>
              {busqueda.isPending ? t('Buscando…') : t('Buscar tutor')}
            </Button>
            {datos.idClienteRelacionado !== null && (
              <p role="status" className="text-sm text-muted-foreground">
                {t('Tutor seleccionado · documento terminado en {documento}', { documento: datos.documento })}
              </p>
            )}
            {(aviso || errorConsulta) && <p role="alert" className="text-sm text-destructive">{errorConsulta || localize(aviso)}<CodigoSoporte error={errorConsulta ? causaConsulta : null} /></p>}
          </div>
        </fieldset>
      </FormSection>
      <FormSection title={t('Respaldo del tutor')}>
        <fieldset disabled={busqueda.isPending} className="grid min-w-0 gap-6 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FechaInput id="fecha-tutor-alta" label={t('Fecha efectiva del respaldo')} value={datos.fechaEfectiva}
              onChange={fechaEfectiva => cambiar(actual => ({ ...actual, fechaEfectiva }))} onBlur={() => {}}
              inputClassName={fieldClassName} required
              accion={
                <Button type="button" variant="outline" className="h-[52px] w-full rounded-xl px-6 text-base sm:w-auto"
                  onClick={() => cambiar(actual => ({ ...actual, fechaEfectiva: fechaActual }))}>
                  {t('Usar fecha de hoy')}
                </Button>
              } />
          </div>
          <Field id="tipo-respaldo-tutor" label={t('Tipo de respaldo')}>
            <Input id="tipo-respaldo-tutor" className={fieldClassName} value={datos.tipoRespaldo} maxLength={80}
              onChange={e => {
                const tipoRespaldo = e.target.value
                cambiar(actual => ({ ...actual, tipoRespaldo }))
              }} />
          </Field>
          <Field id="referencia-respaldo-tutor" label={t('Referencia o descripción del respaldo')}>
            <Input id="referencia-respaldo-tutor" className={fieldClassName} value={datos.referenciaRespaldo} maxLength={250}
              onChange={e => {
                const referenciaRespaldo = e.target.value
                cambiar(actual => ({ ...actual, referenciaRespaldo }))
              }} />
          </Field>
        </fieldset>
      </FormSection>
    </div>
  )
}
