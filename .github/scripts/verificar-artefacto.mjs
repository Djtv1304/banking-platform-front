// El build de producción no lleva mapas de código, pruebas, simulaciones ni funciones de desarrollo (ASVS 15.2.3).
// Toda pantalla que sea solo de desarrollo lleva el atributo data-funcion-desarrollo en su marcado.
//   node .github/scripts/verificar-artefacto.mjs      # revisa ./dist
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const carpeta = 'dist' // fija: la ruta no la decide quien llama
const ARCHIVO = /\.map$|\.(test|spec)\.|(^|[\\/])(e2e|__tests__|mocks?)([\\/]|$)/i
const CONTENIDO = /data-funcion-desarrollo|sourceMappingURL=|FUERA_DEL_CONTRATO|\bvi\.mock\(/

const archivos = readdirSync(carpeta, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => join(e.parentPath, e.name))
if (archivos.length === 0) {
  console.error(`::error::${carpeta} está vacío: no hay build que revisar`)
  process.exit(1)
}
const problemas = archivos.flatMap((a) => {
  if (ARCHIVO.test(a)) return [`${a}: archivo que no va en producción`]
  const marca = /\.(js|css|html)$/.test(a) ? readFileSync(a, 'utf8').match(CONTENIDO) : null
  return marca ? [`${a}: contiene «${marca[0]}»`] : []
})
for (const p of problemas) console.error(`::error::${p}`)
if (problemas.length) process.exit(1)
console.log(`Artefacto OK: ${archivos.length} archivos sin código de prueba ni funciones de desarrollo.`)
