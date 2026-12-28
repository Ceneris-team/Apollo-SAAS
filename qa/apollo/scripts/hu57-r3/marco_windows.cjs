// QA HU-57 R3 · la vista previa dentro de la pantalla tal como la muestra Edge (captura de Windows, no de Playwright).
const L=require('./lib.cjs'),{chromium}=require('module').createRequire(L.R+'/apps/api/package.json')('playwright'),{execFileSync}=require('child_process')
;(async()=>{const u='admin.a',a=await L.firmante(u,L.N.slice(0,110).trim(),L.C.slice(0,110).trim()),b=await L.firmante(u,('Dr. Juan '+L.N).slice(0,110).trim(),L.C.slice(0,110).trim());await L.elegir(u,[a,b])
 const s=await chromium.launchServer({channel:'msedge',headless:false,args:['--window-size=1500,950','--window-position=20,20']}),n=await chromium.connect(s.wsEndpoint()),p=await n.newPage({viewport:null})
 await p.request.post('http://localhost:5357/api/auth/login',{data:{subdominio:'qa-hu57r3-a',usuario:u,password:L.sec.clave}});await p.goto('http://localhost:5357/admin/certificado');await p.getByTitle('Vista previa del certificado').waitFor();await p.waitForTimeout(4000)
 console.log(execFileSync('powershell',['-NoProfile','-ExecutionPolicy','Bypass','-File',__dirname+'/ventana.ps1','-Id',String(s.process().pid),'-Salida',L.EV+'/cp-1121-laptop-edge-real.png'],{encoding:'utf8'}).trim())
 await n.close();await s.close();await L.elegir(u,[]);for(const i of[a,b])await L.pedir(u,'DELETE','/firmas/'+i)})().catch(e=>{console.error(e);process.exit(1)})
