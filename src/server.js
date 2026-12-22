import http from 'node:http';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { openDatabase, root, privateDir, readPrivate, hashPassword, verifyPassword, validateCredentials } from './db.js';

const db = openDatabase();
if (!db.prepare("SELECT id FROM users WHERE role='admin' LIMIT 1").get()) {
  console.error('Primero crea el administrador con npm run setup.');
  db.close(); process.exit(1);
}
const sessions = new Map(), attempts = new Map();
const SESSION_MS = 12 * 60 * 60 * 1000;
const secure = process.env.SECURE_COOKIES === 'true';
const app = readFileSync(join(root, 'public/app.html'), 'utf8');
const loginPage = readFileSync(join(root, 'public/login.html'), 'utf8');
const originalPath = join(privateDir, 'original.xlsx');
const originalRows = readPrivate('originalRows.json', {});
const baseline = readPrivate('seed.json', null);

function send(res, status, body, type = 'application/json; charset=utf-8', headers = {}) {
  let payload = type.startsWith('application/json') ? JSON.stringify(body) : body;
  const compress = (type.startsWith('application/json') || type.startsWith('text/')) &&
    Buffer.byteLength(payload) > 1024 && /\bgzip\b/.test(res.req?.headers['accept-encoding'] || '');
  if (compress) { payload = gzipSync(payload); headers = { 'Content-Encoding':'gzip', ...headers }; }
  res.writeHead(status, {
    'Content-Type': type, 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    'Vary': 'Accept-Encoding',
    ...headers
  });
  res.end(payload);
}
function sortedUnique(values) { return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')); }
function session(req) {
  const token = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith('pv_session='))?.slice(11);
  const s = sessions.get(token);
  if (!s || s.expires < Date.now()) { if (token) sessions.delete(token); return null; }
  const user = db.prepare('SELECT id,username,role FROM users WHERE id=?').get(s.userId);
  return user ? { ...user, token } : null;
}
function cookie(token, maxAge) {
  return 'pv_session=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + (secure ? '; Secure' : '');
}
async function body(req) {
  if (!(req.headers['content-type'] || '').startsWith('application/json')) throw Object.assign(Error('Se requiere JSON.'), { status: 415 });
  let size = 0, chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 20 * 1024 * 1024) throw Object.assign(Error('Solicitud demasiado grande.'), { status: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw Object.assign(Error('JSON inválido.'), { status: 400 }); }
}
function getState() {
  const r = db.prepare('SELECT revision,json FROM app_state WHERE id=1').get();
  return { revision: r.revision, state: JSON.parse(r.json) };
}
function logList(user) {
  const rows = user.role === 'admin'
    ? db.prepare('SELECT l.json,u.username FROM logs l JOIN users u ON u.id=l.user_id ORDER BY l.created DESC').all()
    : db.prepare('SELECT l.json,u.username FROM logs l JOIN users u ON u.id=l.user_id WHERE l.user_id=? ORDER BY l.created DESC').all(user.id);
  return rows.map(r => ({ ...JSON.parse(r.json), username: r.username }));
}
function safeState(s, role) {
  const result = { courses:s.courses, students:s.students, oas:s.oas, materials:s.materials, catalog:s.catalog, school:s.school, year:s.year };
  if (role === 'teacher') result.students = s.students.map(({ id, course, name, support, level, validity }) => ({ id, course, name, support, level, validity }));
  return result;
}
function validState(s) {
  if (!s || typeof s !== 'object' || !s.catalog || typeof s.catalog !== 'object' || typeof s.school !== 'string' || typeof s.year !== 'string') return false;
  return ['courses','students','oas','materials'].every(k => Array.isArray(s[k]) && s[k].length <= 100000 &&
    s[k].every(r => r && typeof r.id === 'string' && r.id.length > 0 && r.id.length <= 200) &&
    new Set(s[k].map(r => r.id)).size === s[k].length);
}
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
    const path = url.pathname, method = req.method, user = session(req);
    if (!['GET','HEAD'].includes(method)) {
      const origin = req.headers.origin;
      if (origin && new URL(origin).host !== req.headers.host) return send(res, 403, { error:'Origen no permitido.' });
      if (req.headers['sec-fetch-site'] === 'cross-site') return send(res, 403, { error:'Origen no permitido.' });
    }
    if (method === 'GET' && path === '/') return send(res, 200, user ? app : loginPage, 'text/html; charset=utf-8');
    if (method === 'POST' && path === '/api/login') {
      const ip = req.socket.remoteAddress || 'local', now = Date.now();
      let a = attempts.get(ip);
      if (!a || a.until < now) { a = { count:0, until:now + 15 * 60 * 1000 }; attempts.set(ip, a); }
      if (a.count >= 15) return send(res, 429, { error:'Demasiados intentos. Intenta más tarde.' });
      const b = await body(req);
      const row = typeof b.username === 'string' ? db.prepare('SELECT * FROM users WHERE username=?').get(b.username.trim()) : null;
      if (!row || typeof b.password !== 'string' || b.password.length > 128 || !verifyPassword(b.password, row.password_hash)) {
        a.count++; return send(res, 401, { error:'Usuario o contraseña incorrectos.' });
      }
      attempts.delete(ip);
      if (user) sessions.delete(user.token);
      const token = randomBytes(32).toString('hex');
      sessions.set(token, { userId:row.id, expires:now + SESSION_MS });
      return send(res, 200, { ok:true, role:row.role }, undefined, { 'Set-Cookie':cookie(token, SESSION_MS / 1000) });
    }
    if (!user) return send(res, 401, { error:'Inicia sesión.' });
    if (method === 'POST' && path === '/api/logout') {
      sessions.delete(user.token); return send(res, 200, { ok:true }, undefined, { 'Set-Cookie':cookie('', 0) });
    }
    if (method === 'GET' && path === '/api/bootstrap') {
      const { state, revision } = getState();
      const admin = user.role === 'admin';
      const visible = safeState(state, user.role), source = admin && baseline ? baseline : visible;
      return send(res, 200, {
        user:{ id:user.id, username:user.username, role:user.role }, revision, state:{ ...visible, logs:logList(user) },
        levels:[...new Set(source.courses.map(c => c.level))],
        subjects:sortedUnique([...source.oas, ...source.materials].map(x => x.subject)),
        hasOriginal:admin && existsSync(originalPath)
      });
    }
    if (method === 'POST' && path === '/api/logs') {
      const b = await body(req);
      if (!b || !/^\d{4}-\d{2}-\d{2}$/.test(b.date || '') || typeof b.course !== 'string' || typeof b.oa !== 'string')
        return send(res, 400, { error:'Registro inválido.' });
      const record = Object.fromEntries(['date','course','subject','oa','materials','other','adjust','notes'].map(k => [k, k === 'other' ? Boolean(b[k]) : String(b[k] || '').slice(0, 12000)]));
      const id = randomUUID(); record.id = id; record.username = user.username;
      db.prepare('INSERT INTO logs VALUES (?,?,?,?)').run(id, user.id, new Date().toISOString(), JSON.stringify(record));
      return send(res, 201, record);
    }
    if (user.role !== 'admin') return send(res, 403, { error:'Acceso reservado a administración.' });
    if (method === 'PUT' && path === '/api/state') {
      const b = await body(req);
      if (!validState(b.state) || !Number.isInteger(b.revision)) return send(res, 400, { error:'Datos inválidos.' });
      const current = db.prepare('SELECT revision FROM app_state WHERE id=1').get().revision;
      if (b.revision !== current) return send(res, 409, { error:'Hay cambios de otra sesión. Recarga antes de guardar.' });
      const s = safeState(b.state, 'admin');
      const result = db.prepare('UPDATE app_state SET json=?, revision=revision+1 WHERE id=1 AND revision=?').run(JSON.stringify(s), current);
      if (!result.changes) return send(res, 409, { error:'Conflicto de cambios. Recarga la página.' });
      return send(res, 200, { revision:current + 1 });
    }
    if (method === 'GET' && path === '/api/users')
      return send(res, 200, db.prepare("SELECT id,username,role FROM users ORDER BY role, username").all());
    if (method === 'POST' && path === '/api/users') {
      const b = await body(req), error = validateCredentials(b.username, b.password);
      if (error) return send(res, 400, { error });
      const role = b.role === undefined ? 'teacher' : b.role;
      if (!['admin','teacher'].includes(role)) return send(res, 400, { error:'Perfil inválido.' });
      try {
        const r = db.prepare('INSERT INTO users(username,password_hash,role) VALUES (?,?,?)').run(b.username, hashPassword(b.password), role);
        return send(res, 201, { id:Number(r.lastInsertRowid), username:b.username, role });
      } catch { return send(res, 409, { error:'Ese usuario ya existe.' }); }
    }
    const reset = path.match(/^\/api\/users\/(\d+)\/password$/);
    if (method === 'POST' && reset) {
      const b = await body(req), error = validateCredentials('docente', b.password);
      if (error) return send(res, 400, { error });
      const r = db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(b.password), Number(reset[1]));
      if (!r.changes) return send(res, 404, { error:'Usuario inexistente.' });
      for (const [token, s] of sessions) if (s.userId === Number(reset[1])) sessions.delete(token);
      return send(res, 200, { ok:true });
    }
    if (method === 'GET' && path === '/api/export-base')
      return send(res, 200, { seed:baseline || safeState(getState().state, 'admin'), originalRows });
    if (method === 'GET' && path === '/api/original' && existsSync(originalPath))
      return send(res, 200, readFileSync(originalPath), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    return send(res, 404, { error:'Ruta no encontrada.' });
  } catch (e) {
    if (!res.headersSent) send(res, e.status || 500, { error:e.status ? e.message : 'No se pudo completar la operación.' });
  }
});
const port = Number(process.env.PORT || 3000), host = process.env.HOST || '127.0.0.1';
server.listen(port, host, () => console.log('Profesor Volante en http://' + host + ':' + port));
setInterval(() => {
  const now = Date.now();
  for (const [k,v] of sessions) if (v.expires < now) sessions.delete(k);
  for (const [k,v] of attempts) if (v.until < now) attempts.delete(k);
}, 60000).unref();
