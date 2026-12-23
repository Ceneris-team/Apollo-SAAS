// QA HU-20 R6 · CP-215 repetido: enlace directo sin caché en 4G lento, alternando enlace normal y «?consulta=1», con cascada de red.
import { readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH); const out=process.argv[2];
const PASS=readFileSync('.env.qa.ui','utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1]; const web='http://localhost:4173', id=n=>`20200000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const b=await chromium.launch({channel:'msedge'}); const T={normal:[],consulta:[]}, red={};
const ctx=await b.newContext({viewport:{width:375,height:812},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'es-PE'}); const p=await ctx.newPage(); const cdp=await ctx.newCDPSession(p);
await p.goto(web+'/login');await p.locator('#subdominio').fill('qa-hu20-a');await p.getByLabel('Usuario',{exact:true}).fill('hu20.trab.a');await p.getByLabel('Contraseña',{exact:true}).fill(PASS);await p.getByRole('button',{name:/ingresar|iniciar/i}).click();await p.waitForURL(u=>!u.pathname.startsWith('/login'));
await cdp.send('Network.enable'); let t0=0,q=[]; const m={};
cdp.on('Network.requestWillBeSent',e=>{m[e.requestId]={u:e.request.url,ini:Date.now()-t0}}); cdp.on('Network.loadingFinished',e=>{const x=m[e.requestId];if(x)q.push({r:x.u.replace(web,'').split('?')[0].slice(-60),ini:x.ini,fin:Date.now()-t0,kb:+(e.encodedDataLength/1024).toFixed(1)})});
for(let i=0;i<7;i++)for(const v of ['normal','consulta']){
 await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1}); await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
 await p.goto('about:blank'); await cdp.send('Network.clearBrowserCache'); await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:2e5,uploadThroughput:93750}); await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 q=[]; t0=Date.now(); await p.goto(`${web}/trabajador/capacitaciones/${id(651)}/capsulas/${id(671)}/diapositivas${v==='consulta'?'?consulta=1':''}`,{waitUntil:'commit'});
 const h=await p.waitForFunction(()=>{const i=document.querySelector('img[alt="Diapositiva 1 de 12"]');return i&&i.complete&&i.naturalWidth>0?Date.now():null},null,{timeout:15000}); T[v].push(await h.jsonValue()-t0); if(i===0)red[v]=q.slice(); }
const R={}; for(const v in T){const s=[...T[v]].sort((a,b)=>a-b);R[v]={tiempos:T[v],mediana:s[3],bajo3s:s.filter(x=>x<3000).length+'/7'};console.log(v,JSON.stringify(R[v]))}
for(const v in red){console.log(v,'KB',Math.round(red[v].reduce((a,x)=>a+x.kb,0)));for(const x of red[v])console.log('  ',x.ini,x.fin,x.kb,x.r)}
writeFileSync(join(out,'ca1-repeticion.json'),JSON.stringify({R,red},null,2)); await b.close();
