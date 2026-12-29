// Bloquea un hallazgo alto de ZAP. También falla si el informe no existe o no cubre el sitio: eso no es «sin hallazgos».
//   node .github/scripts/verificar-zap.mjs http://localhost:8787 < zap-out/zap-report.json
import { readFileSync } from 'node:fs'

const destino = process.argv[2]
const origen = new URL(destino).origin
const sitio = JSON.parse(readFileSync(0, 'utf8')).site?.find((s) => s['@name'] === origen)
if (!sitio?.alerts?.length) {
  console.error(`::error::El informe de ZAP no cubre ${origen}: el escaneo no se ejecutó bien`)
  process.exit(1)
}
// Sin riskcode no se sabe el riesgo: cuenta como alto
const altos = sitio.alerts.filter((a) => !(Number(a.riskcode ?? NaN) < 3))
for (const a of altos) console.error(`::error::ZAP alto: ${a.alert} (${a.count} casos)`)
if (altos.length) process.exit(1)
console.log(`ZAP OK: ${sitio.alerts.length} avisos revisados, ninguno alto.`)
