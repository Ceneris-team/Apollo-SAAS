import {readFileSync as read,writeFileSync as write,existsSync as has} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {git,carpetaTicket,haySinCommit,cargarPerfil} from './motor.mjs'
const [op,key,file]=process.argv.slice(2)
function check(ok,msg){if(!ok){console.error(msg);process.exit(1)}}
check(/^[A-Z][A-Z0-9]*-\d+$/.test(key||''),'Clave inválida')
const root=git('rev-parse','--show-toplevel'),dir=carpetaTicket(root,key),path=n=>join(dir,n)
const json=f=>JSON.parse(read(f,'utf8').replace(/^\uFEFF/,'')), save=(n,d)=>write(path(n),JSON.stringify(d))
const sha=git('rev-parse','HEAD'), hash=f=>createHash('sha256').update(read(f)).digest('hex')
const input=()=>json(file||0), text=x=>typeof x==='string'&&x.trim().length>0
const plan='plan.json', status='entrega.json', comment='comentario-jira.md'
const pending=()=>save(status,{clave:key,estado:'PENDIENTE'})
if(op==='plan'){
 const d=input()
 check(d.clave===key && text(d.objetivo)&&Array.isArray(d.casos)&&d.casos.length&&d.casos.every(c=>[c.id,c.riesgo,c.prueba].every(text))&&new Set(d.casos.map(c=>c.id)).size===d.casos.length&&Array.isArray(d.dudas)&&(d.observaciones===undefined||Array.isArray(d.observaciones)&&d.observaciones.every(x=>text(x)&&x.length<=240)),'Plan incompleto o duplicado')
 pending();save(plan,{...d,base:d.base||sha});console.log(path(plan))
}else if(op==='leer'){
 console.log(has(path(plan))?read(path(plan),'utf8'):'Sin plan. Analiza solo el alcance actual.')
}else if(op==='bloqueo'){
 pending()
 const d=input()
 check(['causa','impacto','accion','avance'].every(k=>text(d[k])&&d[k].length<=220),'Completa los cuatro campos, máximo 220 caracteres cada uno')
 const body=['POST-DEV · '+key+' · IMPEDIMENTO · NO LISTO','Motivo: '+d.causa,'Impacto: '+d.impacto,'Para continuar: '+d.accion,'Avance: '+d.avance].join('\n')
 write(path(comment),body);save(status,{clave:key,estado:'BLOQUEADO',comentario:hash(path(comment))});console.log(body)
}else if(op==='informe'){
 pending()
 check(json(path('datos.json')).clave===key,'Datos de otro ticket')
 const r=spawnSync(process.execPath,[fileURLToPath(new URL('./informe.mjs',import.meta.url)),path('datos.json')],{stdio:'inherit'})
 check(r.status===0,'Entrega detenida. Registra el impedimento.')
 const pdf=read(path(comment),'utf8').match(/Detalle: (POST_DEV_[^\r\n/\\]+\.pdf) ·/u)?.[1]
 check(pdf&&read(path(pdf)).subarray(0,5).toString()==='%PDF-','PDF inválido')
 const files=[pdf,comment,'datos.json','resumen.json','ci.json',plan,'recorrido.json']
 save(status,{clave:key,estado:'FALTA_JIRA',sha,pdf,archivos:Object.fromEntries(files.map(f=>[f,has(path(f))?hash(path(f)):null]))})
 console.log(path(pdf),path(comment))
}else if(op==='verificar'){
 const e=json(path(status)),d=input()
 check(e.clave===key&&e.estado==='FALTA_JIRA'&&e.sha===sha&&!haySinCommit(await cargarPerfil(root)),'Cierre obsoleto, bloqueado o ausente')
 check(Object.entries(e.archivos).every(([f,h])=>(has(path(f))?hash(path(f)):null)===h),'Cambió la evidencia')
 const norm=s=>s.replace(/[*`\s]/g,'')
 check(d.clave===key&&text(d.adjuntoId)&&text(d.comentarioId)&&d.nombre===e.pdf&&text(d.descarga)&&has(d.descarga)&&hash(d.descarga)===e.archivos[e.pdf]&&text(d.texto)&&norm(d.texto)===norm(read(path(comment),'utf8')),'Jira sin verificar: revisa ticket, adjunto y comentario')
 save(status,{...e,estado:'ENTREGA_VERIFICADA',adjuntoId:d.adjuntoId,comentarioId:d.comentarioId})
 console.log('Entrega verificada con los datos leídos. Transición pendiente de autorización y confirmación en Jira.')
}else check(false,'Usa plan, leer, bloqueo, informe o verificar')
