import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const backendRoot = process.env.BANKING_BACKEND_ROOT ?? fileURLToPath(new URL('../Banking-Platform/Backend', import.meta.url))
const python = process.env.BANKING_BACKEND_PYTHON ?? path.join(backendRoot, process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python')

const simulado = process.env.E010_SIMULADO === '1'
const idiomaSimulado = process.env.E2E_IDIOMA_SIMULADO === '1'
const usuariosSimulados = process.env.E104_SIMULADO === '1'
const situacionSimulada = process.env.E902_SIMULADO === '1'
const cuentasSimuladas = process.env.E602_SIMULADO === '1'
const archivosSimulados = process.env.E508_SIMULADO === '1'
const empresasSimuladas = process.env.E539_SIMULADO === '1'
const depositosSimulados = process.env.E703_SIMULADO === '1'
const soloFrontend = empresasSimuladas || archivosSimulados || usuariosSimulados || situacionSimulada || cuentasSimuladas || depositosSimulados
const reglasSimuladas = process.env.E403_SIMULADO === '1'
const tarjetasSimuladas = process.env.E610_SIMULADO === '1'
const baseURL = idiomaSimulado ? 'https://enquo-idioma.test' : tarjetasSimuladas ? 'http://127.0.0.1:5181' : reglasSimuladas ? 'http://127.0.0.1:5177' : situacionSimulada ? 'http://127.0.0.1:5182' : soloFrontend ? 'http://127.0.0.1:5176' : simulado ? 'http://127.0.0.1:5175' : 'http://127.0.0.1:5174'

export default defineConfig({
  testDir: './e2e',
  testMatch: idiomaSimulado ? '**/preferencia-idioma.spec.ts' : depositosSimulados ? ['**/depositos.spec.ts', '**/certificados-ventanilla.spec.ts', '**/verificar-documento.spec.ts'] : empresasSimuladas ? '**/clientes-empresa.spec.ts' : archivosSimulados ? '**/clientes-archivos.spec.ts' : cuentasSimuladas ? '**/cuentas-check.spec.ts' : situacionSimulada ? ['**/situacion-financiera.spec.ts', '**/revision-credito.spec.ts', '**/desembolso-credito.spec.ts', '**/pago-credito.spec.ts', '**/seguimiento-mora.spec.ts', '**/evidencias-credito.spec.ts'] : tarjetasSimuladas ? '**/tarjeta-debito.spec.ts' : reglasSimuladas ? ['**/plantillas-contables.spec.ts', '**/corte-contable.spec.ts'] : usuariosSimulados ? ["**/aportes-automaticos.spec.ts","**/calendario-series.spec.ts","**/localizacion-cierre.spec.ts","**/localizacion-notificaciones.spec.ts","**/localizacion-alertas-gestion.spec.ts","**/plantillas-avisos.spec.ts","**/localizacion-reportes.spec.ts","**/localizacion-contabilidad.spec.ts","**/usuarios.spec.ts","**/organigrama.spec.ts","**/consejos.spec.ts","**/cortes.spec.ts","**/accesibilidad.spec.ts","**/carga-por-modulo.spec.ts","**/cambio-agencia.spec.ts","**/selector-idioma.spec.ts","**/localizacion-productos.spec.ts","**/localizacion-ventanilla.spec.ts","**/localizacion-caja-admin.spec.ts","**/localizacion-boveda.spec.ts","**/localizacion-cuentas.spec.ts","**/localizacion-tarjetas.spec.ts","**/localizacion-credito.spec.ts","**/localizacion-agencias.spec.ts","**/localizacion-aprobaciones.spec.ts","**/localizacion-catalogos.spec.ts","**/localizacion-clientes-archivos.spec.ts","**/localizacion-clientes-consulta.spec.ts","**/localizacion-clientes-correos.spec.ts","**/localizacion-clientes-direcciones.spec.ts","**/localizacion-clientes-estado.spec.ts","**/localizacion-clientes-historial.spec.ts","**/localizacion-clientes-relaciones.spec.ts","**/localizacion-clientes-riesgo.spec.ts","**/localizacion-registro-clientes.spec.ts","**/localizacion-directorios.spec.ts","**/localizacion-entidad.spec.ts","**/localizacion-parametros.spec.ts","**/localizacion-seguridad.spec.ts","**/localizacion-usuarios.spec.ts","**/localizacion-transacciones.spec.ts","**/localizacion-atm.spec.ts","**/localizacion-auditoria.spec.ts","**/localizacion-tareas.spec.ts"] : simulado ? '**/agencias.spec.ts' : '**/*.spec.ts',
  testIgnore: idiomaSimulado || empresasSimuladas || archivosSimulados || cuentasSimuladas || depositosSimulados || usuariosSimulados || simulado ? [] : ['**/agencias.spec.ts', '**/aportes-automaticos.spec.ts', '**/usuarios.spec.ts', '**/organigrama.spec.ts', '**/consejos.spec.ts', '**/cuentas-check.spec.ts', '**/clientes-archivos.spec.ts', '**/clientes-empresa.spec.ts', '**/preferencia-idioma.spec.ts', '**/plantillas-avisos.spec.ts', '**/localizacion-*.spec.ts'],
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    proxy: process.env.E104_HTTP_PROXY ? { server: process.env.E104_HTTP_PROXY, bypass: '<-loopback>,127.0.0.1:5176' } : undefined,
    baseURL, channel: 'chrome', headless: true, trace: 'retain-on-failure',
    launchOptions: process.env.E104_VISUAL === '1' ? { slowMo: 1_000 } : undefined,
  },
  webServer: idiomaSimulado ? undefined : tarjetasSimuladas ? {
    command: 'npm run dev -- --host 127.0.0.1 --port 5181 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 30000,
  } : reglasSimuladas ? {
    command: 'npm run dev -- --host 127.0.0.1 --port 5177 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 30000,
  } : soloFrontend ? {
    env: situacionSimulada ? { VITE_E907_INSTRUMENTOS_DEMO: '1' } : {},
    command: situacionSimulada
      ? 'npm run dev -- --host 127.0.0.1 --port 5182 --strictPort'
      : 'npm run dev -- --host 127.0.0.1 --port 5176 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 30000,
  } : simulado ? {
    command: 'npm run dev -- --mode simulado --host 127.0.0.1 --port 5175 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 30000,
  } : [
    { command: `"${python}" e2e/backend_lab.py`, url: 'http://127.0.0.1:18471/api/v1/productos/tipos', reuseExistingServer: false, timeout: 30000, env: { E302_LOCAL_E2E: '1', BANKING_BACKEND_ROOT: backendRoot } },
    { command: 'npm run dev -- --host 127.0.0.1 --port 5174 --strictPort', url: 'http://127.0.0.1:5174', reuseExistingServer: false, timeout: 30000, env: { API_PROXY_TARGET: 'http://127.0.0.1:18471' } },
  ],
})
