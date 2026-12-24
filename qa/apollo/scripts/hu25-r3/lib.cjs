// QA HU-25 R3 · utilidades de pantalla. HU25_K elige la copia (1 escritorio, 2 Android y laptop, 3 iPhone, 4 sin IA).
const {execFileSync}=require('child_process'),R='C:/Proyectos/APOLO/Apollo-SAAS',sec=require('../base/hu25_r3.json'),K=Number(process.env.HU25_K||1),WEB='http://localhost:'+(5525+K)
const id=n=>`25250000-0000-4000-8000-${String(n).padStart(12,'0')}`,EV=R+'/qa/apollo/03_Evidencias/HU25/R3-1dd323e'
const psql=q=>execFileSync('docker',['exec','-i','apollo-qa-db','psql','-U','apollo','-d',sec.db+'_k'+K,'-v','ON_ERROR_STOP=1','-At'],{input:q,encoding:'utf8'}).trim()
const restaurar=()=>psql('begin; delete from preguntas; insert into preguntas select * from qa_snap_preguntas; commit;')
async function entrar(p){await p.goto(WEB+'/login');await p.fill('#subdominio','qa-hu25-a');await p.fill('#usuario','hu25.sup1');await p.fill('#password',sec.clave);await p.click('button[type=submit]');await p.waitForURL(u=>!u.pathname.startsWith('/login'),{timeout:15000})}
async function banco(p,curso=201){await p.goto(`${WEB}/supervisor/capacitaciones/${id(curso)}/preguntas`);await p.getByRole('heading',{name:/^Preguntas\s*\(/}).waitFor({timeout:15000})}
const lista=p=>p.getByRole('list',{name:'Lista de preguntas'}),item=(p,t)=>lista(p).locator('li').filter({hasText:t}).locator('button').first(),panel=p=>p.locator('aside[aria-label^="Detalle"]')
module.exports={R,sec,K,WEB,id,EV,psql,restaurar,entrar,banco,lista,item,panel}
