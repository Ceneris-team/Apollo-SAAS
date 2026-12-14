import { readFileSync } from 'node:fs';
const env = Object.fromEntries(readFileSync('.env.qa.ui','utf8').split(/\r?\n/).filter(l=>/^[A-Z_]+=/.test(l)).map(l=>{const [k,...v]=l.split('=');return [k,v.join('=').replace(/^"|"$/g,'')]}));
const base='http://127.0.0.1:3000/api';
const r=await fetch(`${base}/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usuario:'hu19.sup1.a',password:env.QA_UI_PASSWORD,subdominio:'qa-hu19-a'})});
const ck=r.headers.getSetCookie().map(c=>c.split(';')[0]).filter(c=>c.startsWith('apollo_')).join('; ');
const C='19190000-0000-4000-8000-000000000201';
for (const [n,body] of [['JUEGO sin contenido',{tipo:'JUEGO',titulo:'Juego QA R3'}],['JUEGO con contenido {}',{tipo:'JUEGO',titulo:'Juego QA R3b',contenido:{}}]]) {
  const x=await fetch(`${base}/capacitaciones/${C}/capsulas`,{method:'POST',headers:{'Content-Type':'application/json',Cookie:ck},body:JSON.stringify(body)});
  console.log(n,'→',x.status,(await x.text()).slice(0,200));
}
const g=await fetch(`${base}/capacitaciones/${C}/revision`,{headers:{Cookie:ck}});
const gj=await g.json(); console.log('GET revision →',g.status,'pendientes:',JSON.stringify(gj.pendientes??gj.faltantes??Object.keys(gj)).slice(0,400));
const e=await fetch(`${base}/capacitaciones/${C}/revision/enviar`,{method:'POST',headers:{'Content-Type':'application/json',Cookie:ck},body:'{}'});
console.log('POST enviar →',e.status,(await e.text()).slice(0,300));
const r2=await fetch(`${base}/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usuario:'hu19.admin.a',password:env.QA_UI_PASSWORD,subdominio:'qa-hu19-a'})});
const ck2=r2.headers.getSetCookie().map(c=>c.split(';')[0]).filter(c=>c.startsWith('apollo_')).join('; ');
const p=await fetch(`${base}/capacitaciones/${C}/revision/publicar`,{method:'POST',headers:{'Content-Type':'application/json',Cookie:ck2},body:'{}'});
console.log('POST publicar (admin) →',p.status,(await p.text()).slice(0,400));
