// Interfaz IanaMed sobre el servidor · Pareja A (Osmar Álvarez / Erik Alba)
// Ficha de un paciente (GET /api/pacientes/:id) y recursos del diseño del MVP servidos por la API.
import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createPacienteService } from '../src/services/paciente.service.js';

const COOKIE = 'ianamed_session=jwt.falso';
const tokensDe = role => ({ verificar: () => ({ sub: 'u1', username: 'prueba', role }) });
const PACIENTE = { id: 7, expediente: 'EXP-2026-0007', curp: 'HESM680314MDFRTR09', nombre: 'Ana López', sexo: 'M', telefono: null };
const appCon = (role, repo = { obtener: vi.fn().mockResolvedValue(PACIENTE) }) => {
  const auditoria = { registrar: vi.fn() };
  const app = createApp({ tokens: tokensDe(role), auditoria, pacienteService: createPacienteService({ repo }) });
  return { app, auditoria, repo };
};

describe('Ficha del paciente (GET /api/pacientes/:id)', () => {
  // T-40 · Conductor: Osmar · Copiloto: Erik
  it('T-40 devuelve la ficha y registra CONSULTA_PACIENTE con el expediente', async () => {
    const { app, auditoria } = appCon('recepcion');
    const res = await request(app).get('/api/pacientes/7').set('Cookie', COOKIE);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(PACIENTE);
    expect(auditoria.registrar).toHaveBeenCalledWith(expect.anything(), 'CONSULTA_PACIENTE', { pacienteId: 7, expediente: 'EXP-2026-0007' });
  });

  // T-41 · Conductor: Erik · Copiloto: Osmar
  it('T-41 responde 404 si el paciente no existe y 400 si el id no es válido', async () => {
    const { app } = appCon('adscrito', { obtener: vi.fn().mockResolvedValue(null) });
    expect((await request(app).get('/api/pacientes/99').set('Cookie', COOKIE)).status).toBe(404);
    expect((await request(app).get('/api/pacientes/abc').set('Cookie', COOKIE)).status).toBe(400);
  });

  // T-42 · Conductor: Osmar · Copiloto: Erik
  it('T-42 sin sesión responde 401 y Administrador TI recibe 403 sin consultar la base', async () => {
    const { app, repo } = appCon('admin');
    expect((await request(app).get('/api/pacientes/7')).status).toBe(401);
    expect((await request(app).get('/api/pacientes/7').set('Cookie', COOKIE)).status).toBe(403);
    expect(repo.obtener).not.toHaveBeenCalled();
  });
});

describe('Datos clínicos alterados (HU-04)', () => {
  // T-44 · Conductor: Osmar · Copiloto: Erik
  it('T-44 un registro cifrado alterado responde 422 sin datos y registra ALERTA_INTEGRIDAD', async () => {
    const auditoria = { registrar: vi.fn() };
    const error = Object.assign(new Error('falla de integridad'), { code: 'INTEGRIDAD' });
    const datosClinicos = { leer: vi.fn().mockRejectedValue(error) };
    const res = await request(createApp({ datosClinicos, auditoria, tokens: tokensDe('adscrito') }))
      .get('/api/pacientes/7/clinicos').set('Cookie', COOKIE);
    expect(res.status).toBe(422);
    expect(res.body).toEqual({ error: expect.stringMatching(/integridad/) });
    expect(auditoria.registrar).toHaveBeenCalledWith(expect.anything(), 'ALERTA_INTEGRIDAD', { pacienteId: 7 });
  });
});

describe('Diseño IanaMed servido por la API', () => {
  // T-43 · Conductor: Erik · Copiloto: Osmar
  it('T-43 sirve los estilos, el logo y los módulos puros del MVP', async () => {
    const app = createApp({});
    expect((await request(app).get('/css/styles.css')).status).toBe(200);
    expect((await request(app).get('/assets/logo.png')).headers['content-type']).toMatch(/image\/png/);
    expect((await request(app).get('/js/rbac.js')).text).toContain('enfermeria');
  });
});
