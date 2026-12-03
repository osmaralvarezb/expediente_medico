// IanaMed sobre el servidor: mismo diseño que el MVP, pero todos los datos vienen de la API (PostgreSQL, JWT, bitácora NOM-024).
// Solo incluye lo que ya existe en el servidor: login, pacientes, alta, ficha, datos clínicos cifrados y bitácora.
// La interfaz oculta lo que el rol no puede hacer, pero quien decide es el servidor (401/403).
import { ROLES, can } from '/js/rbac.js';
import { validateCurp, curpBirthDate } from '/js/validators.js';

const app = document.getElementById('app');
let usuario = null;

// ---------- Utilidades ----------
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = s => String(s ?? '?').replace(/^(Dra?\.)\s*/, '').split(/[\s.]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
const SEXO = { H: 'Masculino', M: 'Femenino' };
const fmtDate = iso => new Date(iso.length === 10 ? `${iso}T00:00` : iso).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
const fmtDateTime = iso => new Date(iso).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
function age(dob) {
  const d = new Date(`${dob}T00:00`), n = new Date();
  return n.getFullYear() - d.getFullYear() - (n < new Date(n.getFullYear(), d.getMonth(), d.getDate()) ? 1 : 0);
}
const nacimiento = curp => (validateCurp(curp).ok ? curpBirthDate(curp) : null);

function toast(msg, type = 'ok') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `${type === 'ok' ? I.check : I.alert}<span>${esc(msg)}</span>`;
  document.getElementById('toast').append(el);
  setTimeout(() => el.remove(), 3500);
}

const svg = d => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  users: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>'),
  userPlus: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>'),
  log: svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8"/>'),
  shield: svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'),
  logout: svg('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
  check: svg('<path d="M20 6 9 17l-5-5"/>'),
  lock: svg('<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'),
  search: svg('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'),
  alert: svg('<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>'),
  back: svg('<path d="m15 18-6-6 6-6"/>'),
};

// ---------- API ----------
class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/api/auth/login' && usuario) {
    usuario = null; // sesión vencida: de vuelta al login
    render();
  }
  if (!res.ok) throw new ApiError(res.status, data?.error ?? `Error ${res.status}`);
  return data;
}

// ---------- Router ----------
const homeFor = role => (can(role, 'patients:read') ? '#/pacientes' : can(role, 'audit:read') ? '#/bitacora' : '#/inicio');
const routes = [
  [/^#\/pacientes$/, 'patients:read', viewPatients],
  [/^#\/pacientes\/nuevo$/, 'patients:create', viewPatientForm],
  [/^#\/expediente\/(\d+)$/, 'patients:read', viewRecord],
  [/^#\/bitacora$/, 'audit:read', viewAudit],
  [/^#\/inicio$/, null, viewHome],
];

function render() {
  if (!usuario) return viewLogin();
  const route = routes.find(([re]) => re.test(location.hash));
  if (!route) { location.hash = homeFor(usuario.role); return; }
  const [re, perm, view] = route;
  if (perm && !can(usuario.role, perm)) {
    return shell(`<div class="card locked"><div class="ico">${I.lock}</div><h2>Acceso restringido</h2><p class="muted">Tu rol (${esc(ROLES[usuario.role])}) no tiene permiso para esta sección.</p><a class="btn btn-primary" href="${homeFor(usuario.role)}">Volver al inicio</a></div>`);
  }
  view(location.hash.match(re)[1]);
}
window.addEventListener('hashchange', render);

function shell(content) {
  const items = [
    ['#/pacientes', 'Pacientes', 'patients:read', I.users],
    ['#/pacientes/nuevo', 'Alta de paciente', 'patients:create', I.userPlus],
    ['#/bitacora', 'Bitácora de auditoría', 'audit:read', I.log],
  ].filter(([, , perm]) => can(usuario.role, perm));
  const h = location.hash;
  const active = href => h === href || (href === '#/pacientes' && h.startsWith('#/expediente'));
  app.innerHTML = `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand"><img src="/assets/logo.png" alt=""><div><b>IanaMed</b><small>Expediente clínico electrónico</small></div></div>
        <nav class="nav" aria-label="Principal">
          ${items.map(([href, label, , ico]) => `<a href="${href}" class="${active(href) ? 'active' : ''}" ${active(href) ? 'aria-current="page"' : ''}>${ico}${label}</a>`).join('')}
        </nav>
        <div class="me">
          <div class="avatar">${initials(usuario.username)}</div>
          <div class="who"><b>${esc(usuario.username)}</b><span class="badge lav">${esc(ROLES[usuario.role] ?? usuario.role)}</span></div>
          <button class="icon-btn" id="logout" title="Cerrar sesión" aria-label="Cerrar sesión">${I.logout}</button>
        </div>
      </aside>
      <main class="main">${content}</main>
    </div>`;
  document.getElementById('logout').onclick = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    usuario = null;
    location.hash = '';
    render();
  };
  window.scrollTo(0, 0);
}

// ---------- Login ----------
function viewLogin() {
  app.innerHTML = `
    <div class="login">
      <section class="login-hero">
        <div class="brand-badge"><img src="/assets/logo.png" alt="Logotipo IanaMed"></div>
        <div><h1>IanaMed</h1><p class="tag">Tu historial clínico, siempre disponible</p></div>
        <ul>
          <li>${I.shield}<span>Sesión validada en el servidor con Argon2id y JWT; permisos por rol en cada petición.</span></li>
          <li>${I.lock}<span>Antecedentes y diagnósticos cifrados en reposo con AES-256-GCM.</span></li>
          <li>${I.log}<span>Bitácora NOM-024 de solo inserción, con la IP real de cada acceso.</span></li>
        </ul>
      </section>
      <section class="login-panel">
        <form class="login-card" id="loginForm" novalidate>
          <h2>Iniciar sesión</h2>
          <p class="sub">Acceso exclusivo para personal autorizado.</p>
          <div id="loginError"></div>
          <div class="form-grid" style="grid-template-columns:1fr">
            <label>Cédula profesional o usuario<input name="login" autocomplete="username" placeholder="Ej. 10234567" required></label>
            <label>Contraseña<input name="password" type="password" autocomplete="current-password" required></label>
            <button class="btn btn-primary btn-block" type="submit">Entrar</button>
          </div>
        </form>
      </section>
    </div>`;
  const form = document.getElementById('loginForm');
  form.onsubmit = async e => {
    e.preventDefault();
    const error = msg => { document.getElementById('loginError').innerHTML = `<div class="error" role="alert">${esc(msg)}</div>`; };
    if (!form.login.value.trim() || !form.password.value) return error('Escribe tu usuario y tu contraseña.');
    const boton = form.querySelector('button[type=submit]');
    boton.disabled = true;
    try {
      const { usuario: u } = await api('/api/auth/login', { method: 'POST', body: { login: form.login.value.trim(), password: form.password.value } });
      usuario = u;
      location.hash = homeFor(u.role);
      render();
    } catch (err) {
      error(err.status === 429 ? 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.' : 'Usuario o contraseña incorrectos.');
    } finally { boton.disabled = false; }
  };
}

function viewHome() {
  shell(`<div class="card locked"><div class="ico">${I.shield}</div><h2>Bienvenido</h2><p class="muted">Tu rol (${esc(ROLES[usuario.role])}) aún no tiene secciones en este incremento.</p></div>`);
}

// ---------- Pacientes ----------
async function viewPatients() {
  shell(`
    <div class="page-head">
      <div><h1>Pacientes</h1><p>Hola, ${esc(usuario.username)}. Busca un expediente por nombre, CURP o número de expediente.</p></div>
      ${can(usuario.role, 'patients:create') ? `<a class="btn btn-primary" href="#/pacientes/nuevo">${I.userPlus} Alta de paciente</a>` : ''}
    </div>
    <div class="stats">
      <div class="card stat"><div class="ico">${I.users}</div><div><b id="total">…</b><span>Expedientes</span></div></div>
    </div>
    <div class="card">
      <form class="page-head" style="margin-bottom:12px" id="buscar">
        <h2 style="margin:0">Expedientes <span class="count" id="count">…</span></h2>
        <div class="search">${I.search}<input id="q" type="search" placeholder="Nombre, CURP o expediente y Enter" aria-label="Buscar paciente"></div>
      </form>
      <div class="table-wrap"><table>
        <thead><tr><th>Paciente</th><th>Expediente</th><th>Edad / Sexo</th><th>Teléfono</th><th>Alta</th></tr></thead>
        <tbody id="rows"><tr><td colspan="5" class="empty">Cargando…</td></tr></tbody>
      </table></div>
    </div>`);
  const rows = document.getElementById('rows');
  const draw = async (q = '') => {
    try {
      const lista = await api(`/api/pacientes?q=${encodeURIComponent(q)}`);
      if (!q) document.getElementById('total').textContent = lista.length;
      document.getElementById('count').textContent = lista.length;
      rows.innerHTML = lista.map(p => {
        const dob = nacimiento(p.curp);
        return `<tr class="clickable" data-id="${esc(p.id)}">
          <td><div class="person"><div class="avatar">${initials(p.nombre)}</div><div><a href="#/expediente/${esc(p.id)}">${esc(p.nombre)}</a><small class="mono">${esc(p.curp)}</small></div></div></td>
          <td><span class="badge blue">${esc(p.expediente)}</span></td>
          <td>${dob ? `${age(dob)} años` : '-'}${p.sexo ? ` · ${esc(SEXO[p.sexo])}` : ''}</td>
          <td>${esc(p.telefono) || '<span class="muted">-</span>'}</td>
          <td class="muted">${p.creado_en ? fmtDate(p.creado_en) : '-'}</td>
        </tr>`;
      }).join('') || `<tr><td colspan="5" class="empty">No se encontraron pacientes.</td></tr>`;
    } catch (err) {
      rows.innerHTML = `<tr><td colspan="5" class="empty">${esc(err.message)}</td></tr>`;
    }
  };
  draw();
  // Cada búsqueda queda en la bitácora: se busca al dar Enter, no con cada tecla.
  document.getElementById('buscar').onsubmit = e => { e.preventDefault(); draw(document.getElementById('q').value.trim()); };
  document.getElementById('q').onsearch = e => { if (!e.target.value) draw(); };
  rows.onclick = e => { const tr = e.target.closest('tr[data-id]'); if (tr) location.hash = `#/expediente/${tr.dataset.id}`; };
}

function viewPatientForm() {
  shell(`
    <div class="page-head">
      <div><h1>Alta de paciente</h1><p>Se abrirá un expediente con número consecutivo. La CURP se valida en el servidor.</p></div>
      <a class="btn btn-ghost" href="#/pacientes">${I.back} Volver</a>
    </div>
    <form class="card" id="patientForm" novalidate>
      <div id="formError"></div>
      <fieldset>
        <legend><span class="step">1</span> Datos personales</legend>
        <div class="form-grid">
          <label>Nombre completo<input name="nombre" required maxlength="120"></label>
          <label>CURP<input name="curp" required maxlength="18" placeholder="18 caracteres" style="text-transform:uppercase" autocomplete="off"></label>
          <label>Sexo<select name="sexo"><option value="">Selecciona…</option><option value="M">Femenino</option><option value="H">Masculino</option></select></label>
          <label>Fecha de nacimiento <span class="opt">(se toma de la CURP)</span><input name="nacimiento" readonly tabindex="-1"></label>
        </div>
      </fieldset>
      <fieldset>
        <legend><span class="step">2</span> Contacto</legend>
        <div class="form-grid">
          <label>Teléfono <span class="opt">(opcional)</span><input name="telefono" type="tel" pattern="[0-9]{10}" maxlength="10" placeholder="10 dígitos"></label>
        </div>
      </fieldset>
      <div class="form-actions">
        <a class="btn btn-ghost" href="#/pacientes">Cancelar</a>
        <button class="btn btn-primary" type="submit">${I.check} Registrar y abrir expediente</button>
      </div>
    </form>`);
  const form = document.getElementById('patientForm');
  const formError = msg => { document.getElementById('formError').innerHTML = msg ? `<div class="error" role="alert">${esc(msg)}</div>` : ''; };
  form.curp.addEventListener('input', () => {
    const curp = form.curp.value.trim().toUpperCase();
    const dob = nacimiento(curp);
    form.nacimiento.value = dob ? fmtDate(dob) : '';
    if (dob && !form.sexo.value) form.sexo.value = curp[10];
  });
  form.onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v.trim()]));
    f.curp = f.curp.toUpperCase();
    if (!f.nombre) return formError('Escribe el nombre completo del paciente.');
    const curp = validateCurp(f.curp);
    if (!curp.ok) { form.curp.focus(); return formError(curp.error); }
    if (f.telefono && !/^[0-9]{10}$/.test(f.telefono)) { form.telefono.focus(); return formError('El teléfono debe tener 10 dígitos.'); }
    const datos = { nombre: f.nombre, curp: f.curp, ...(f.sexo && { sexo: f.sexo }), ...(f.telefono && { telefono: f.telefono }) };
    try {
      const creado = await api('/api/pacientes', { method: 'POST', body: datos });
      toast(`Expediente ${creado.expediente} creado`);
      location.hash = `#/expediente/${creado.id}`;
    } catch (err) {
      formError(err.status === 409 ? `Ya existe un expediente con la CURP ${f.curp}.` : err.message);
    }
  };
}

// ---------- Expediente ----------
async function viewRecord(id) {
  let p;
  try {
    p = await api(`/api/pacientes/${id}`);
  } catch (err) {
    return shell(`<div class="card empty">${esc(err.status === 404 ? 'Expediente no encontrado.' : err.message)} <a href="#/pacientes">Volver</a></div>`);
  }
  const r = usuario.role;
  const dob = nacimiento(p.curp);
  const ficha = `
    <div class="card"><h2>Ficha de identificación</h2>
      <dl class="kv">
        <div><dt>CURP</dt><dd class="mono">${esc(p.curp)}</dd></div>
        <div><dt>Fecha de nacimiento</dt><dd>${dob ? `${fmtDate(dob)} · ${age(dob)} años` : '<span class="muted">-</span>'}</dd></div>
        <div><dt>Sexo</dt><dd>${esc(SEXO[p.sexo]) || '<span class="muted">-</span>'}</dd></div>
        <div><dt>Teléfono</dt><dd>${esc(p.telefono) || '<span class="muted">-</span>'}</dd></div>
        <div><dt>Alta administrativa</dt><dd>${p.creado_en ? fmtDateTime(p.creado_en) : '-'}</dd></div>
      </dl>
    </div>`;
  const clinico = can(r, 'clinical:read')
    ? `<div class="card" id="clinico"><h2>Antecedentes y diagnóstico</h2><p class="muted">Cargando…</p></div>`
    : `<div class="card locked"><div class="ico">${I.lock}</div><h2>Información clínica protegida</h2>
         <p class="muted">Tu rol (${esc(ROLES[r])}) solo puede consultar datos de identificación.<br>Antecedentes y diagnóstico están bloqueados.</p></div>`;

  shell(`
    <a class="btn btn-ghost btn-sm" href="#/pacientes" style="margin-bottom:16px">${I.back} Pacientes</a>
    <div class="card record-head">
      <div class="avatar lg">${initials(p.nombre)}</div>
      <div class="info">
        <h1>${esc(p.nombre)}</h1>
        <div class="meta">
          <span class="badge blue">${esc(p.expediente)}</span>
          ${dob ? `<span class="badge lav">${age(dob)} años${p.sexo ? ` · ${esc(SEXO[p.sexo])}` : ''}</span>` : ''}
        </div>
      </div>
    </div>
    <div class="record-grid">
      <div>${ficha}</div>
      <div>${clinico}</div>
    </div>`);
  if (can(r, 'clinical:read')) cargarClinico(p);
}

async function cargarClinico(p) {
  const card = document.getElementById('clinico');
  let datos;
  try {
    datos = await api(`/api/pacientes/${p.id}/clinicos`);
  } catch (err) {
    card.innerHTML = `<h2>Antecedentes y diagnóstico</h2><p class="muted">${esc(err.status === 503 ? 'El cifrado de datos clínicos no está configurado en el servidor.' : err.message)}</p>`;
    return;
  }
  const hint = `<p class="hint">${I.lock} Se guardan cifrados con AES-256-GCM; cada consulta queda registrada en la bitácora.</p>`;
  if (!can(usuario.role, 'clinical:write')) {
    card.innerHTML = `<h2>Antecedentes y diagnóstico</h2><dl class="kv">
      <div><dt>Antecedentes</dt><dd>${esc(datos.antecedentes) || '<span class="muted">Sin registrar</span>'}</dd></div>
      <div><dt>Diagnóstico</dt><dd>${esc(datos.diagnostico) || '<span class="muted">Sin registrar</span>'}</dd></div>
    </dl>${hint}`;
    return;
  }
  card.outerHTML = `<form class="card" id="clinico"><h2>Antecedentes y diagnóstico</h2>
    <div class="form-grid" style="grid-template-columns:1fr">
      <label>Antecedentes<textarea name="antecedentes" rows="4" maxlength="4000">${esc(datos.antecedentes)}</textarea></label>
      <label>Diagnóstico<textarea name="diagnostico" rows="3" maxlength="4000">${esc(datos.diagnostico)}</textarea></label>
      <button class="btn btn-lav" type="submit">Guardar datos clínicos</button>
    </div>${hint}</form>`;
  const form = document.getElementById('clinico');
  form.onsubmit = async e => {
    e.preventDefault();
    const f = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, v.trim() || null]));
    try {
      await api(`/api/pacientes/${p.id}/clinicos`, { method: 'PUT', body: f });
      toast('Datos clínicos guardados y cifrados');
    } catch (err) { toast(err.message, 'err'); }
  };
}

// ---------- Bitácora ----------
async function viewAudit() {
  shell(`
    <div class="page-head"><div><h1>Bitácora de auditoría</h1><p>Trazabilidad NOM-024: usuario, rol, IP, fecha y hora. Solo inserción y sin contenido clínico. Últimos 100 eventos.</p></div></div>
    <div class="card"><div class="table-wrap"><table>
      <thead><tr><th>Fecha y hora</th><th>Usuario</th><th>Rol</th><th>IP</th><th>Acción</th><th>Referencia</th></tr></thead>
      <tbody id="rows"><tr><td colspan="6" class="empty">Cargando…</td></tr></tbody>
    </table></div></div>`);
  const rows = document.getElementById('rows');
  try {
    const eventos = await api('/api/auditoria');
    rows.innerHTML = eventos.map(e => `<tr>
      <td class="muted nowrap">${fmtDateTime(e.fecha)}</td>
      <td class="mono">${esc(e.usuario_id) || '<span class="muted">-</span>'}</td>
      <td>${esc(ROLES[e.rol] ?? e.rol) || '<span class="muted">-</span>'}</td>
      <td class="mono nowrap">${esc(e.ip)}</td>
      <td><span class="badge ${/FALLIDO|DENEGADO/.test(e.accion) ? 'danger' : 'lav'}">${esc(e.accion)}</span></td>
      <td class="mono">${Object.entries(e.detalle ?? {}).map(([k, v]) => `${esc(k)}: ${esc(v)}`).join(' · ')}</td>
    </tr>`).join('') || `<tr><td colspan="6" class="empty">Sin eventos.</td></tr>`;
  } catch (err) {
    rows.innerHTML = `<tr><td colspan="6" class="empty">${esc(err.message)}</td></tr>`;
  }
}

// ---------- Arranque: si hay sesión (cookie HttpOnly), el servidor la reconoce ----------
api('/api/auth/me').then(({ usuario: u }) => { usuario = u; }).catch(() => {}).finally(render);
