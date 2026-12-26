/**
 * Pantallas de cada módulo que se contrata por entidad (códigos del catálogo del backend). Lo que no está
 * aquí es base o común y siempre se ve. La API responde 403 `MODULO_NO_CONTRATADO` por su cuenta.
 */
const PANTALLAS: readonly (readonly [modulo: string, prefijos: readonly string[]])[] = [
  ['clientes', ['/registrar-cliente', '/clientes-busqueda']],
  ['contabilidad', ['/contabilidad']],
  ['productos', ['/productos']],
  ['cuentas', ['/cuentas']],
  ['transacciones', ['/transacciones']],
  ['boveda', ['/bovedas']],
  ['caja', ['/caja']],
  ['creditos', ['/creditos']],
  ['tarjetas', ['/tarjetas', '/solicitar-tarjeta']],
  ['atm', ['/atm', '/atm-simulador', '/cajeros']],
  ['reportes', ['/reportes']],
]

/** Dentro de /caja, pero es un catálogo base */
const BASE_DENTRO_DE_MODULO = ['/caja/tipos-movimiento']

const dentro = (ruta: string, prefijo: string) => ruta === prefijo || ruta.startsWith(`${prefijo}/`)

/** Sin `modulos` en la sesión no se oculta nada. */
export function permiteModulo(ruta: string, modulos: readonly string[] | undefined): boolean {
  if (!modulos) return true
  // El enrutador no distingue mayúsculas ni barra final: aquí tampoco
  const normalizada = ruta.split(/[?#]/)[0].toLowerCase().replace(/\/+$/, '')
  if (BASE_DENTRO_DE_MODULO.some((prefijo) => dentro(normalizada, prefijo))) return true
  const pantalla = PANTALLAS.find(([, prefijos]) => prefijos.some((prefijo) => dentro(normalizada, prefijo)))
  return !pantalla || modulos.includes(pantalla[0])
}
