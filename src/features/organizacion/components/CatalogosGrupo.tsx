import { useState } from 'react'

import { TranslationScope } from '@/shared/i18n/translation-scope'
import { useTranslate, useTranslateKnown } from '@/shared/i18n/use-translate'
import { BadgePercent, CreditCard, Landmark, Layers, Network, ReceiptText, ShieldCheck, TableProperties } from 'lucide-react'

import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui'
import { CatalogoProducto, type RegistroCatalogo, type TipoTasa } from '@/features/catalogos'
import type { GrupoProducto } from '@/features/organizacion/api/productos.contract'
import {
  CATALOGOS_POR_NATURALEZA,
  ETIQUETA_CATALOGO,
  TASAS_POR_NATURALEZA,
  type CatalogoDelGrupo,
} from '@/features/organizacion/lib/producto-form'

const ICONO: Record<CatalogoDelGrupo, typeof ReceiptText> = {
  comisiones: ReceiptText,
  recargos: ReceiptText,
  seguros: ShieldCheck,
  'tasas-interes': BadgePercent,
  'sistemas-amortizacion': TableProperties,
  redes: Network,
  bines: CreditCard,
  'segmentos-credito': Layers,
}

const AYUDA: Record<CatalogoDelGrupo, string> = {
  comisiones: 'Cobros por servicio y recargos de este producto. Luego se vinculan a cada modelo comercial.',
  recargos: 'En créditos no se cobran comisiones (Res. 165-2015-F art. 12): solo recargos, como los gastos de cobranza.',
  seguros: 'Seguros de este producto. Se vinculan a cada modelo comercial y pueden ser obligatorios.',
  'tasas-interes': 'Tasas con rango de monto, plazo y vigencia. Se vinculan a cada modelo comercial.',
  'sistemas-amortizacion': 'Tablas de amortización que pueden ofrecer los modelos de crédito.',
  redes: 'Redes de tarjeta y sus requisitos de emisión.',
  bines: 'Primeros dígitos de la tarjeta que asigna la red. Cada modelo comercial usa uno.',
  'segmentos-credito': 'Segmentos SEPS que puede tener un producto de crédito. Su cartera contable fija las cuentas del producto.',
}

const texto = (r: RegistroCatalogo, campo: string) => (typeof r[campo] === 'string' ? r[campo] : null)

interface Configuracion {
  clave: string
  filtrar?: (r: RegistroCatalogo) => boolean
  fijos?: Record<string, string>
  ocultos?: string[]
  tiposTasa?: readonly TipoTasa[]
}

/** Cómo se ve y se crea cada catálogo dentro de la pestaña del grupo */
function configuracion(catalogo: CatalogoDelGrupo, grupo: GrupoProducto): Configuracion {
  // Los de este grupo y los anteriores a los grupos (sin grupo), que sirven a todos
  const delGrupo = (r: RegistroCatalogo) => [grupo.codigo, null].includes(texto(r, 'grupo'))
  switch (catalogo) {
    case 'comisiones':
      return { clave: 'comisiones', filtrar: delGrupo, fijos: { grupo: grupo.codigo } }
    case 'recargos':
      return {
        clave: 'comisiones',
        filtrar: (r: RegistroCatalogo) => delGrupo(r) && texto(r, 'naturaleza') === 'RECARGO',
        fijos: { grupo: grupo.codigo, naturaleza: 'RECARGO' },
        ocultos: ['naturaleza'],
      }
    case 'seguros':
      return { clave: 'seguros', filtrar: delGrupo, fijos: { grupo: grupo.codigo } }
    case 'tasas-interes': {
      const tipos = TASAS_POR_NATURALEZA[grupo.naturaleza]
      return {
        clave: 'tasas-interes',
        filtrar: (r: RegistroCatalogo) => tipos.some((t) => t === texto(r, 'tipoTasa')),
        tiposTasa: tipos,
        ocultos: grupo.naturaleza === 'Credito' ? [] : ['nombreTipoCredito'],
      }
    }
    default:
      return { clave: catalogo }
  }
}

/**
 * Botones con los catálogos que aplican al producto (grupo) y su ventana de consulta y alta.
 * Lo que se crea aquí queda asociado al producto: solo aparece en sus modelos comerciales.
 */
export function CatalogosGrupo({ grupo, traducirConsulta = false }: { grupo: GrupoProducto; traducirConsulta?: boolean }) {
  const t = useTranslate()
  const tKnown = useTranslateKnown()
  const [abierto, setAbierto] = useState<CatalogoDelGrupo | null>(null)
  const catalogos = CATALOGOS_POR_NATURALEZA[grupo.naturaleza]
  return (
    <>
      <div className="flex flex-wrap gap-2" role="group" aria-label={traducirConsulta ? t('Catálogos de {nombre}', { nombre: grupo.nombre }) : `Catálogos de ${grupo.nombre}`}>
        {catalogos.map((c) => {
          const Icono = ICONO[c]
          return (
            <Button key={c} variant="outline" size="sm" onClick={() => setAbierto(c)}>
              <Icono />
              {traducirConsulta ? tKnown(ETIQUETA_CATALOGO[c]) : ETIQUETA_CATALOGO[c]}
            </Button>
          )
        })}
      </div>
      <TranslationScope.Provider value="es">
        <Dialog open={abierto !== null} onOpenChange={(a) => !a && setAbierto(null)}>
          <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto p-6 sm:max-w-5xl">
            {abierto && (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-lg font-semibold text-heading">
                    <Landmark className="size-5 text-muted-foreground" aria-hidden />
                    {ETIQUETA_CATALOGO[abierto]} · {grupo.nombre}
                  </DialogTitle>
                  <DialogDescription>{AYUDA[abierto]}</DialogDescription>
                </DialogHeader>
                <CatalogoProducto key={abierto} {...configuracion(abierto, grupo)} />
              </>
            )}
          </DialogContent>
        </Dialog>
      </TranslationScope.Provider>
    </>
  )
}
