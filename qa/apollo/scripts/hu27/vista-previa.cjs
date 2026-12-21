// CP-918 paso a paso: vista previa del escenario editado en la cápsula 2706.
const fs=require('fs'),path=require('path');const {chromium}=require('C:/Users/Elliot/AppData/Local/qa-tools/playwright/node_modules/playwright');
const EV=path.resolve(__dirname,'../../03_Evidencias/HU27/R1-3bc98ea');const pass=fs.readFileSync(path.join(__dirname,'secreto.txt'),'utf8');const ids=require('./ids.json');
(async()=>{const b=await chromium.launch({channel:'msedge'});const p=await b.newPage({viewport:{width:1366,height:900}});await p.goto('http://localhost:5327/login');await p.fill('#subdominio','qa-hu27-a');await p.fill('#usuario','hu27.sup');await p.fill('#password',pass);await p.click('button[type=submit]');await p.waitForURL(u=>!u.pathname.startsWith('/login'));
await p.goto(`http://localhost:5327/supervisor/capacitaciones/${ids.curso}/capsulas/27270000-0000-4000-8000-000000002706/juego`);await p.getByRole('button',{name:'Vista previa'}).click();
const d=p.getByRole('dialog');await d.getByText('Pregunta 1 de 2').waitFor({timeout:15000});
const paso=async(n)=>{await p.waitForTimeout(700);await p.screenshot({path:path.join(EV,`cp918-${n}.png`),fullPage:false});const s=await d.ariaSnapshot();fs.writeFileSync(path.join(EV,`cp918-${n}.txt`),s);return s};
const juego=t=>s.split('\n').filter(l=>/QA UI|consecuen|Correct|Incorrect|respuesta|descarga|servicio|Explica|puntaje|Puntaje|aprob|Resultado|Pregunta/i.test(l)).join('\n');
let s=await paso('1-pregunta1');
await d.getByRole('radio',{name:'QA UI: usarlo igual'}).check({force:true});await d.getByRole('button',{name:'Confirmar respuesta'}).click();
s=await paso('2-tras-incorrecta');console.log('== tras elegir la incorrecta (situación 1)\n'+juego(s));
const sig=d.getByRole('button',{name:/Siguiente pregunta|Continuar|Siguiente situación/}).first(); if(await sig.count()) await sig.click();
await d.getByText('Pregunta 2 de 2').waitFor({timeout:8000}).catch(()=>{});
s=await paso('3-pregunta2');
await d.getByRole('radio',{name:'Desconectar el equipo y avisar al supervisor'}).check({force:true});await d.getByRole('button',{name:'Confirmar respuesta'}).click();
s=await paso('4-tras-correcta');console.log('== tras elegir la correcta (situación 2)\n'+juego(s));
const fin=d.getByRole('button',{name:/Ver resultado|Terminar|Finalizar|Continuar/}).first(); if(await fin.count()) await fin.click();
s=await paso('5-resultado');console.log('== resultado\n'+juego(s));
await b.close()})();
