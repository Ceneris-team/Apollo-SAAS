// QA APO-516 R2: carga los datos ficticios de HU-18 y HU-19 en una copia de la base común. Uso: node preparar.cjs a|b|c
const fs=require('fs'),path=require('path'),crypto=require('crypto'),R=path.resolve(__dirname,'../../../..'),k=process.argv[2],T=`${R}/qa/apollo/_local/apo516_r2/${k}`,b=require(`${R}/qa/apollo/_local/base/apo516_r2_${k}.json`),{Client}=require('module').createRequire(R+'/apps/api/package.json')('pg')
;(async()=>{fs.mkdirSync(T,{recursive:true});const c=new Client({connectionString:b.admin});await c.connect()
 for(const f of ['preparar_hu18_r2_fixture.sql','preparar_hu18_r4_fixture.sql','preparar_hu19_r2_fixture.sql'])await c.query(fs.readFileSync(`${R}/qa/apollo/_local/apo516_r2/repo/${f}`,'utf8').replaceAll(':su',"'super.qa'").replace(/^\\.*$/gm,''))
 // PPT sin contar también en el curso de la pantalla (208), para ver el aviso del modal.
 await c.query(`insert into materiales_capacitacion(empresa_id,id,capacitacion_id,creado_por_id,cliente_id,nombre,extension,bytes,hashes,clave_s3,estado,metadatos,render_estado,actualizado_en)
  select empresa_id,'19190000-0000-4000-8000-000000000384',capacitacion_id,creado_por_id,gen_random_uuid(),'Charla antigua.ppt','ppt',1000,hashes,'qa-hu19/384.ppt','LISTO','{}','ERROR',now() from materiales_capacitacion where id='19190000-0000-4000-8000-000000000383'`)
 // Los materiales sembrados no tienen archivo real: que el conversor no los tome.
 await c.query("update materiales_capacitacion set render_estado='ERROR' where clave_s3 like 'qa-hu19/%'")
 const n=(await c.query("select count(*)::int n from materiales_capacitacion")).rows[0].n;await c.end()
 fs.writeFileSync(`${T}/apo516.json`,JSON.stringify({run:b.run,admin:b.admin,jwt:crypto.randomBytes(32).toString('hex'),db:new URL(b.admin).pathname.slice(1)}))
 fs.writeFileSync(`${T}/.env.qa.ui`,`QA_UI_USUARIO="super.qa"\nQA_UI_PASSWORD="${b.clave}"\n`);console.log(k,'listo ·',n,'materiales')})().catch(e=>{console.error(e.message);process.exit(1)})
