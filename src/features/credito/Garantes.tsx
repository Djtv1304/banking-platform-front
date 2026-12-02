import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { SelectorPersona, type PersonaRelacionada } from '@/features/clientes/components/FirmantesCliente'
import { useTiposIdentidad } from '@/features/clientes/api/documentos-identidad'
import { claveGarantes, rutaGarantes as ruta, useGarantes, type Garante } from '@/features/credito/garantes.api'
import { apiClient } from '@/shared/api'
import { Button, Input } from '@/shared/ui'

export function OpcionesGarantes({ garantes }: { garantes: Garante[] }) {
  return <>
    <option value="">Selecciona un garante</option>
    {garantes.map(g => <option key={g.idGarante} value={g.idGarante}>
      {g.nombres} {g.apellidos} · #{g.idGarante}
    </option>)}
  </>
}

export function GestionGarantes({ idCliente }: { idCliente: number }) {
  const cache = useQueryClient()
  const tipos = useTiposIdentidad()
  const lista = useGarantes()
  const [externo, setExterno] = useState(false)
  const [persona, setPersona] = useState<PersonaRelacionada | null>(null)
  const [tipo, setTipo] = useState('Otro')
  const alta = useMutation({
    mutationFn: async (formulario: FormData) => apiClient.post(ruta, externo ? {
      esExterno: true, tipoDocumento: formulario.get('tipoDocumento'),
      identificacion: formulario.get('identificacion'), nombres: formulario.get('nombres'),
      apellidos: formulario.get('apellidos') || null, fechaNacimiento: formulario.get('fechaNacimiento'),
      telefonoCelular: formulario.get('telefonoCelular'), email: formulario.get('email') || null,
      codigoPaisEmision: formulario.get('codigoPaisEmision') || null,
      ingresoMensual: formulario.get('ingresoMensual') || null,
      consentimientoDatos: formulario.has('consentimientoDatos'),
    } : { esExterno: false, idCliente: persona?.id, ingresoMensual: formulario.get('ingresoMensual') || null }),
    onSuccess: () => cache.invalidateQueries({ queryKey: claveGarantes }),
  })
  const bien = useMutation({
    mutationFn: (formulario: FormData) => apiClient.post(`${ruta}/${formulario.get('garante')}/bienes`, {
      tipoBien: tipo, descripcion: formulario.get('descripcion'), valorAvaluo: formulario.get('valorAvaluo'),
      gravamen: formulario.get('gravamen'), tieneEscritura: tipo === 'Inmueble',
      numeroEscritura: formulario.get('numeroEscritura') || null, notaria: formulario.get('notaria') || null,
      fechaEscritura: formulario.get('fechaEscritura') || null, registroPropiedad: formulario.get('registroPropiedad') || null,
    }),
  })
  return <details className="rounded-lg border p-3">
    <summary className="cursor-pointer font-semibold">Registrar garantes y bienes</summary>
    <div className="mt-4 grid gap-5">
      <form className="grid gap-3" onSubmit={e => { e.preventDefault(); alta.mutate(new FormData(e.currentTarget)) }}>
        <label><input type="checkbox" checked={externo} onChange={e => setExterno(e.target.checked)} /> Garante externo</label>
        {externo ? <>
          <label>Tipo de documento <select name="tipoDocumento" required defaultValue="" className="w-full rounded-md border p-2">
            <option value="">Selecciona el tipo</option>
            {tipos.data?.filter(t => t.activo && t.aplicaNatural).map(t => <option key={t.codigo} value={t.codigo}>{t.nombre}</option>)}
          </select></label>
          <label>Identificación <Input name="identificacion" required minLength={5} maxLength={13} /></label>
          <label>País emisor (código de tres letras, cuando aplica) <Input name="codigoPaisEmision" pattern="[A-Z]{3}" /></label>
          <label>Nombres <Input name="nombres" required maxLength={100} /></label>
          <label>Apellidos <Input name="apellidos" maxLength={100} /></label>
          <label>Fecha de nacimiento <Input name="fechaNacimiento" type="date" required /></label>
          <label>Celular <Input name="telefonoCelular" type="tel" required maxLength={15} /></label>
          <label>Correo <Input name="email" type="email" maxLength={150} /></label>
          <label><input name="consentimientoDatos" type="checkbox" required /> El garante dio su consentimiento para el tratamiento de datos</label>
        </> : <SelectorPersona titular={idCliente} elegir={setPersona} etiqueta="Cliente garante" />}
        <label>Ingreso mensual <Input name="ingresoMensual" type="number" min="0" step="0.01" /></label>
        <Button type="submit" disabled={alta.isPending || (!externo && !persona)}>Registrar garante</Button>
        {alta.error && <p role="alert">{alta.error.message}</p>}
        {alta.isSuccess && <p role="status">Garante registrado.</p>}
      </form>
      <form className="grid gap-3" onSubmit={e => { e.preventDefault(); bien.mutate(new FormData(e.currentTarget)) }}>
        <label>Garante propietario <select name="garante" required className="w-full rounded-md border p-2">
          <OpcionesGarantes garantes={lista.data ?? []} />
        </select></label>
        <label>Tipo de bien <select className="w-full rounded-md border p-2" value={tipo} onChange={e => setTipo(e.target.value)}>
          <option>Otro</option><option value="Vehiculo">Vehículo</option><option>Inmueble</option>
        </select></label>
        <label>Descripción <Input name="descripcion" required maxLength={250} /></label>
        <label>Avalúo <Input name="valorAvaluo" type="number" required min="0.01" step="0.01" /></label>
        <label>Gravamen <select name="gravamen" className="w-full rounded-md border p-2">
          <option>Libre</option><option>Hipotecado</option><option>Prendado</option>
        </select></label>
        {tipo === 'Inmueble' && <>
          <label>Número de escritura <Input name="numeroEscritura" required maxLength={50} /></label>
          <label>Notaría <Input name="notaria" required maxLength={100} /></label>
          <label>Fecha de escritura <Input name="fechaEscritura" type="date" required /></label>
          <label>Registro de la propiedad <Input name="registroPropiedad" required maxLength={150} /></label>
        </>}
        <Button type="submit" disabled={bien.isPending}>Registrar bien</Button>
        {bien.error && <p role="alert">{bien.error.message}</p>}
        {bien.isSuccess && <p role="status">Bien registrado.</p>}
      </form>
    </div>
  </details>
}
