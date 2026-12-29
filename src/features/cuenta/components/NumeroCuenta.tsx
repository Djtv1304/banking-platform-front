import { useEffect, useId, useRef, useState } from 'react'
import { z } from 'zod'
import { useAuthStore, usePuedeFuncion } from '@/features/auth'
import { PanelRevelacion, AvisoOcultamiento } from '@/features/clientes/components/CampoEnmascarado'
import { errorRevelacion } from '@/features/clientes/api/revelacion'
import { codigoValido, OCULTAR_TRAS_MS, REVELACION_INICIAL } from '@/features/clientes/lib/revelacion'
import { apiClient, ApiError, toApiError } from '@/shared/api'
import { Button, ErrorApi } from '@/shared/ui'
import { useTranslateKnown } from '@/shared/i18n/use-translate'

const reto = z.object({
  requiereCodigo: z.literal(true), idDesafio: z.string().regex(/^[A-Za-z0-9_]{1,100}$/),
  comprobante: z.string().trim().min(1), expiraEn: z.iso.datetime({ offset: true }),
})
type Cuenta = { idCuenta: number; numeroCuenta: string; idAgencia: string }

export function NumeroCuenta({ cuenta }: { cuenta: Cuenta }) {
  const usuario = useAuthStore(s => s.user)
  const consulta = usePuedeFuncion('cuentas.consultar', false)
  const permiso = usePuedeFuncion('cuentas.verNumero', false)
  if (!consulta || !permiso || !usuario?.permisos.includes('cuentas-ver-numero')
    || !usuario.roles.some(r => r === 'SUPERVISOR' || r === 'CUMPLIMIENTO')
    || (usuario.idAgencia !== null && usuario.idAgencia !== cuenta.idAgencia)) return cuenta.numeroCuenta

  return <Verificacion key={JSON.stringify([usuario.idOrganizacion, usuario.idUsuario, usuario.idAgencia, cuenta.idCuenta])} {...cuenta} />
}

function Verificacion({ idCuenta, numeroCuenta }: Cuenta) {
  const t = useTranslateKnown()
  const id = useId()
  const ruta = '/api/v1/cuentas/' + idCuenta + '/revelacion'
  const [estado, cambiar] = useState(REVELACION_INICIAL)
  const [numero, mostrar] = useState('')
  const [fallo, informar] = useState<ApiError>()
  const plazo = useRef(0)
  const actual = useRef<AbortController | null>(null)
  const limpiar = () => {
    actual.current?.abort()
    actual.current = null
    cambiar(REVELACION_INICIAL)
    mostrar('')
    informar(undefined)
  }
  useEffect(() => () => actual.current?.abort(), [])
  useEffect(() => {
    if (!numero && !estado.idDesafio) return
    const timer = setTimeout(limpiar, numero ? OCULTAR_TRAS_MS : plazo.current - Date.now())
    return () => clearTimeout(timer)
  }, [numero, estado.idDesafio])

  async function verificar(enviar: boolean) {
    if (actual.current) return
    const { codigo, idDesafio, comprobante } = estado
    if (enviar && (!codigoValido(codigo) || !idDesafio || !comprobante || Date.now() >= plazo.current)) return limpiar()
    const peticion = new AbortController()
    actual.current = peticion
    informar(undefined)
    cambiar({ ...estado, fase: enviar ? 'verificando' : 'pidiendo' })
    try {
      const { data, status } = await apiClient.post<unknown>(enviar ? ruta : ruta + '/desafio',
        enviar ? { idDesafio, comprobante, codigo } : undefined, { signal: peticion.signal })
      if (peticion.signal.aborted) return
      if (status !== 200) throw new Error()
      if (!enviar) {
        const d = reto.parse(data)
        plazo.current = Math.min(Date.parse(d.expiraEn), Date.now() + 300000)
        if (plazo.current <= Date.now()) throw new Error()
        cambiar({ ...REVELACION_INICIAL, fase: 'codigo', idDesafio: d.idDesafio, comprobante: d.comprobante })
        return
      }
      const respuesta = z.object({ idCuenta: z.literal(idCuenta), numeroCuenta: z.string().min(1) }).parse(data)
      if (Date.now() >= plazo.current) throw new Error()
      cambiar(REVELACION_INICIAL)
      mostrar(respuesta.numeroCuenta)
    } catch (error) {
      if (peticion.signal.aborted) return
      informar(toApiError(error))
      cambiar({ ...REVELACION_INICIAL, fase: 'codigo' })
    } finally {
      if (actual.current === peticion) actual.current = null
    }
  }

  const denegado = fallo?.code === 'SIN_PERMISO'
  return <div className="grid gap-2">
    <div className="flex flex-wrap items-center gap-2">
      <span className="break-all tabular-nums">{numero || numeroCuenta}</span>
      {estado.fase === 'cerrado' && <Button type="button" size="sm" variant="ghost"
        onClick={numero ? limpiar : () => void verificar(false)}>{t(numero ? 'Ocultar' : 'Mostrar valor completo')}</Button>}
    </div>
    {numero && <AvisoOcultamiento />}
    {fallo && <ErrorApi error={fallo} mensaje={['MFA_INVALIDO', 'MFA_NO_CONFIGURADO', 'MFA_NO_DISPONIBLE'].includes(fallo.code)
      ? t(errorRevelacion(fallo).mensaje) : t('No se pudo verificar el acceso al número de cuenta.')} />}
    {!denegado && <PanelRevelacion id={id} etiqueta="número de cuenta" control={{
      estado, abrir: () => void verificar(false), enviar: () => void verificar(true), ocultar: limpiar,
      escribirCodigo: valor => cambiar({ ...estado, codigo: valor.replace(/\D/g, '').slice(0, 6) }),
    }} />}
  </div>
}
