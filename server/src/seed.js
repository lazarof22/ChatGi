import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { config, ensureDirs } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { User } from './models/User.js';

async function main() {
  ensureDirs();
  await connectDb();
  const reset = process.argv.includes('--reset') || String(process.env.RESET_ADMIN_PASSWORD || '').toLowerCase() === 'true';
  const generated = !config.adminPassword;
  const password = config.adminPassword || crypto.randomBytes(12).toString('base64url');
  const username = (config.adminUsername || 'administrador').toLowerCase();
  const email = (config.adminEmail || 'administrador@correo.co.cu').toLowerCase();
  let admin = await User.findOne({ $or: [{ username }, { role: 'admin' }] }).select('+passwordHash +tokenVersion');

  if (!admin) {
    const passwordHash = await bcrypt.hash(password, 12);
    admin = await User.create({
      username, email, passwordHash, fullName: 'Administrador del sistema', role: 'admin', accountStatus: 'approved',
      enabled: true, position: 'Administrador', department: 'TI', status: 'offline', lastSeen: new Date(),
    });
    console.log('\nCuenta de administrador creada:');
    console.log(`  Usuario:    ${admin.username}`);
    console.log(`  Correo:     ${admin.email}`);
    console.log(`  Contraseña: ${password}`);
    if (generated) console.log('  (Contraseña generada aleatoriamente. Cámbiala al iniciar sesión o defínela con ADMIN_PASSWORD en server/.env)');
  } else if (reset) {
    admin.username = username;
    admin.email = email;
    admin.passwordHash = await bcrypt.hash(password, 12);
    admin.tokenVersion = (admin.tokenVersion || 0) + 1;
    admin.role = 'admin';
    admin.accountStatus = 'approved';
    admin.enabled = true;
    await admin.save();
    console.log('\nContraseña y datos del administrador restablecidos:');
    console.log(`  Usuario:    ${admin.username}`);
    console.log(`  Contraseña: ${password}`);
  } else {
    if (admin.role !== 'admin') { admin.role = 'admin'; await admin.save(); }
    console.log(`\nEl administrador "${admin.username}" ya existe. No se modificó su contraseña.`);
    console.log('Para restablecerla: define ADMIN_PASSWORD en server/.env y ejecuta "npm run seed -- --reset" (o RESET_ADMIN_PASSWORD=true).');
  }
  console.log('\nSeed inicial completado.');
  await disconnectDb();
}

main().catch(async (err) => {
  console.error('Error en el seed:', err.message);
  await disconnectDb().catch(() => {});
  process.exit(1);
});
