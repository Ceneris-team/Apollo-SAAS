// API completa en Linux, 1024 MB, 2 CPU, con el módulo corregido. Cada caso: fotos separadas por + que se suben a la vez, API recién iniciada
const {execFileSync}=require('child_process'),fs=require('fs'),crypto=require('crypto'),h=require('./hu31.cjs'),sec=require('./secretos.json')
const P=process.argv[2],CPU=process.env.QA_CPU||'2',N='qa-hu31-r7m-'+P,B=`http://127.0.0.1:${P}/api`,u=new URL(sec.run);u.hostname='host.docker.internal'
const env={...process.env,MSYS_NO_PATHCONV:'1',DATABASE_URL:u.href,JWT_ACCESS_SECRET:crypto.createHash('sha256').update('hu31'+sec.rol).digest('hex')}
const dk=(...a)=>{try{return execFileSync('docker',a,{encoding:'utf8',stdio:'pipe',env}).trim()}catch(e){return ''}}
const IMG=n=>fs.readFileSync(__dirname+'/img/'+n)
const arrancar=async()=>{dk('rm','-f',N);const f=['LOG_LEVEL=warn','PORT=3131','PUBLIC_APP_URL=http://localhost:5331','SQS_WORKER_ENABLED=false','MATERIALES_WORKER=false','RENDER_WORKER=false','VIDEO_HLS_WORKER=false','TRANSCRIBE_WORKER=false','CERTIFICADOS_WORKER=false','AWS_REGION=us-east-1'].flatMap(x=>['-e',x])
 dk('run','-d','--name',N,'--memory=1024m','--memory-swap=1024m','--cpus='+CPU,'--read-only','--tmpfs','/tmp','-p',`127.0.0.1:${P}:3131`,'-e','DATABASE_URL','-e','JWT_ACCESS_SECRET',...f,'--entrypoint','node',process.env.QA_IMG||'apollo-qa-hu31-r7:4a63b58','dist/main.js')
 for(let i=0;i<120;i++){try{if((await fetch(B+'/')).status<500)return}catch{}await new Promise(r=>setTimeout(r,500))}throw Error('no arrancó '+dk('logs','--tail','5',N))}
;(async()=>{let mal=0;for(const caso of process.argv.slice(3)){const fotos=caso.split('+');await arrancar()
 const r=await fetch(B+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({usuario:'sup.a',password:sec.usuario,subdominio:'qa-hu31-a'})}),k=r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; '),pre=[]
 for(const _ of fotos){const c=await h.curso(),p=await h.capsula(c,'Fix',1);await fetch(`${B}/capacitaciones/${c}/capsulas/${p}/juego/borrador`,{method:'PUT',headers:{cookie:k,'content-type':'application/json'},body:JSON.stringify(h.juego([h.F1]))});pre.push([c,p])}
 const x=await Promise.all(pre.map(async([c,p],i)=>{const f=new FormData(),t=Date.now();f.append('imagen',new Blob([IMG(fotos[i])]),fotos[i]);for(const [a,v] of Object.entries({x:0,y:.21875,ancho:1,alto:.5625}))f.append(a,String(v));const s=await fetch(`${B}/capacitaciones/${c}/imagenes-juegos/${p}/foto-1`,{method:'POST',headers:{cookie:k},body:f}).then(async r=>r.status+(r.status===201?'':' '+(await r.json()).message),()=>'sin respuesta');return `${fotos[i]} ${s} ${((Date.now()-t)/1000).toFixed(1)} s`}))
 const m=dk('exec',N,'cat','/sys/fs/cgroup/memory.peak'),e=dk('inspect','-f','{{.State.Status}}',N),ok=e==='running'&&x.every(s=>/ 201 /.test(s));if(!ok)mal++
 console.log(`${ok?'PASA ':'FALLA'} ${x.join(' | ')} · pico ${m?Math.round(m/1048576)+' MB':'—'} · API ${e}`)}
 dk('rm','-f',N);await h.cerrar();process.exitCode=mal?1:0})().catch(e=>{console.error(e.message);dk('rm','-f',N);process.exit(2)})
