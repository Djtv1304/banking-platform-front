import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'

import { Aviso, Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, MontoInput, SelectorCatalogo } from '@/shared/ui'
import { useBuscarCuentas } from '@/features/cuenta'
import { useTiposIdentidad } from '@/features/clientes'
import { altaOrdenSchema, type AltaAceptada, type AltaOrdenBody } from '@/features/interbancarias/api/interbancarias.contract'
import { useCrearOrden, useInstituciones, useIntencion } from '@/features/interbancarias/hooks/useInterbancarias'
import { formatearMonto, montoParaApi } from '@/features/interbancarias/lib/presentacion'
import { aria, erroresPorCampo } from '@/features/interbancarias/lib/formulario'
import { esIncierta } from '@/features/interbancarias/lib/idempotencia'
import { AvisoAceptada, BotonActualizar, Campo, Datos, EnlaceSolicitud, ErrorOperacion, Estado } from '@/features/interbancarias/components/Comunes'

interface Borrador {
  numeroCuentaOrigen: string
  idInstitucion: string
  cuentaDestino: string
  tipoCuentaDestino: string
  tipoDocumento: string
  numeroDocumento: string
  nombreBeneficiario: string
  concepto: string
  monto: string
}

const VACIO: Borrador = {
  numeroCuentaOrigen: '', idInstitucion: '', cuentaDestino: '', tipoCuentaDestino: '', tipoDocumento: '',
  numeroDocumento: '', nombreBeneficiario: '', concepto: '', monto: '',
}

/** Últimos 4 caracteres visibles: el resto del dato financiero no queda en pantalla tras enviar */
const enmascarar = (valor: string) => (valor.length <= 4 ? valor : `•••• ${valor.slice(-4)}`)

export function NuevaOrdenDialog({ agencia, abierto, onAbiertoChange }: { agencia: string; abierto: boolean; onAbiertoChange: (v: boolean) => void }) {
  const [borrador, setBorrador] = useState<Borrador>(VACIO)
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [revision, setRevision] = useState<AltaOrdenBody | null>(null)
  const [aceptada, setAceptada] = useState<AltaAceptada | null>(null)
  const [cuentaBuscada, setCuentaBuscada] = useState('')

  const instituciones = useInstituciones(agencia)
  const tiposDocumento = useTiposIdentidad()
  const cuentas = useBuscarCuentas({ numeroCuenta: cuentaBuscada }, cuentaBuscada !== '')
  const cuentaOrigen = cuentas.data?.items.find((c) => c.numeroCuenta === cuentaBuscada) ?? null
  const crear = useCrearOrden(agencia)

  const cambiar = (campo: keyof Borrador) => (valor: string) => {
    setBorrador((b) => ({ ...b, [campo]: valor }))
    setErrores((e) => ({ ...e, [campo]: '' }))
  }

  const cerrar = (siguiente: boolean) => {
    if (crear.isPending) return
    onAbiertoChange(siguiente)
    if (!siguiente) {
      // Los datos del beneficiario no se conservan al cerrar
      setBorrador(VACIO)
      setErrores({})
      setRevision(null)
      setAceptada(null)
      setCuentaBuscada('')
      crear.reset()
    }
  }

  const revisar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    const nuevos: Record<string, string> = {}
    if (!cuentaOrigen) nuevos.numeroCuentaOrigen = 'Busca y confirma la cuenta de origen.'
    const monto = montoParaApi(borrador.monto)
    if (monto === null) nuevos.monto = 'Escribe un monto mayor que cero con hasta dos decimales.'
    const datos = altaOrdenSchema.safeParse({
      idCuentaOrigen: cuentaOrigen?.idCuenta ?? 0,
      idInstitucion: Number(borrador.idInstitucion) || 0,
      cuentaDestino: borrador.cuentaDestino.trim(),
      tipoCuentaDestino: borrador.tipoCuentaDestino.trim(),
      documentoBeneficiario: { tipoDocumento: borrador.tipoDocumento, numero: borrador.numeroDocumento },
      nombreBeneficiario: borrador.nombreBeneficiario,
      concepto: borrador.concepto,
      monto: monto ?? '',
    })
    if (!datos.success) {
      const porCampo = erroresPorCampo(datos.error.issues)
      if (porCampo.idInstitucion) nuevos.idInstitucion = 'Selecciona la institución de destino.'
      if (porCampo.cuentaDestino) nuevos.cuentaDestino = porCampo.cuentaDestino
      if (porCampo.tipoCuentaDestino) nuevos.tipoCuentaDestino = porCampo.tipoCuentaDestino
      if (porCampo['documentoBeneficiario.tipoDocumento']) nuevos.tipoDocumento = 'Selecciona el tipo de documento.'
      if (porCampo['documentoBeneficiario.numero']) nuevos.numeroDocumento = porCampo['documentoBeneficiario.numero']
      if (porCampo.nombreBeneficiario) nuevos.nombreBeneficiario = porCampo.nombreBeneficiario
      if (porCampo.concepto) nuevos.concepto = porCampo.concepto
    }
    setErrores(nuevos)
    if (Object.keys(nuevos).length || !datos.success) return
    setRevision(datos.data)
  }

  const enviar = () => {
    if (!revision || crear.isPending) return
    crear.mutate(revision, {
      onSuccess: (respuesta) => {
        setAceptada(respuesta)
        setBorrador(VACIO)
      },
    })
  }

  const incierta = crear.isError && esIncierta(crear.error)
  const institucion = instituciones.data?.find((i) => String(i.idInstitucion) === (revision ? String(revision.idInstitucion) : borrador.idInstitucion))

  return (
    <Dialog open={abierto} onOpenChange={cerrar}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl" onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{aceptada ? 'Seguimiento de la orden' : revision ? 'Revisar orden interbancaria' : 'Nueva orden interbancaria'}</DialogTitle>
          <DialogDescription>
            {aceptada ? 'La orden se procesa en el servidor; consulta su estado aquí o en el listado.' : 'Transferencia a una cuenta de otra institución financiera.'}
          </DialogDescription>
        </DialogHeader>

        {aceptada ? (
          <SeguimientoIntencion agencia={agencia} inicial={aceptada} onCerrar={() => cerrar(false)} />
        ) : revision ? (
          <div className="grid gap-5">
            <Datos
              datos={[
                ['Cuenta de origen', cuentaOrigen ? `${cuentaOrigen.numeroCuenta}${cuentaOrigen.nombreTitular ? ` · ${cuentaOrigen.nombreTitular}` : ''}` : '—'],
                ['Institución de destino', institucion ? `${institucion.codigo} · ${institucion.nombre}` : `ID ${revision.idInstitucion}`],
                ['Cuenta de destino', `${revision.cuentaDestino} · tipo ${revision.tipoCuentaDestino}`],
                ['Beneficiario', revision.nombreBeneficiario],
                ['Documento', `${revision.documentoBeneficiario.tipoDocumento} ${revision.documentoBeneficiario.numero}`],
                ['Concepto', revision.concepto],
                ['Monto', <span className="text-xl tabular-nums">{formatearMonto(revision.monto)}</span>],
              ]}
            />
            <Aviso>El débito no se aplica al enviar: puede requerir autorización monetaria y la aprobación de envío de otra persona.</Aviso>
            <ErrorOperacion error={crear.error} />
            {incierta && (
              <Aviso tono="error">
                No sabemos si la orden quedó registrada. Reintenta el envío (se usa la misma clave y no se duplica) o revisa el listado antes de cambiar los datos.
              </Aviso>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="ghost" disabled={crear.isPending || incierta} onClick={() => { setRevision(null); crear.reset() }}>
                Corregir datos
              </Button>
              <Button type="button" disabled={crear.isPending} onClick={enviar}>
                {crear.isPending ? 'Enviando…' : crear.isError ? 'Reintentar envío' : 'Enviar orden'}
              </Button>
            </div>
          </div>
        ) : (
          <form className="grid gap-4" onSubmit={revisar} noValidate>
            <div className="grid gap-2">
              <Campo id="tib-cuenta-origen" etiqueta="Cuenta de origen" error={errores.numeroCuentaOrigen}>
                <div className="flex flex-wrap gap-2">
                  <Input
                    {...aria('tib-cuenta-origen', errores.numeroCuentaOrigen)}
                    className="min-w-0 flex-1"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={20}
                    value={borrador.numeroCuentaOrigen}
                    onChange={(e) => cambiar('numeroCuentaOrigen')(e.target.value.replace(/\D/g, ''))}
                  />
                  <Button type="button" variant="outline" disabled={!borrador.numeroCuentaOrigen || cuentas.isFetching} onClick={() => setCuentaBuscada(borrador.numeroCuentaOrigen)}>
                    {cuentas.isFetching ? 'Buscando…' : 'Buscar'}
                  </Button>
                </div>
              </Campo>
              {cuentaBuscada && !cuentas.isFetching && (
                cuentaOrigen ? (
                  <div className="rounded-xl bg-muted/50 px-4 py-3 text-sm">
                    <p className="font-semibold text-heading">{cuentaOrigen.nombreTitular ?? 'Titular no disponible'}</p>
                    <p className="text-muted-foreground">{cuentaOrigen.numeroCuenta} · {cuentaOrigen.estado}</p>
                  </div>
                ) : cuentas.isError ? <ErrorOperacion error={cuentas.error} /> : <p className="text-sm text-destructive">No se encontró esa cuenta.</p>
              )}
            </div>

            <SelectorCatalogo
              etiqueta="Institución financiera de destino"
              id="tib-institucion"
              consulta={instituciones}
              opcion={(i) => ({ valor: String(i.idInstitucion), etiqueta: `${i.codigo} · ${i.nombre}` })}
              valor={borrador.idInstitucion}
              onCambiar={cambiar('idInstitucion')}
              invalido={!!errores.idInstitucion}
              descripcionError={errores.idInstitucion ? 'tib-institucion-error' : undefined}
            />
            {errores.idInstitucion && <p id="tib-institucion-error" className="-mt-2 text-sm text-destructive">{errores.idInstitucion}</p>}

            <div className="grid items-start gap-4 sm:grid-cols-2">
              <Campo id="tib-cuenta-destino" etiqueta="Cuenta de destino" error={errores.cuentaDestino} ayuda="Entre 5 y 20 dígitos.">
                <Input {...aria('tib-cuenta-destino', errores.cuentaDestino)} inputMode="numeric" autoComplete="off" maxLength={20} value={borrador.cuentaDestino} onChange={(e) => cambiar('cuentaDestino')(e.target.value.replace(/\D/g, ''))} />
              </Campo>
              {/* El backend no publica un catálogo de tipos: solo exige ^[A-Za-z0-9_-]{1,20}$ (contratos.AltaOrden) */}
              <Campo id="tib-tipo-cuenta" etiqueta="Tipo de cuenta de destino" error={errores.tipoCuentaDestino} ayuda="Letras, dígitos, _ o -, hasta 20.">
                <Input {...aria('tib-tipo-cuenta', errores.tipoCuentaDestino)} autoComplete="off" maxLength={20} value={borrador.tipoCuentaDestino} onChange={(e) => cambiar('tipoCuentaDestino')(e.target.value)} />
              </Campo>
            </div>

            <Campo id="tib-beneficiario" etiqueta="Nombre del beneficiario" error={errores.nombreBeneficiario}>
              <Input {...aria('tib-beneficiario', errores.nombreBeneficiario)} autoComplete="off" maxLength={150} value={borrador.nombreBeneficiario} onChange={(e) => cambiar('nombreBeneficiario')(e.target.value)} />
            </Campo>

            <div className="grid items-start gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <SelectorCatalogo
                  etiqueta="Tipo de documento"
                  id="tib-tipo-documento"
                  consulta={{ data: tiposDocumento.data?.filter((t) => t.activo), isLoading: tiposDocumento.isLoading, isError: tiposDocumento.isError, refetch: tiposDocumento.refetch }}
                  opcion={(t) => ({ valor: t.codigo, etiqueta: t.nombre })}
                  valor={borrador.tipoDocumento}
                  onCambiar={cambiar('tipoDocumento')}
                  invalido={!!errores.tipoDocumento}
                  descripcionError={errores.tipoDocumento ? 'tib-tipo-documento-error' : undefined}
                />
                {errores.tipoDocumento && <p id="tib-tipo-documento-error" className="text-sm text-destructive">{errores.tipoDocumento}</p>}
              </div>
              <Campo id="tib-documento" etiqueta="Número de documento" error={errores.numeroDocumento}>
                <Input {...aria('tib-documento', errores.numeroDocumento)} autoComplete="off" maxLength={20} value={borrador.numeroDocumento} onChange={(e) => cambiar('numeroDocumento')(e.target.value)} />
              </Campo>
            </div>

            <Campo id="tib-concepto" etiqueta="Concepto" error={errores.concepto}>
              <Input {...aria('tib-concepto', errores.concepto)} autoComplete="off" maxLength={150} value={borrador.concepto} onChange={(e) => cambiar('concepto')(e.target.value)} />
            </Campo>

            <Campo id="tib-monto" etiqueta="Monto" error={errores.monto}>
              <MontoInput {...aria('tib-monto', errores.monto)} value={borrador.monto} onChange={cambiar('monto')} />
            </Campo>

            <Button className="justify-self-end" type="submit">Revisar orden</Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** Sigue la intención tras el 202 hasta que el servidor informe la orden creada y su solicitud */
function SeguimientoIntencion({ agencia, inicial, onCerrar }: { agencia: string; inicial: AltaAceptada; onCerrar: () => void }) {
  const consulta = useIntencion(agencia, inicial.idIntencion)
  const actual = consulta.data ?? inicial
  return (
    <div className="grid gap-5">
      <AvisoAceptada>
        {actual.estado === 'AutorizacionMonetaria'
          ? 'El débito espera la autorización monetaria de otra persona. Sin ella no se crea la orden.'
          : 'La orden fue creada y espera la aprobación de envío de otra persona.'}
      </AvisoAceptada>
      <Datos
        datos={[
          ['Etapa', <Estado valor={actual.estado} />],
          ['Orden', actual.idOrden ? `#${actual.idOrden}` : 'Aún no creada'],
          ['Aprobación', <EnlaceSolicitud idSolicitud={actual.idSolicitud} />],
          ['Decisión', <Estado valor={actual.estadoDecision} />],
          ['Procesamiento', <Estado valor={actual.estadoTrabajo} />],
          ['Intención', <code className="font-mono text-xs">{enmascarar(actual.idIntencion)}</code>],
        ]}
      />
      {consulta.isError && <ErrorOperacion error={consulta.error} />}
      <div className="flex flex-wrap justify-end gap-2">
        <BotonActualizar onClick={() => void consulta.refetch()} ocupado={consulta.isFetching} />
        {actual.idOrden != null && (
          <Button asChild variant="outline">
            <Link to={`/interbancarias/enviadas/${actual.idOrden}`}>Ver orden</Link>
          </Button>
        )}
        <Button type="button" onClick={onCerrar}>Cerrar</Button>
      </div>
    </div>
  )
}
