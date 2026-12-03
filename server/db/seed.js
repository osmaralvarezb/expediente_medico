// npm run db:seed · crea los usuarios de prueba del MVP con contraseña hasheada en Argon2id
// y, si hay DATA_KEY, los pacientes de demostración con historial cifrado (ver pacientes-semilla.js).
// La contraseña de prueba se toma de SEED_PASSWORD (.env); nunca se guarda en texto plano.
import 'dotenv/config';
import pg from 'pg';
import { hashPassword } from '../src/security/password-hasher.js';
import { createCryptoService } from '../src/security/crypto.service.js';
import { USUARIOS_SEMILLA } from './usuarios-semilla.js';
import { sembrarPacientes } from './pacientes-semilla.js';

const password = process.env.SEED_PASSWORD;
// Sin SEED_PASSWORD no se tocan las cuentas (conservan su contraseña actual); los pacientes sí se siembran.
const usuarios = password ? USUARIOS_SEMILLA : [];
if (!password) console.log('· sin SEED_PASSWORD: se omiten las cuentas de prueba y conservan su contraseña actual');

const client = new pg.Client({ connectionString: process.env.DATABASE_ADMIN_URL ?? process.env.DATABASE_URL });
await client.connect();
try {
  for (const [username, cedula, nombre, role] of usuarios) {
    await client.query(
      `INSERT INTO usuarios (username, cedula, nombre, role, hash) VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (username) DO UPDATE SET hash = EXCLUDED.hash`,
      [username, cedula, nombre, role, await hashPassword(password)],
    );
    console.log(`✓ ${username}`);
  }
  if (process.env.DATA_KEY) {
    const crypto = createCryptoService({ key: process.env.DATA_KEY });
    for (const e of await sembrarPacientes(client, crypto)) console.log(`✓ paciente ${e}`);
  } else {
    console.log('· sin DATA_KEY: se omiten los pacientes de demostración (sus datos clínicos van cifrados)');
  }
} finally {
  await client.end();
}
