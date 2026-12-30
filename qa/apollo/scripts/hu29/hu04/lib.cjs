const crypto=require('crypto'),b=require('../../base/hu29_hu04.json'),req=require('module').createRequire('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/package.json'),{Client}=req('pg')
const API='http://127.0.0.1:3297/api',db=new Client({connectionString:b.admin});let con
const sql=async(q,p)=>{con??=db.connect();await con;return (await db.query(q,p)).rows}
const pide=async(k,u,m='GET',c)=>{const r=await fetch(API+u,{method:m,headers:{...(c?{'content-type':'application/json'}:{}),...(k?{cookie:k}:{})},body:c&&JSON.stringify(c)});const t=Buffer.from(await r.arrayBuffer());let j;try{j=JSON.parse(t)}catch{j=null}return{s:r.status,j,b:t,h:r.headers}}
const sesion=async(u,sub)=>{const r=await fetch(API+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({usuario:u,password:b.clave,...(sub?{subdominio:sub}:{})})});if(r.status!==200)throw new Error('login '+u+' '+r.status);return r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')}
const E={A:b.ids.empresaA,B:b.ids.empresaB,C:'04040000-0000-4000-8000-000000000003',D:'04040000-0000-4000-8000-000000000004'}
const consumo=async(k,mes)=>{const r=await pide(k,'/consumo/empresas?mes='+mes);if(r.s!==200)throw new Error(r.s+' '+JSON.stringify(r.j));return r.j}
const de=(j,e)=>j.empresas.find(x=>x.empresaId===E[e])
module.exports={b,sql,pide,sesion,E,consumo,de,req,cerrar:()=>con&&db.end(),uuid:()=>crypto.randomUUID()}
