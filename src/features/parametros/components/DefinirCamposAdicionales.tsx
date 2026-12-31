import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type SubmitEvent } from 'react'

import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import { ambitosCampo, crearDefinicionCampo, leerDefinicionCampo, tiposCampo } from '@/features/parametros/api/campos-adicionales.api'
import { prefijoCampos, type RecursoCampos } from '@/features/parametros/api/campos-valores.api'
import { ROLES_USUARIO } from '@/features/usuarios/api/usuarios.contract'
import { toApiError } from '@/shared/api'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Aviso, Button, Input, Textarea } from '@/shared/ui'

const claseSelect = 'rounded-lg border border-border bg-field px-3 py-2'
const etiquetasAmbito = { PRODUCTO: 'Producto', CLIENTE: 'Cliente', EMPRESA: 'Empresa', GARANTIA: 'Garantía', OFICINA: 'Oficina', CANAL: 'Canal' } as const
const etiquetasTipo = { TEXTO: 'Texto', ENTERO: 'Número entero', DECIMAL: 'Número decimal', FECHA: 'Fecha', BOOLEANO: 'Sí o no' } as const
const recursoPorAmbito: Record<(typeof ambitosCampo)[number], RecursoCampos> = {
  PRODUCTO: 'productos', CLIENTE: 'clientes', EMPRESA: 'empresas', GARANTIA: 'garantias', OFICINA: 'oficinas', CANAL: 'canales',
}

export function DefinirCamposAdicionales() {
  const usuario = useAuthStore(s => s.user)
  const admin = Boolean(usuario?.roles.includes('ADMIN'))
  const puedeConsultar = usePuedeFuncion('parametros.consultar', admin)
  if (!usuario?.idOrganizacion || !admin || !puedeConsultar) return null
  const sesion = [usuario.idOrganizacion, usuario.idUsuario] as const
  return <EditorDefinicion key={JSON.stringify(sesion)} sesion={sesion} />
}

function EditorDefinicion({ sesion }: { sesion: readonly [string, string] }) {
  const t = useTranslate()
  const cache = useQueryClient()
  const [ambito, setAmbito] = useState('PRODUCTO')
  const [tipo, setTipo] = useState('TEXTO')
  const [personal, setPersonal] = useState(false)
  const [invalido, setInvalido] = useState(false)
  const guardar = useMutation({
    mutationFn: crearDefinicionCampo,
    onSuccess: (_, campo) => cache.invalidateQueries({
      queryKey: prefijoCampos(recursoPorAmbito[campo.ambito], sesion, campo.esPersonal),
    }),
  })

  function enviar(evento: SubmitEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (guardar.isPending) return
    const resultado = leerDefinicionCampo(new FormData(evento.currentTarget))
    setInvalido(!resultado.success)
    guardar.reset()
    if (resultado.success) guardar.mutate(resultado.data)
  }

  return (
    <details className="rounded-xl border border-border bg-card p-4">
      <summary className="cursor-pointer font-semibold">{t('Definir un campo adicional')}</summary>
      <form onSubmit={enviar} className="mt-4 grid gap-3 text-sm">
        <fieldset disabled={guardar.isPending} className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1">{t('Ámbito del campo')}
            <select name="ambito" value={ambito} onChange={e => setAmbito(e.target.value)} className={claseSelect}>
              {ambitosCampo.map(a => <option key={a} value={a}>{t(etiquetasAmbito[a])}</option>)}
            </select>
          </label>
          <label className="grid gap-1">{t('Tipo del campo')}
            <select name="tipo" value={tipo} onChange={e => setTipo(e.target.value)} className={claseSelect}>
              {tiposCampo.map(valor => <option key={valor} value={valor}>{t(etiquetasTipo[valor])}</option>)}
            </select>
          </label>
          <label className="grid gap-1">{t('Clave del campo')}<Input name="clave" placeholder="numero_socio" pattern="[a-z0-9_]{1,48}" maxLength={48} required /></label>
          <label className="grid gap-1">{t('Etiqueta del campo')}<Input name="etiqueta" maxLength={100} required /></label>
          {tipo === 'TEXTO' && <label className="grid gap-1">{t('Longitud máxima del campo')}<Input name="longitudMaxima" type="number" min={1} max={1000} /></label>}
          {(tipo === 'ENTERO' || tipo === 'DECIMAL') && <>
            <label className="grid gap-1">{t('Valor mínimo del campo')}<Input name="minimo" inputMode="decimal" /></label>
            <label className="grid gap-1">{t('Valor máximo del campo')}<Input name="maximo" inputMode="decimal" /></label>
          </>}
          <label><input type="checkbox" name="obligatorio" /> {t('Campo obligatorio')}</label>
          <label><input type="checkbox" name="esPersonal" checked={personal} onChange={e => setPersonal(e.target.checked)} /> {t('Contiene datos personales')}</label>
          {personal && <label className="grid gap-1 sm:col-span-2">{t('Finalidad del campo personal')}<Textarea name="finalidad" maxLength={300} required /></label>}
        </fieldset>
        <fieldset disabled={guardar.isPending} className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 font-medium">{t('Visibilidad y edición por rol')}</legend>
          {ROLES_USUARIO.map(rol => <label key={rol} className="grid gap-1">
            <span>{rol}</span>
            <select name={rol} className={claseSelect}>
              <option value="">{t('Campo oculto')}</option>
              <option value="leer">{t('Solo consulta')}</option>
              <option value="editar">{t('Consultar y editar campo')}</option>
            </select>
          </label>)}
        </fieldset>
        {invalido && <Aviso tono="error">{t('Revisa la definición y los accesos del campo.')}</Aviso>}
        {guardar.isError && <Aviso tono="error">{toApiError(guardar.error).message}</Aviso>}
        {guardar.isSuccess && <Aviso>{t('Campo adicional creado.')}</Aviso>}
        <Button className="w-fit" type="submit" disabled={guardar.isPending}>{t('Crear campo adicional')}</Button>
      </form>
    </details>
  )
}
