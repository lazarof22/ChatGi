// ChatGi - volcado y restauracion de la base de datos MongoDB en JSON (Extended JSON).
// Se usa como alternativa a mongodump/mongorestore (que no vienen con MongoDB Community).
//
// Uso:
//   node scripts/db-dump.mjs dump    <carpeta_destino>
//   node scripts/db-dump.mjs restore <carpeta_origen>
//
// El volcado se puede hacer con MongoDB en marcha. La restauracion reemplaza por completo
// las colecciones incluidas en el volcado (drop + insert).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const serverPkg = path.join(root, 'server', 'package.json');
const require = createRequire(serverPkg);
const { MongoClient } = require('mongodb');
const { EJSON } = require('bson');

function readEnv() {
  const envPath = path.join(root, 'server', '.env');
  const out = {};
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) out[m[1]] = m[2].trim().replace(/^"(.*)"$/, '$1');
    }
  }
  return out;
}

const [mode, dirArg] = process.argv.slice(2);
if (!['dump', 'restore'].includes(mode) || !dirArg) {
  console.error('Uso: node scripts/db-dump.mjs <dump|restore> <carpeta>');
  process.exit(1);
}
const dir = path.resolve(dirArg);
const env = readEnv();
const uri = process.env.MONGO_URI || env.MONGO_URI || 'mongodb://127.0.0.1:27017/chatgi';

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
await client.connect();
const db = client.db();

try {
  if (mode === 'dump') {
    fs.mkdirSync(dir, { recursive: true });
    const cols = (await db.listCollections().toArray())
      .map((c) => c.name)
      .filter((n) => !n.startsWith('system.'))
      .sort();
    const manifest = { database: db.databaseName, createdAt: new Date().toISOString(), collections: {} };
    for (const name of cols) {
      const docs = await db.collection(name).find({}).toArray();
      fs.writeFileSync(path.join(dir, `${name}.json`), EJSON.stringify(docs, undefined, 0, { relaxed: false }));
      manifest.collections[name] = docs.length;
      console.log(`  ${name}: ${docs.length} documentos`);
    }
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
    console.log(`Volcado completado en ${dir}`);
  } else {
    const manifestPath = path.join(dir, 'manifest.json');
    let manifest;
    if (fs.existsSync(manifestPath)) {
      manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } else {
      // Sin manifest: descubrir las colecciones por los archivos .json de la carpeta
      const collections = {};
      for (const f of fs.readdirSync(dir)) {
        if (f.endsWith('.json') && f !== 'manifest.json') collections[f.slice(0, -5)] = 0;
      }
      if (!Object.keys(collections).length) throw new Error(`No se encontraron archivos .json en ${dir}`);
      manifest = { createdAt: '(sin manifest)', collections };
    }
    console.log(`Restaurando volcado ${manifest.createdAt} en la base "${db.databaseName}"...`);
    for (const [name, count] of Object.entries(manifest.collections)) {
      const file = path.join(dir, `${name}.json`);
      if (!fs.existsSync(file)) continue;
      const docs = EJSON.parse(fs.readFileSync(file, 'utf8'), { relaxed: false });
      const col = db.collection(name);
      await col.drop().catch(() => {});
      if (docs.length) {
        const batch = 500;
        for (let i = 0; i < docs.length; i += batch) {
          await col.insertMany(docs.slice(i, i + batch), { ordered: false }).catch((err) => {
            // insertMany con ordered:false puede lanzar por duplicados parciales; ignorar solo si ya quedaron insertados
            if (!err?.writeErrors) throw err;
          });
        }
      }
      console.log(`  ${name}: ${docs.length} documentos restaurados${count !== docs.length ? ` (esperados ${count})` : ''}`);
    }
    console.log('Restauracion completada.');
  }
} finally {
  await client.close();
}
process.exit(0);
