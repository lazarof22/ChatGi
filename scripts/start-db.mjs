// Inicia una instancia local de MongoDB usando una carpeta de datos del proyecto.
// Útil en equipos donde el servicio de MongoDB no está instalado o no se tienen permisos de administrador.
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dbPath = path.join(root, 'data', 'db');
fs.mkdirSync(dbPath, { recursive: true });

function findMongod() {
  if (process.env.MONGOD_BIN && fs.existsSync(process.env.MONGOD_BIN)) return process.env.MONGOD_BIN;
  const candidates = [];
  const base = 'C:\\Program Files\\MongoDB\\Server';
  if (fs.existsSync(base)) {
    for (const version of fs.readdirSync(base)) candidates.push(path.join(base, version, 'bin', 'mongod.exe'));
  }
  candidates.push('/usr/bin/mongod', '/usr/local/bin/mongod', '/opt/homebrew/bin/mongod');
  for (const c of candidates) if (fs.existsSync(c)) return c;
  const probe = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['mongod'], { encoding: 'utf8' });
  if (probe.status === 0) return probe.stdout.split(/\r?\n/)[0].trim();
  return null;
}

const mongod = findMongod();
if (!mongod) {
  console.error('No se encontró mongod. Instala MongoDB Community Server o define MONGOD_BIN con la ruta al ejecutable.');
  process.exit(1);
}
const port = process.env.MONGO_PORT || '27017';
const args = ['--dbpath', dbPath, '--port', port, '--bind_ip', '127.0.0.1'];
if (process.env.MONGO_LOG) args.push('--logpath', process.env.MONGO_LOG, '--logappend');
console.log(`MongoDB local: ${mongod}\nDatos: ${dbPath}\nPuerto: ${port} (Ctrl+C para detener)`);
const child = spawn(mongod, args, { stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
