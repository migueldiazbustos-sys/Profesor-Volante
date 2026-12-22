import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { openDatabase, hashPassword, validateCredentials } from '../src/db.js';

async function hiddenPrompt(label) {
  if (!stdin.isTTY) throw Error('Usa una terminal interactiva o define ADMIN_PASSWORD.');
  stdout.write(label); stdin.setRawMode(true); stdin.resume();
  return new Promise((resolve, reject) => {
    let value = '';
    function onData(buf) {
      const s = buf.toString();
      if (s === '\u0003') { cleanup(); reject(Error('Cancelado')); return; }
      if (s.includes('\r') || s.includes('\n')) { cleanup(); resolve(value); return; }
      if (s === '\u007f' || s === '\b') value = value.slice(0, -1);
      else value += s;
    }
    function cleanup() { stdin.off('data', onData); stdin.setRawMode(false); stdin.pause(); stdout.write('\n'); }
    stdin.on('data', onData);
  });
}
let username = process.env.ADMIN_USERNAME, password = process.env.ADMIN_PASSWORD;
if (!username) {
  const rl = createInterface({ input: stdin, output: stdout });
  username = (await rl.question('Usuario administrador: ')).trim(); rl.close();
}
if (!password) password = await hiddenPrompt('Contraseña (no se mostrará): ');
const error = validateCredentials(username, password);
if (error) { console.error(error); process.exit(1); }
const db = openDatabase();
try {
  db.prepare("INSERT INTO users(username,password_hash,role) VALUES (?,?,'admin')").run(username, hashPassword(password));
  console.log('Administrador creado. Inicia la aplicación con npm start.');
} catch { console.error('Ese usuario ya existe.'); process.exitCode = 1; }
finally { db.close(); }
