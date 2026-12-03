/** PacienteRepository: único lugar con SQL de pacientes (HU-01). Siempre SQL parametrizado. */
export function createPacienteRepository({ db }) {
  return {
    async existeCurp(curp) {
      const { rows } = await db.query('SELECT 1 FROM pacientes WHERE curp = $1 LIMIT 1', [curp]);
      return rows.length > 0;
    },

    async crear({ nombre, curp, sexo = null, telefono = null }) {
      const { rows } = await db.query(
        `INSERT INTO pacientes (nombre, curp, sexo, telefono) VALUES ($1, $2, $3, $4)
         RETURNING id, expediente, curp, nombre, sexo, telefono, creado_en`,
        [nombre, curp, sexo, telefono],
      );
      return rows[0];
    },

    async buscar(q) {
      const { rows } = await db.query(
        `SELECT id, expediente, curp, nombre, sexo, telefono, creado_en FROM pacientes
         WHERE $1 = '' OR lower(nombre) LIKE '%' || lower($1) || '%' OR curp = upper($1) OR expediente = upper($1)
         ORDER BY nombre LIMIT 50`,
        [q],
      );
      return rows;
    },

    async obtener(id) {
      const { rows } = await db.query(
        'SELECT id, expediente, curp, nombre, sexo, telefono, creado_en FROM pacientes WHERE id = $1', [id]);
      return rows[0] ?? null;
    },
  };
}

/**
 * Datos clínicos cifrados en reposo (HU-04 · SCRUM-7). El Repository cifra al guardar y descifra al leer
 * con CryptoService; en PostgreSQL solo queda el texto cifrado.
 */
export function createDatosClinicosRepository({ db, crypto }) {
  const cifrar = v => (v == null ? null : crypto.cifrar(v));
  const descifrar = v => (v == null ? null : crypto.descifrar(v));
  return {
    async guardar(pacienteId, { antecedentes, diagnostico }) {
      const { rowCount } = await db.query(
        'UPDATE pacientes SET antecedentes_cifrado = $1, diagnostico_cifrado = $2 WHERE id = $3',
        [cifrar(antecedentes), cifrar(diagnostico), pacienteId]);
      return rowCount > 0;
    },
    async leer(pacienteId) {
      const { rows } = await db.query(
        'SELECT antecedentes_cifrado, diagnostico_cifrado FROM pacientes WHERE id = $1', [pacienteId]);
      if (!rows[0]) return null;
      return { antecedentes: descifrar(rows[0].antecedentes_cifrado), diagnostico: descifrar(rows[0].diagnostico_cifrado) };
    },
  };
}
