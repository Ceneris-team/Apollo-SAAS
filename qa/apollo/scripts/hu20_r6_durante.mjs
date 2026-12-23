// QA HU-20 R6 · CP-997: el visor durante el reproceso y tras un reproceso fallido.
import { readFileSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
const P=readFileSync('.env.qa.ui','utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1], api='http://127.0.0.1:3120/api', id=n=>`20200000-0000-4000-8000-${String(n).padStart(12,'0')}`, R=[];
const ck=async(u,s)=>(await fetch(api+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usuario:u,password:P,subdominio:s})})).headers.getSetCookie().map(c=>c.split(';')[0]).join('; ');
const a=await ck('hu20.sup1.a','qa-hu20-a'), b=await ck('hu20.admin.b','qa-hu20-b'); const g=async(c,p)=>(await fetch(api+p,{headers:{Cookie:c}})).json();
for(let i=0;i<8;i++){const f={s:i*6}; for(const [k,c,cu,ca,m] of [['307',a,201,508,307],['341 (falla)',b,204,541,341]]){const d=await g(c,`/capacitaciones/${id(cu)}/capsulas/${id(ca)}/diapositivas`), l=(await g(c,`/capacitaciones/${id(cu)}/materiales`)).materiales.find(x=>x.id===id(m)); f[k]=`visor ${d.estado} · ${d.diapositivas?.length} diap. · anchos ${JSON.stringify(d.anchos)} | material ${l.renderEstado} ${l.renderMotivo??''}`} R.push(f);console.log(JSON.stringify(f));await new Promise(r=>setTimeout(r,6000))}
writeFileSync(join(process.argv[2],'cp997-durante.json'),JSON.stringify(R,null,2));
