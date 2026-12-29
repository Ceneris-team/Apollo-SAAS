// QA HT-21 (APO-413): copia de la base original (base.cjs copiar ht21_r1) → secretos.json e ids.json para los scripts
const fs=require('fs'),j=JSON.parse(fs.readFileSync(__dirname+'/../base/ht21_r1.json')),{Client}=require('module').createRequire('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/package.json')('pg')
;(async()=>{const c=new Client({connectionString:j.admin});await c.connect();const u=Object.fromEntries((await c.query('select usuario,id from usuarios')).rows.map(r=>[r.usuario,r.id]))
const alias={'admin.a':j.usuarios.A.admin,'sup.a':j.usuarios.A.supervisor,'trab.a':j.usuarios.A.trabajador,'admin.b':j.usuarios.B.admin,'sup.b':j.usuarios.B.supervisor,'trab.b':j.usuarios.B.trabajador,'super.qa':'super.qa'}
fs.writeFileSync(__dirname+'/secretos.json',JSON.stringify({admin:j.admin,run:j.run,rol:j.clave,usuario:j.clave}))
fs.writeFileSync(__dirname+'/ids.json',JSON.stringify({A:j.ids.empresaA,B:j.ids.empresaB,alias,U:Object.fromEntries(Object.entries(alias).map(([k,v])=>[k,u[v]]))},null,1))
console.log('usuarios',Object.keys(alias).length,'· columnas de celular:',(await c.query("select string_agg(column_name,', ') x from information_schema.columns where table_name='imagenes_banco' and column_name like '%movil'")).rows[0].x);await c.end()})()
