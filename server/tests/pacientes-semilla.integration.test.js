// Pacientes de demostración con historial cifrado y un expediente alterado (HU-04) · PostgreSQL (PGlite).
import { describe, it, expect, beforeAll } from 'vitest';
import { randomBytes } from 'node:crypto';
import { crearDbDePrueba, TIEMPO_ARRANQUE_MS } from './helpers/pglite-db.js';
import { aplicarMigraciones } from '../db/migraciones.js';
import { PACIENTES_SEMILLA, sembrarPacientes } from '../db/pacientes-semilla.js';
import { createCryptoService } from '../src/security/crypto.service.js';
import { createDatosClinicosRepository } from '../src/repositories/paciente.repository.js';
import { validateCurp } from '../../js/validators.js';

const db = crearDbDePrueba();
const crypto = createCryptoService({ key: randomBytes(32).toString('hex') });
const repo = createDatosClinicosRepository({ db, crypto });
const idDe = async curp => (await db.query('SELECT id FROM pacientes WHERE curp = $1', [curp])).rows[0].id;
beforeAll(async () => { await aplicarMigraciones(db); }, TIEMPO_ARRANQUE_MS);

describe('Semilla de pacientes de demostración', () => {
  // I-20
  it('I-20 todas las CURP de la semilla son válidas', () => {
    for (const p of PACIENTES_SEMILLA) expect(validateCurp(p.curp), p.curp).toEqual({ ok: true });
  });

  // I-21
  it('I-21 crea los 5 expedientes con historial cifrado que se descifra al leer', async () => {
    const creados = await sembrarPacientes(db, crypto);
    expect(creados).toHaveLength(5);
    const maria = PACIENTES_SEMILLA[0];
    const { rows } = await db.query('SELECT antecedentes_cifrado FROM pacientes WHERE curp = $1', [maria.curp]);
    expect(rows[0].antecedentes_cifrado).not.toContain('penicilina');
    expect(await repo.leer(await idDe(maria.curp))).toEqual({ antecedentes: maria.antecedentes, diagnostico: maria.diagnostico });
  });

  // I-22
  it('I-22 el expediente marcado como alterado falla la verificación de integridad', async () => {
    const alterado = PACIENTES_SEMILLA.find(p => p.alterado);
    await expect(repo.leer(await idDe(alterado.curp))).rejects.toMatchObject({ code: 'INTEGRIDAD' });
  });

  // I-23
  it('I-23 es idempotente y no pisa los datos clínicos capturados después', async () => {
    const jose = PACIENTES_SEMILLA[1];
    const id = await idDe(jose.curp);
    await repo.guardar(id, { antecedentes: 'Actualizado en la revisión', diagnostico: null });
    await sembrarPacientes(db, crypto);
    const { rows } = await db.query('SELECT count(*)::int AS n FROM pacientes');
    expect(rows[0].n).toBe(5);
    expect((await repo.leer(id)).antecedentes).toBe('Actualizado en la revisión');
  });

  // I-24
  it('I-24 volver a sembrar no consume números de expediente: el siguiente alta sigue siendo consecutiva', async () => {
    await sembrarPacientes(db, crypto);
    const { rows } = await db.query("INSERT INTO pacientes (nombre, curp) VALUES ('Nueva', 'GOPA050812HASNRLA3') RETURNING expediente");
    expect(rows[0].expediente).toMatch(/-0006$/);
  });
});
