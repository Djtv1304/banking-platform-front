import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ComponentProps } from 'react'

import { CatalogosPage } from '@/features/catalogos/pages/CatalogosPage'

const estado = vi.hoisted(() => ({ roles: ['ADMIN'] as string[], catalogo: '', plataforma: false }))
vi.mock('@/features/auth', async () => {
  const { hasPermission, PERMISOS } = await import('@/shared/lib')
  return {
    usePuedeFuncion: (_funcion: string, anterior: boolean) => anterior,
    hasPermission,
    PERMISOS,
    hasAnyRole: (roles: string[], permitidos: string[]) => roles.some(rol => permitidos.includes(rol)),
    useAuthStore: (selector: (s: { user: { roles: string[]; administradorPlataforma: boolean } }) => unknown) =>
      selector({ user: { roles: estado.roles, administradorPlataforma: estado.plataforma } }),
    usePermisos: () => (estado.roles.includes('ADMIN') ? ['catalogosEditar'] : []),
  }
})
vi.mock('react-router', () => ({ useSearchParams: () => [new URLSearchParams(estado.catalogo ? { catalogo: estado.catalogo } : {}), vi.fn()] }))
vi.mock('@/features/catalogos/hooks/useCatalogos', () => ({
  useActividadesEconomicas: () => ({
    isPending: false,
    isError: false,
    data: [
      { idActividadEconomica: 71, codigoCiiu: '71', descripcion: 'División vigente' },
      { idActividadEconomica: 1, codigoCiiu: 'A', descripcion: 'Sección de catálogo' },
    ],
  }),
  useCatalogosAdministrables: () => ({
    isPending: false,
    isError: false,
    data: [
      {
        clave: 'tasas-interes',
        nombre: 'Tasas de interés',
        descripcion: 'Tasas',
        permiteCrear: true,
        camposAlta: [],
        permiteEliminar: true,
        campos: [
          { nombre: 'nombreTipoCredito', etiqueta: 'Tipo de crédito', tipo: 'texto', editable: false, nulo: false },
          { nombre: 'tasaNominalAnual', etiqueta: 'Tasa anual', tipo: 'porcentaje', editable: true, nulo: false },
        ],
      },
      {
        clave: 'paises', nombre: 'Países', descripcion: 'Países', permiteCrear: false, permiteEliminar: true, soloPlataforma: true,
        campos: [], camposAlta: [{ nombre: 'codigoPais', etiqueta: 'Código', tipo: 'texto' }],
      },
      {
        clave: 'comisiones', nombre: 'Comisiones y recargos', descripcion: 'Cobros por canal',
        permiteCrear: false, permiteEliminar: true,
        campos: [{ nombre: 'codigo', etiqueta: 'Código', tipo: 'texto', editable: false, nulo: false }],
        camposAlta: [{ nombre: 'codigo', etiqueta: 'Código', tipo: 'texto' }],
      },
    ],
  }),
  useRegistrosCatalogo: () => ({
    isPending: false,
    isError: false,
    data: [{ id: '1', estado: 'A', nombreTipoCredito: 'Consumo', tasaNominalAnual: 0.16, codigo: 'RET' }],
  }),
  useActualizarRegistroCatalogo: () => ({ isPending: false, mutate: vi.fn() }),
  useEliminarRegistroCatalogo: () => ({ isPending: false, mutate: vi.fn() }),
}))
vi.mock('@/features/catalogos/components/EditarRegistroDialog', () => ({ EditarRegistroDialog: () => null }))
vi.mock('@/features/catalogos/components/NuevaTasaDialog', () => ({ NuevaTasaDialog: () => null }))
vi.mock('@/features/catalogos/components/ConfirmacionDialog', () => ({ ConfirmacionDialog: () => null }))
vi.mock('@/features/catalogos/components/ComisionDialog', () => ({ ComisionDialog: () => null }))
vi.mock('@/features/catalogos/components/ImportarCiiu', () => ({
  ImportarCiiu: () => <p>Importar divisiones CIIU</p>,
}))
vi.mock('@/features/catalogos/components/GeografiaEcuador', () => ({
  GeografiaEcuador: () => <p>Parroquias vigentes</p>,
}))
vi.mock('@/features/catalogos/components/ImportarGeografia', () => ({
  ImportarGeografia: () => <p>Importar cantones y parroquias</p>,
}))
vi.mock('@/features/catalogos/components/CatalogosPropios', () => ({
  CatalogosPropios: ({ puedeEditar }: { puedeEditar: boolean }) => <p>propios editar={puedeEditar ? 'si' : 'no'}</p>,
}))
vi.mock('@/features/catalogos/components/CatalogosOficiales', () => ({
  CatalogosOficiales: ({ puedePublicar }: { puedePublicar: boolean }) => <p>oficiales publicar={puedePublicar ? 'si' : 'no'}</p>,
}))
vi.mock('@/features/catalogos/components/TiposDocumentoCatalogo', () => ({
  TiposDocumentoCatalogo: ({ crear, editar }: { crear: boolean; editar: boolean }) => <p>documentos crear={crear ? 'si' : 'no'} editar={editar ? 'si' : 'no'}</p>,
}))
vi.mock('@/shared/ui', () => ({
  Button: ({ children, ...props }: ComponentProps<'button'>) => <button {...props}>{children}</button>,
  Badge: ({ children }: ComponentProps<'span'>) => <span>{children}</span>,
  Input: (props: ComponentProps<'input'>) => <input {...props} />,
  Aviso: ({ children }: ComponentProps<'div'>) => <div>{children}</div>,
  Cargando: ({ texto }: { texto: string }) => <div>{texto}</div>,
}))

const html = () => renderToStaticMarkup(<CatalogosPage />)

beforeEach(() => {
  estado.roles = ['ADMIN']
  estado.catalogo = ''
  estado.plataforma = false
})

describe('CatalogosPage', () => {
  it('permite revisar ediciones y condiciona la carga a plataforma y rol efectivo', () => {
    estado.catalogo = 'oficiales'
    expect(html()).toContain('oficiales publicar=no')
    estado.plataforma = true
    expect(html()).toContain('oficiales publicar=si')
    estado.roles = ['ASESOR']
    expect(html()).toContain('oficiales publicar=no')
    estado.roles = ['CONTADOR']
    expect(html()).not.toContain('oficiales publicar=')
  })
  it('ofrece consulta de catálogos propios y exige permiso para editarlos', () => {
    estado.catalogo = 'propios'
    expect(html()).toContain('propios editar=si')
    estado.roles = ['SUPERVISOR']
    expect(html()).toContain('propios editar=no')
    estado.roles = ['CONTADOR']
    expect(html()).not.toContain('propios editar=')
  })
  it('permite publicar el catálogo común geográfico solo a quien tiene la concesión de plataforma', () => {
    estado.catalogo = 'geografia-ecuador'
    expect(html()).not.toContain('Importar cantones y parroquias')
    estado.plataforma = true
    expect(html()).toContain('Importar cantones y parroquias')
    estado.roles = ['SUPERVISOR']
    expect(html()).not.toContain('Importar cantones y parroquias')
  })

  it('habilita la consulta geográfica en el administrador para roles de catálogo', () => {
    estado.roles = ['SUPERVISOR']
    estado.catalogo = 'geografia-ecuador'
    expect(html()).toContain('Cantones y parroquias')
    expect(html()).toContain('Parroquias vigentes')
    estado.roles = ['CONTADOR']
    expect(html()).not.toContain('Parroquias vigentes')
  })

  it('permite al asesor seleccionar solo divisiones vigentes para consultar sus equivalencias', () => {
    estado.roles = ['ASESOR']
    estado.catalogo = 'actividades-economicas'
    expect(html()).toContain('Equivalencias CIIU')
    expect(html()).toContain('71 · División vigente')
    expect(html()).not.toContain('Sección de catálogo')
    expect(html()).not.toContain('Importar divisiones CIIU')
  })

  it('muestra la importación CIIU solo al administrador de plataforma en ese catálogo', () => {
    estado.catalogo = 'actividades-economicas'
    expect(html()).not.toContain('Importar divisiones CIIU')
    estado.plataforma = true
    expect(html()).toContain('Importar divisiones CIIU')
    estado.catalogo = 'paises'
    expect(html()).not.toContain('Importar divisiones CIIU')
  })

  it('lista todos los catálogos y abre el primero', () => {
    const salida = html()
    expect(salida).toContain('Países')
    expect(salida).toContain('16 %')
    expect(salida).toContain('Consumo')
  })

  it('ADMIN edita, activa o desactiva y crea tasas', () => {
    const salida = html()
    expect(salida).toContain('aria-label="Editar registro 1"')
    expect(salida).toContain('aria-label="Desactivar registro 1"')
    expect(salida).toContain('Nueva tasa')
    expect(salida).toContain('aria-label="Eliminar registro 1"')
  })

  it('un catálogo común es solo consulta para el ADMIN sin la concesión de plataforma', () => {
    estado.catalogo = 'paises'
    const salida = html()
    expect(salida).toContain('solo el administrador de plataforma puede cambiarlo')
    expect(salida).not.toContain('aria-label="Editar registro 1"')
    expect(salida).not.toContain('aria-label="Desactivar registro 1"')
    expect(salida).not.toContain('aria-label="Eliminar registro 1"')
    expect(salida).not.toContain('Nuevo<')
  })

  it('el administrador de plataforma edita los catálogos comunes', () => {
    estado.catalogo = 'paises'
    estado.plataforma = true
    const salida = html()
    expect(salida).toContain('aria-label="Editar registro 1"')
    expect(salida).toContain('aria-label="Desactivar registro 1"')
    expect(salida).toContain('aria-label="Eliminar registro 1"')
    expect(salida).not.toContain('solo el administrador de plataforma')
  })

  it('los tipos de documento solo los escribe el administrador de plataforma', () => {
    estado.catalogo = 'tipos-documento'
    expect(html()).toContain('documentos crear=no editar=no')
    estado.plataforma = true
    expect(html()).toContain('documentos crear=si editar=si')
  })

  it('ASESOR solo consulta', () => {
    estado.roles = ['ASESOR']
    const salida = html()
    expect(salida).toContain('Solo consulta')
    expect(salida).toContain('16 %')
    expect(salida).not.toContain('Editar')
    expect(salida).not.toContain('Desactivar')
    expect(salida).not.toContain('Nueva tasa')
    expect(salida).not.toContain('Eliminar')
  })

  it('conserva el alta y ofrece la edición especializada para comisiones', () => {
    estado.catalogo = 'comisiones'
    const salida = html()
    expect(salida).toContain('RET')
    expect(salida).toContain('Buscar en Comisiones y recargos')
    expect(salida).toContain('Nuevo')
    expect(salida).toContain('aria-label="Editar registro 1"')
    expect(salida).not.toContain('aria-label="Eliminar registro 1"')
    expect(salida).not.toContain('aria-label="Desactivar registro 1"')
  })

  it('ofrece el detalle con tarifa por fecha a un asesor sin acceso a edición', () => {
    estado.catalogo = 'comisiones'
    estado.roles = ['ASESOR']
    const salida = html()
    expect(salida).toContain('aria-label="Consultar registro 1"')
    expect(salida).not.toContain('aria-label="Editar registro 1"')
    expect(salida).not.toContain('Nuevo')
  })
})
