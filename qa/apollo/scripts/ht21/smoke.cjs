// QA HT-21 · smoke: base, API, web y sesiones
const q=require('./hu31.cjs'),{execSync}=require('child_process');(async()=>{const m=(await q.sql('select count(*)::int n, max(migration_name) u from _prisma_migrations where finished_at is not null'));const f=(m.rows??m)[0];console.log('base: migraciones aplicadas',f.n,'· última',f.u)
for(const [n,u] of [['API (ruta protegida sin sesión, se espera 401)','http://localhost:3121/api/imagenes-banco'],['web','http://localhost:5321/login']]){const r=await fetch(u);console.log(n,r.status)}
for(const u of ['admin.a','sup.a','trab.a','admin.b','sup.b','trab.b']){await q.sesion(u);console.log('inicio de sesión',u,'correcto')}process.exit()})().catch(e=>{console.log('FALLA',e.message);process.exit(1)})
