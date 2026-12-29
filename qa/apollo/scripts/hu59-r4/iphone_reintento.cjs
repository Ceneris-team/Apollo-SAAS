// QA HU-59 R4 · iPhone (WebKit): ¿el fallo del reintento es del producto o del emulador? A) setOffline  B) se corta solo la petición del módulo (route.abort), como un corte de red puntual.
const {webkit,devices}=require('../../../../apps/api/node_modules/playwright'),L=require('./lib.cjs'),modo=process.argv[2]
;(async()=>{const b=await webkit.launch({executablePath:process.env.QA_WEBKIT});for(let i=1;i<=1;i++){const c=await b.newContext({...devices['iPhone 15'],baseURL:'http://localhost:5359',acceptDownloads:true}),p=await c.newPage();p.setDefaultTimeout(20000)
 await p.request.post('/api/auth/login',{data:{subdominio:'qa-hu59r4-a',usuario:'t001',password:L.sec.clave}});await p.goto('/trabajador/progreso');const bt=p.getByRole('button',{name:/descargar certificado/i}),al=p.getByRole('alert');await bt.waitFor();await p.waitForLoadState('networkidle')
 let pet=[];p.on('request',r=>pet.push(new URL(r.url()).pathname.slice(0,45)));p.on('requestfailed',r=>pet.push('✗ '+r.failure()?.errorText))
 if(modo==='A')await c.setOffline(true);else await p.route('**/assets/descargarDesdeLista*',r=>r.abort());await bt.click();await al.waitFor();const t=await al.innerText()
 if(modo==='A')await c.setOffline(false);else await p.unroute('**/assets/descargarDesdeLista*');await p.waitForTimeout(800)
 const red=await p.evaluate(()=>fetch('/api/mis-capacitaciones').then(r=>'HTTP '+r.status,e=>'sin red: '+e.message));pet=[]
 const e=p.waitForEvent('download',{timeout:9000}).then(()=>'descarga',()=>null);await bt.click();const r=await e??'NO descarga · '+await al.innerText().catch(()=>'sin aviso');const pr=pet.join(' | ')
 let rec;try{await p.reload();await bt.waitFor();const e2=p.waitForEvent('download',{timeout:9000}).then(()=>'descarga',()=>'NO descarga');await bt.click();rec=await e2}catch(x){rec='la página no carga: '+(await p.locator('body').innerText().catch(()=>'')).slice(0,120).replace(/\n/g,' ')}
 console.log(`iphone ${modo}${i} · aviso «${t}» · red al volver: ${red} · reintento: ${r} · peticiones: ${pr||'ninguna'} · tras recargar: ${rec}`);await c.close()}await b.close()})().catch(e=>{console.error(e.message);process.exit(1)})
