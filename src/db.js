import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const privateDir = resolve(process.env.PRIVATE_DIR || join(root, 'private'));
export const dataDir = resolve(process.env.DATA_DIR || join(root, 'data'));
export function readPrivate(name, fallback = null) {
  const path = join(privateDir, name);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback;
}
export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}
export function verifyPassword(password, stored) {
  try {
    const [salt, hex] = stored.split(':');
    const expected = Buffer.from(hex, 'hex');
    const actual = scryptSync(password, salt, 64);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch { return false; }
}
export function openDatabase() {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dataDir, 'profesor.sqlite'));
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','teacher'))
    );
    CREATE TABLE IF NOT EXISTS app_state (
      id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, json TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS logs (
      id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
      created TEXT NOT NULL, json TEXT NOT NULL
    );
  `);
  if (!db.prepare('SELECT id FROM app_state WHERE id=1').get()) {
    const seed = readPrivate('seed.json', null) || JSON.parse(readFileSync(join(root, 'src/demo-seed.json'), 'utf8'));
    const levels = [...new Set(seed.courses.map(c => c.level))];
    const catalog = {};
    for (const level of levels) catalog[level] = [...new Set([...seed.oas, ...seed.materials].filter(x => x.level === level).map(x => x.subject).filter(Boolean))].sort();
    const state = { ...seed, school: seed.courses[0]?.school || 'Colegio piloto', year: seed.courses.some(c => c.year === '2027') ? '2027' : seed.courses[0]?.year || '2027', catalog };
    db.prepare('INSERT INTO app_state VALUES (1, 1, ?)').run(JSON.stringify(state));
  }
  return db;
}
export function validateCredentials(username, password) {
  if (typeof username !== 'string' || !/^[a-zA-Z0-9_.-]{3,64}$/.test(username)) return 'El usuario debe tener 3 a 64 letras, números, puntos, guiones o guiones bajos.';
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) return 'La contraseña debe tener entre 6 y 128 caracteres.';
  return null;
}
