/**
 * Pacientes de demostración (los mismos del MVP v0.1 y dos más) para revisar el Incremento con expedientes ya cargados.
 * Datos ficticios. Antecedentes y diagnóstico se guardan cifrados con AES-256-GCM al sembrar.
 * alterado: true deja el texto cifrado de los antecedentes modificado a propósito, para demostrar que la API
 * detecta la alteración (422 + ALERTA_INTEGRIDAD) y no devuelve datos (HU-04).
 */
export const PACIENTES_SEMILLA = [
  {
    nombre: 'María Guadalupe Hernández Soto', curp: 'HESM680314MDFRTR09', sexo: 'M', telefono: '5512345678',
    antecedentes: 'Tipo de sangre: O+. Alergias: penicilina (urticaria). Crónicos: diabetes mellitus tipo 2 (2015), hipertensión arterial (2018). '
      + 'Quirúrgicos: colecistectomía laparoscópica (2010). Heredofamiliares: madre con DM2, padre con cardiopatía isquémica. '
      + 'Medicamentos: metformina 850 mg c/12 h, losartán 50 mg c/24 h.',
    diagnostico: 'E11.9 Diabetes mellitus tipo 2 sin complicaciones. I10 Hipertensión esencial. Plan: HbA1c, perfil lipídico y EGO; dieta de 1600 kcal; cita en 4 semanas.',
  },
  {
    nombre: 'José Luis Ramírez Ortega', curp: 'RAOJ851102HDFMRS04', sexo: 'H', telefono: '5587654321',
    antecedentes: 'Tipo de sangre: A+. Alergias: negadas. Crónicos: asma intermitente desde la infancia. Quirúrgicos: negados. '
      + 'Heredofamiliares: padre con asma. Medicamentos: salbutamol inhalado por razón necesaria.',
    diagnostico: 'J45.9 Asma, no especificada (crisis leve en urgencias). Plan: nebulización con salbutamol e ipratropio; prednisona 40 mg VO por 5 días.',
  },
  {
    nombre: 'Ana Sofía Castillo Vega', curp: 'CAVA990721MJCSGN02', sexo: 'M', telefono: '3311223344',
    antecedentes: null, diagnostico: null, // alta reciente: aún sin historial clínico
  },
  {
    nombre: 'Carmen Patricia Ruiz Delgado', curp: 'RUDC900203MASZLR05', sexo: 'M', telefono: '4491234567',
    antecedentes: 'Tipo de sangre: B+. Alergias: negadas. Gineco-obstétricos: G1 P0, FUM 12/08/2026. Medicamentos: ácido fólico 400 µg c/24 h.',
    diagnostico: 'Z34.0 Supervisión de primer embarazo normal (15.4 semanas). Plan: ultrasonido obstétrico y control prenatal mensual.',
  },
  {
    nombre: 'Roberto Méndez Luna', curp: 'MELR720515HASNNB08', sexo: 'H', telefono: '4497654321',
    antecedentes: 'Tipo de sangre: O-. Alergias: sulfas. Crónicos: enfermedad renal crónica estadio 3a. Medicamentos: enalapril 10 mg c/12 h.',
    diagnostico: 'N18.3 Enfermedad renal crónica, etapa 3. Plan: control de creatinina y potasio cada 3 meses.',
    alterado: true,
  },
];

/**
 * Invierte un bit del primer byte cifrado (formato iv.tag.cifrado en base64): el tag de AES-GCM ya no coincide
 * y el descifrado falla. No basta con cambiar el último carácter base64: a veces solo toca bits de relleno.
 */
export function alterarCifrado(valor) {
  const [iv, tag, cifrado] = valor.split('.');
  const bytes = Buffer.from(cifrado, 'base64');
  bytes[0] ^= 0x01;
  return [iv, tag, bytes.toString('base64')].join('.');
}

/**
 * Siembra los pacientes de demostración sin borrar nada (idempotente, se corre en cada arranque en Render):
 * - si la CURP no existe, crea el expediente;
 * - datos de identificación: los actualiza;
 * - antecedentes y diagnóstico: solo los llena si están vacíos, para no pisar lo capturado durante una revisión.
 * db: { query(text, params) } · crypto: CryptoService con cifrar().
 * @returns {Promise<string[]>} expedientes sembrados o actualizados
 */
export async function sembrarPacientes(db, crypto) {
  const expedientes = [];
  for (const p of PACIENTES_SEMILLA) {
    const cifrar = v => (v == null ? null : crypto.cifrar(v));
    const antecedentes = p.alterado ? alterarCifrado(cifrar(p.antecedentes)) : cifrar(p.antecedentes);
    const valores = [p.nombre, p.curp, p.sexo, p.telefono, antecedentes, cifrar(p.diagnostico)];
    // Primero UPDATE y solo si no existe, INSERT: un INSERT … ON CONFLICT consume un número de la secuencia
    // aunque el paciente ya exista, y en cada arranque saltaría expedientes (rompe el consecutivo de HU-01).
    let { rows } = await db.query(
      `UPDATE pacientes SET nombre = $1, sexo = $3, telefono = $4,
         antecedentes_cifrado = COALESCE(antecedentes_cifrado, $5), diagnostico_cifrado = COALESCE(diagnostico_cifrado, $6)
       WHERE curp = $2 RETURNING expediente`, valores);
    if (!rows.length) {
      ({ rows } = await db.query(
        `INSERT INTO pacientes (nombre, curp, sexo, telefono, antecedentes_cifrado, diagnostico_cifrado)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING expediente`, valores));
    }
    expedientes.push(`${rows[0].expediente} ${p.nombre}${p.alterado ? ' (alterado a propósito)' : ''}`);
  }
  return expedientes;
}
