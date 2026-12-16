import { Link } from 'react-router'
import { Aviso } from '@/shared/ui'
import { canalesSinCupo, mensajeSinCupo, rutaCuposCanal } from '@/features/organizacion/lib/cupos-canal'
import type { CupoCanal } from '@/features/organizacion/api/productos.contract'

/** Avisa de cada canal sin cupo cuando el subproducto sí tiene cupo en otro canal */
export function AvisoCanalSinCupo({ canales, idSubProducto, enlazar = true }: { canales: CupoCanal[]; idSubProducto: number; enlazar?: boolean }) {
  return <>{canalesSinCupo(canales).map((c) => <Aviso key={c.idCanal} tono="error">{mensajeSinCupo(c)}{enlazar && <> <Link className="underline" to={rutaCuposCanal(idSubProducto)}>Configurar cupos por canal</Link></>}</Aviso>)}</>
}
