// Plazos de la política de seguridad (STD-I02): falla si una excepción de audit-ci.jsonc no tiene fecha e issue o ya
// venció, o si un aviso de `npm audit` lleva publicado más que el plazo de su severidad y no tiene excepción vigente.
//   npm audit --json | node .github/scripts/verificar-plazos.mjs audit-ci.jsonc
import { readFileSync } from 'node:fs'

const PLAZO_DIAS = { critical: 7, high: 30, moderate: 90, low: 180, info: 180 }
const hoy = new Date().toISOString().slice(0, 10)
const problemas = []

// JSONC con comentarios solo en línea propia
const config = JSON.parse(readFileSync(process.argv[2] ?? 'audit-ci.jsonc', 'utf8').replace(/^\s*\/\/.*$/gm, ''))
const vigentes = new Set()
for (const entrada of config.allowlist ?? []) {
  const [id, regla] = typeof entrada === 'string' ? [entrada, {}] : Object.entries(entrada)[0]
  const fecha = String(regla.expiry ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !/#\d+/.test(regla.notes ?? ''))
    problemas.push(`excepción ${id}: falta expiry (AAAA-MM-DD) o el número de issue en notes`)
  else if (fecha < hoy) problemas.push(`excepción ${id}: venció el ${fecha}`)
  else vigentes.add(id)
}

const informe = JSON.parse(readFileSync(0, 'utf8'))
if (!informe.vulnerabilities) throw new Error('npm audit no devolvió el informe')
const avisos = new Map()
for (const paquete of Object.values(informe.vulnerabilities))
  for (const aviso of paquete.via)
    if (typeof aviso !== 'string') avisos.set(aviso.url.split('/').pop(), aviso)

for (const [id, aviso] of avisos) {
  if (vigentes.has(id)) continue
  const respuesta = await fetch(`https://api.github.com/advisories/${id}`, {
    headers: process.env.GH_TOKEN ? { authorization: `Bearer ${process.env.GH_TOKEN}` } : {},
  })
  const publicado = respuesta.ok ? (await respuesta.json()).published_at : null
  const plazo = PLAZO_DIAS[aviso.severity]
  if (!publicado || !plazo) {
    problemas.push(`${id} (${aviso.name}): no se pudo comprobar el plazo (HTTP ${respuesta.status}, ${aviso.severity})`)
    continue
  }
  const dias = Math.floor((Date.now() - Date.parse(publicado)) / 86_400_000)
  console.log(`${id} ${aviso.name} ${aviso.severity}: ${dias} de ${plazo} días`)
  if (dias > plazo) problemas.push(`${id} (${aviso.name}, ${aviso.severity}): ${dias} días, el plazo es ${plazo}`)
}

for (const p of problemas) console.error(`::error::${p}`)
if (problemas.length) process.exit(1)
console.log('Plazos de dependencias: en regla.')
