// QA HU-25 · crea base nueva, siembra datos antiguos antes de la migración HU-25 y sube archivos al S3 local.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),cp=require('child_process');
const raiz=path.resolve(__dirname,'../../../..'), api=path.join(raiz,'apps/api');
const req=require('module').createRequire(path.join(api,'package.json'));
const env=fs.readFileSync(path.join(api,'.env'),'utf8');
const url=new URL(env.match(/^DATABASE_URL="?([^"\r\n]+)/m)[1]); const MIG=process.argv[2]==='mig', B3=MIG?null:require('../base/hu25_r5.json'), DB=MIG?'apollo_hu25_r5_mig':B3.db; url.pathname='/'+DB;
const run=(c,a,o={})=>cp.execFileSync(c,a,{encoding:'utf8',...o});
const psql=(sql,db=DB)=>run('docker',['exec','-i','apollo-qa-db','psql','-U','apollo','-d',db,'-v','ON_ERROR_STOP=1','-At'],{input:sql});
const id=n=>`25250000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const q=s=>"'"+String(s).replace(/'/g,"''")+"'"; const j=o=>q(JSON.stringify(o))+'::jsonb';
const pass=MIG?crypto.randomBytes(12).toString('hex'):B3.clave;
const hash=req('bcryptjs').hashSync(pass,10);
if(MIG){
psql(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE);`,'postgres'); psql(`CREATE DATABASE ${DB};`,'postgres');
// migraciones previas a HU-25
const tmp=path.join(api,'prisma-qa-tmp'); fs.rmSync(tmp,{recursive:true,force:true}); fs.mkdirSync(tmp+'/migrations',{recursive:true});
fs.copyFileSync(api+'/prisma/schema.prisma',tmp+'/schema.prisma');
for(const m of fs.readdirSync(api+'/prisma/migrations')) if(m<'20261215150000'||m.endsWith('.toml')) fs.cpSync(api+'/prisma/migrations/'+m,tmp+'/migrations/'+m,{recursive:true});
var prisma=(extra)=>run(process.execPath,[req.resolve('prisma/build/index.js'),'migrate','deploy',...extra],{cwd:api,env:{...process.env,DATABASE_URL:url.href}});
fs.writeFileSync(api+'/prisma-qa-tmp.config.ts',`import { defineConfig } from 'prisma/config';\nexport default defineConfig({schema:'prisma-qa-tmp/schema.prisma',migrations:{path:'prisma-qa-tmp/migrations'},datasource:{url:process.env.DATABASE_URL!}});\n`);
try{ console.log(prisma(['--config','prisma-qa-tmp.config.ts']).split('\n').slice(-4).join('\n')); } finally { fs.rmSync(tmp,{recursive:true,force:true}); fs.rmSync(api+'/prisma-qa-tmp.config.ts'); }
}
const A=id(1),B=id(2); const U={admin:id(101),sup1:id(102),sup2:id(103),trab:id(104),adminB:id(105)};
let s=`INSERT INTO empresas (id,razon_social,ruc,subdominio,limite_creditos_ia,actualizado_en) VALUES (${q(A)},'QA HU25 Empresa A SAC','20252500001','qa-hu25-a',10000000,now()),(${q(B)},'QA HU25 Empresa B SAC','20252500002','qa-hu25-b',10000000,now());\n`;
for(const [k,emp,rol,nom] of [['admin',A,'ADMINISTRADOR_EMPRESA','Admin A'],['sup1',A,'SUPERVISOR','Supervisor A1'],['sup2',A,'SUPERVISOR','Supervisor A2'],['trab',A,'TRABAJADOR','Trabajador A'],['adminB',B,'ADMINISTRADOR_EMPRESA','Admin B']])
 s+=`INSERT INTO usuarios (id,empresa_id,nombres,apellidos,email,password_hash,rol,debe_cambiar_password,usuario) VALUES (${q(U[k])},${q(emp)},${q(nom)},'QA HU25','${k.toLowerCase()}@qa-hu25.test',${q(hash)},'${rol}',false,'hu25.${k.toLowerCase()}');\n`;
const curso=(n,emp,autor,t,estado)=>s+=`INSERT INTO capacitaciones (id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos,estado) VALUES (${q(id(n))},${q(emp)},${q(autor)},${q(t)},'Curso QA','Seguridad',30,3,'${estado}');\n`;
curso(201,A,U.sup1,'QA HU25 Trabajo en altura','DRAFT'); curso(202,A,U.sup2,'QA HU25 Curso de A2','DRAFT'); curso(203,A,U.sup1,'QA HU25 En revision','IN_REVIEW'); curso(204,B,U.adminB,'QA HU25 Curso B','DRAFT'); curso(206,A,U.sup1,'QA HU25 Publicada','PUBLISHED');
const segmentos=Array.from({length:12},(_,i)=>({inicioSeg:i*10,finSeg:i*10+10,texto:`Frase ${i+1} (segundo ${i*10} a ${i*10+10}): revisa el arnés y el punto de anclaje número ${i+1}.`}));
const prefijo=n=>`empresas/${A}/capacitaciones/${id(201)}/render/${id(n)}/qa/`;
const lqip='data:image/webp;base64,'+(()=>{const f=path.join(__dirname,'lqip.webp');run('ffmpeg',['-y','-loglevel','error','-f','lavfi','-i','color=c=0x1a5fd0:s=16x9','-frames:v','1',f]);return fs.readFileSync(f).toString('base64')})();
const render=(n,pags)=>({version:1,prefijo:prefijo(n),paginas:pags,anchos:[480,1280,2560],hojas:Array.from({length:pags},()=>({ancho:1280,alto:720,lqip}))});
const mat=(n,cur,emp,autor,nombre,ext,extra={})=>s+=`INSERT INTO materiales_capacitacion (empresa_id,id,capacitacion_id,creado_por_id,cliente_id,nombre,extension,bytes,hashes,clave_s3,estado,metadatos,render_estado,render,transcripcion,actualizado_en) VALUES ((select empresa_id from capacitaciones where id=${q(id(cur))}),${q(id(n))},${q(id(cur))},${q(autor)},gen_random_uuid(),${q(nombre)},'${ext}',1000,'["AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="]',${q(`empresas/${emp}/capacitaciones/${id(cur)}/${id(n)}.${ext}`)},'LISTO',${j(ext==='mp4'?{duracionSegundos:120}:{paginas:extra.render.paginas})},'${extra.render?'LISTO':'NO_APLICA'}',${extra.render?j(extra.render):'NULL'},${extra.tr?j(extra.tr):'NULL'},now());\n`;
mat(301,201,A,U.sup1,'Altura.mp4','mp4',{tr:segmentos}); mat(303,201,A,U.sup1,'Manual arnés.pdf','pdf',{render:render(303,5)}); mat(304,201,A,U.sup1,'Manual anclajes.pdf','pdf',{render:render(304,3)});
mat(321,203,A,U.sup1,'Rev.mp4','mp4',{tr:segmentos}); mat(341,204,B,U.adminB,'B.mp4','mp4',{tr:segmentos}); mat(361,206,A,U.sup1,'Pub.mp4','mp4',{tr:segmentos});
const cap=(n,cur,m,autor,tipo,t,o,cont)=>s+=`INSERT INTO capsulas (empresa_id,id,capacitacion_id,material_id,creado_por_id,tipo,titulo,orden,contenido,actualizado_en) VALUES ((select empresa_id from capacitaciones where id=${q(id(cur))}),${q(id(n))},${q(id(cur))},${q(id(m))},${q(autor)},'${tipo}',${q(t)},${o},${j(cont)},now());\n`;
cap(501,201,301,U.sup1,'VIDEO','Inspección del arnés',1,{inicioSeg:0,finSeg:60}); cap(502,201,301,U.sup1,'VIDEO','Anclaje seguro',2,{inicioSeg:60,finSeg:120});
cap(503,201,303,U.sup1,'DIAPOSITIVAS','Manual del arnés',3,{desde:1,hasta:5}); cap(504,201,304,U.sup1,'DIAPOSITIVAS','Manual de anclajes',4,{desde:1,hasta:3});
cap(521,203,321,U.sup1,'VIDEO','Video rev',1,{inicioSeg:0,finSeg:120}); cap(541,204,341,U.adminB,'VIDEO','Video B',1,{inicioSeg:0,finSeg:120}); cap(561,206,361,U.sup1,'VIDEO','Video pub',1,{inicioSeg:0,finSeg:120});
const ops=[{id:'a',texto:'Revisar costuras y hebillas',correcta:true},{id:'b',texto:'Usarlo sin revisar',correcta:false},{id:'c',texto:'Guardarlo mojado',correcta:false}];
const preg=(n,cur,capn,autor,origen,en,seg,orden,fuente)=>`INSERT INTO preguntas (empresa_id,id,capacitacion_id,capsula_id,creado_por_id,tipo,origen,enunciado,opciones,explicacion,segundo,orden,actualizado_en${fuente?',fuente':''}) VALUES ((select empresa_id from capacitaciones where id=${q(id(cur))}),${q(id(n))},${q(id(cur))},${capn?q(id(capn)):'NULL'},${q(autor)},'OPCION_UNICA','${origen}',${q(en)},${j(ops)},${q('Porque lo indica el material ('+n+').')},${seg??'NULL'},${orden},now()${fuente?','+j(fuente):''});\n`;
fs.writeFileSync(path.join(__dirname,'seed_base.sql'),s); psql(s);
// preguntas IA anteriores a HU-25 (para el relleno de la migración)
psql(preg(608,201,501,U.sup1,'IA','Antigua de video: ¿qué se revisa primero?',30,7)+preg(604,201,503,U.sup1,'IA','Antigua de diapositivas: ¿qué dice el manual?',null,4));
if(MIG)console.log(prisma([]).split('\n').slice(-12).join('\n'));
else for(const f of psql(`select id||'|'||fuente::text from preguntas where fuente is not null`,'apollo_hu25_r5_mig').trim().split('\n')){const [i,...r]=f.split('|');psql(`update preguntas set fuente=${q(r.join('|'))}::jsonb where id=${q(i)} and id in (${q(id(604))},${q(id(608))})`)}
let p='';
p+=preg(601,201,501,U.sup1,'IA','¿Qué se revisa antes de usar el arnés?',48,1,{tipo:'VIDEO',materialId:id(301),inicioSeg:10,finSeg:20,texto:segmentos[1].texto});
p+=preg(602,201,502,U.sup1,'IA','¿Dónde se fija el anclaje?',100,2,{tipo:'VIDEO',materialId:id(301),inicioSeg:70,finSeg:80,texto:segmentos[7].texto});
p+=preg(603,201,503,U.sup1,'IA','¿Qué muestra la diapositiva sobre las hebillas?',null,3,{tipo:'DIAPOSITIVA',materialId:id(303),numero:2});
p+=preg(605,201,null,U.sup1,'MANUAL','Manual: ¿cuándo se desecha un arnés?',null,5);
p+=preg(606,201,null,U.sup1,'IA','IA por tema: ¿qué es trabajo en altura?',null,6);
p+=preg(607,201,502,U.sup1,'IA','IA sin momento: ¿qué hacer ante una caída?',null,8,{tipo:'VIDEO',materialId:id(301),inicioSeg:90,finSeg:110,texto:segmentos[9].texto});
p+=preg(621,203,521,U.sup1,'IA','En revisión: ¿pregunta?',20,1,{tipo:'VIDEO',materialId:id(321),inicioSeg:10,finSeg:20});
p+=preg(641,204,541,U.adminB,'IA','Empresa B: ¿pregunta privada?',20,1,{tipo:'VIDEO',materialId:id(341),inicioSeg:10,finSeg:20});
p+=preg(661,206,561,U.sup1,'IA','Publicada: ¿pregunta?',20,1,{tipo:'VIDEO',materialId:id(361),inicioSeg:10,finSeg:20});
fs.writeFileSync(path.join(__dirname,'seed_preguntas.sql'),p); psql(p);
console.log('relleno:',psql(`select enunciado,fuente::text from preguntas where id in (${q(id(608))},${q(id(604))})`));
if(MIG){console.log('migraciones:',psql('select count(*) from _prisma_migrations where finished_at is not null').trim());process.exit(0)}
// S3
(async()=>{const {S3Client,CreateBucketCommand,PutObjectCommand,HeadBucketCommand}=req('@aws-sdk/client-s3');
const c=JSON.parse(fs.readFileSync(path.join(__dirname,'../hu20-s3/s3.json'))).identities[0].credentials[0];
const s3=new S3Client({region:'us-east-1',endpoint:'http://127.0.0.1:4566',forcePathStyle:true,credentials:{accessKeyId:c.accessKey,secretAccessKey:c.secretKey}});
const Bucket='apollo-qa-hu25-r5'; try{await s3.send(new HeadBucketCommand({Bucket}))}catch{await s3.send(new CreateBucketCommand({Bucket}))}
const mp4=path.join(__dirname,'v.mp4'); run('ffmpeg',['-y','-loglevel','error','-f','lavfi','-i','testsrc=s=640x360:r=10:d=120','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',mp4]);
for(const [emp,cur,m] of [[A,201,301],[A,203,321],[B,204,341],[A,206,361]]) await s3.send(new PutObjectCommand({Bucket,Key:`empresas/${emp}/capacitaciones/${id(cur)}/${id(m)}.mp4`,Body:fs.readFileSync(mp4),ContentType:'video/mp4'}));
for(const [m,n,nom] of [[303,5,'ARNES'],[304,3,'ANCLAJES']]){ for(let i=1;i<=n;i++){const f=path.join(__dirname,'h.webp'); run('ffmpeg',['-y','-loglevel','error','-f','lavfi','-i',`color=c=${m===303?'0x0b3d91':'0x8a3b12'}:s=1280x720`,'-vf',`drawtext=fontfile=C\\\\:/Windows/Fonts/arialbd.ttf:text='${nom} - diapositiva ${i}':fontcolor=white:fontsize=72:x=(w-tw)/2:y=(h-th)/2`,'-frames:v','1',f]); for(const w of [480,1280,2560]) await s3.send(new PutObjectCommand({Bucket,Key:`${prefijo(m)}${i}-${w}.webp`,Body:fs.readFileSync(f),ContentType:'image/webp'}));}
 await s3.send(new PutObjectCommand({Bucket,Key:prefijo(m)+'texto.json',Body:JSON.stringify({paginas:Array.from({length:n},(_,i)=>`${nom} página ${i+1}: las hebillas se revisan antes de cada uso.`)}),ContentType:'application/json'}));}
console.log('S3 listo');})();
