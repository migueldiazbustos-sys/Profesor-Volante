import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';

test('cuentas, permisos, persistencia y bitácoras separadas', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pv-test-'));
  const port = await new Promise(resolve => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => {const p=s.address().port;s.close(()=>resolve(p))}); });
  const env = { ...process.env, DATA_DIR:join(dir,'data'), PRIVATE_DIR:join(dir,'private'), PORT:String(port), HOST:'127.0.0.1', ADMIN_USERNAME:'admin_test', ADMIN_PASSWORD:'prueba123' };
  const setup = spawnSync(process.execPath, ['scripts/setup.js'], {cwd:process.cwd(), env, encoding:'utf8'});
  assert.equal(setup.status, 0, setup.stderr);
  const server = spawn(process.execPath, ['src/server.js'], {cwd:process.cwd(),env,stdio:['ignore','pipe','pipe']});
  let stderr='';server.stderr.on('data', d => stderr+=d);
  const base='http://127.0.0.1:'+port;
  async function call(path, method='GET', data, cookie) {
    const r=await fetch(base+path,{method,headers:{...(data===undefined?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{})},body:data===undefined?undefined:JSON.stringify(data)});
    return {status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],data:await r.json()};
  }
  try {
    let up=false;for(let i=0;i<80;i++){try{const r=await fetch(base);if(r.ok){up=true;break}}catch{}await sleep(100)}
    assert.ok(up,stderr);
    assert.equal((await call('/api/bootstrap')).status,401);
    assert.equal((await call('/api/login','POST',{username:'admin_test',password:'incorrecta'})).status,401);
    const admin=await call('/api/login','POST',{username:'admin_test',password:'prueba123'});assert.equal(admin.status,200);
    const a=admin.cookie;assert.ok(a);
    const teacher=await call('/api/users','POST',{username:'profe_test',password:'clave123'},a);assert.equal(teacher.status,201);
    const teacher2=await call('/api/users','POST',{username:'profe_dos',password:'clave456'},a);assert.equal(teacher2.status,201);
    const t=(await call('/api/login','POST',{username:'profe_test',password:'clave123'})).cookie;
    const t2=(await call('/api/login','POST',{username:'profe_dos',password:'clave456'})).cookie;
    const boot=await call('/api/bootstrap','GET',undefined,t);assert.equal(boot.data.user.role,'teacher');
    assert.equal(boot.data.hasOriginal,false);assert.equal(boot.data.seed,undefined);assert.deepEqual(boot.data.levels,['2M']);assert.deepEqual(boot.data.subjects,['Matematicas']);
    assert.equal((await call('/api/export-base','GET',undefined,t)).status,403);assert.equal(boot.data.state.students[0].type,undefined);
    assert.equal((await call('/api/users','GET',undefined,t)).status,403);
    assert.equal((await call('/api/users','POST',{username:'colado',password:'clave999',role:'admin'},t)).status,403);
    assert.equal((await call('/api/original','GET',undefined,t)).status,403);
    assert.equal((await call('/api/state','PUT',{revision:1,state:boot.data.state},t)).status,403);
    assert.equal((await call('/api/logs','POST',{date:'2027-03-04',course:'2° medio C',oa:'MA2M OA 08',notes:'Prueba'},t)).status,201);
    assert.equal((await call('/api/bootstrap','GET',undefined,t)).data.state.logs.length,1);
    assert.equal((await call('/api/bootstrap','GET',undefined,t2)).data.state.logs.length,0);
    const ab=(await call('/api/bootstrap','GET',undefined,a)).data;
    assert.equal((await call('/api/users','POST',{username:'jefe_utp',password:'clave789',role:'otro'},a)).status,400);
    const admin2=await call('/api/users','POST',{username:'admin_dos',password:'clave789',role:'admin'},a);assert.equal(admin2.status,201);assert.equal(admin2.data.role,'admin');
    const a2=(await call('/api/login','POST',{username:'admin_dos',password:'clave789'})).cookie;assert.equal((await call('/api/bootstrap','GET',undefined,a2)).data.user.role,'admin');
    assert.equal((await call('/api/users','GET',undefined,a)).data.length,4);
    assert.equal((await call('/api/logs','POST',{date:'2027-03-05',course:'2° medio C',oa:'MA2M OA 08'},a)).status,201);
    const eb=await call('/api/export-base','GET',undefined,a);assert.equal(eb.status,200);assert.equal(eb.data.seed.courses.length,1);assert.deepEqual(eb.data.originalRows,{});
    const gz=await fetch(base+'/api/bootstrap',{headers:{Cookie:a,'Accept-Encoding':'gzip'}});assert.equal(gz.headers.get('content-encoding'),'gzip');assert.equal((await gz.json()).user.role,'admin');
    assert.equal(ab.state.logs[0].username,'profe_test');
    ab.state.school='Colegio actualizado';
    assert.equal((await call('/api/state','PUT',{revision:ab.revision,state:ab.state},a)).status,200);
    assert.equal((await call('/api/state','PUT',{revision:ab.revision,state:ab.state},a)).status,409);
    assert.equal((await call('/api/bootstrap','GET',undefined,t)).data.state.school,'Colegio actualizado');
    assert.equal((await call('/api/users/'+teacher.data.id+'/password','POST',{password:'nueva123'},a)).status,200);
    assert.equal((await call('/api/bootstrap','GET',undefined,t)).status,401);
    assert.equal((await call('/api/login','POST',{username:'profe_test',password:'nueva123'})).status,200);
    assert.equal((await call('/api/logout','POST',{},a)).status,200);
    assert.equal((await call('/api/bootstrap','GET',undefined,a)).status,401);
  } finally {server.kill();await new Promise(r=>server.once('exit',r));rmSync(dir,{recursive:true,force:true})}
});
