import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { text } from 'node:stream/consumers';
import { after, test } from 'node:test';
import { setTimeout as esperar } from 'node:timers/promises';

const script = join(import.meta.dirname, 'verificar-codificacion.mjs');
const cwd = mkdtempSync(join(tmpdir(), 'codificacion-'));
after(() => rmSync(cwd, { recursive: true, force: true }));
writeFileSync(join(cwd, 'a ñ.txt'), 'café');
writeFileSync(join(cwd, 'bin'), Buffer.from([0, 255]));
writeFileSync(join(cwd, 'invalido'), Buffer.from([255]));
writeFileSync(join(cwd, 'roto'), 'bien\ncaf\u00c3\u00a9');

test('espera el EOF y conserva rutas partidas dentro de un carácter UTF-8', async () => {
  const hijo = spawn(process.execPath, [script], { cwd });
  const resultado = Promise.all([once(hijo, 'close'), text(hijo.stdout), text(hijo.stderr)]);
  const ruta = Buffer.from('a ñ.txt\0');
  hijo.stdin.write(ruta.subarray(0, 3));
  await esperar(250);
  hijo.stdin.end(Buffer.concat([ruta.subarray(3), Buffer.from('bin\0' + 'a ñ.txt\0'.repeat(10000))]));
  const [[codigo], salida, errores] = await resultado;
  assert.equal(codigo, 0, errores);
  assert.match(salida, /10001 archivos de texto/);
});

test('informa cada error, incluido el último de una lista larga', () => {
  const input = 'roto\0ausente\0' + 'a ñ.txt\0'.repeat(10000) + 'invalido\0';
  const { status, stderr } = spawnSync(process.execPath, [script], { cwd, input, encoding: 'utf8' });
  assert.equal(status, 1);
  assert.match(stderr, /file=roto,line=2/);
  assert.match(stderr, /file=ausente::.*ENOENT/);
  assert.match(stderr, /file=invalido::.*no es UTF-8 válido/);
});

for (const [input, motivo] of [['', /ningún archivo/], ['a ñ.txt\0bin', /incompleta/]]) {
  test('rechaza una lista incorrecta ' + JSON.stringify(input), () => {
    const { status, stderr } = spawnSync(process.execPath, [script], { cwd, input, encoding: 'utf8' });
    assert.equal(status, 1);
    assert.match(stderr, motivo);
  });
}
