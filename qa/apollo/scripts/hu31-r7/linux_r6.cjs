// QA HU-31 (APO-147) · ronda 6 · CP-1149 y CP-1229: API completa en Linux con 1024 MB. Una API recién iniciada por caso, para que el pico sea solo de ese caso.
// Uso: node linux_r6.cjs <puerto> <caso> [caso...]
const {execFileSync}=require('child_process'),fs=require('fs'),crypto=require('crypto'),h=require('./hu31.cjs'),sec=require('./secretos.json')
const P=process.argv[2],N='qa-hu31-r7-'+P,B=`http://127.0.0.1:${P}/api`
const dk=(...a)=>{try{return execFileSync('docker',a,{encoding:'utf8',stdio:'pipe',env}).trim()}catch(e){return ''}}
const u=new URL(sec.run);u.hostname='host.docker.internal'
const env={...process.env,MSYS_NO_PATHCONV:'1',DATABASE_URL:u.href,JWT_ACCESS_SECRET:crypto.createHash('sha256').update('hu31'+sec.rol).digest('hex')}
const IMG=process.env.QA_IMG||'apollo-qa-hu31-r7:4a63b58'
const AUTO={x:0,y:.21875,ancho:1,alto:.5625},MAN={x:.1,y:.15,ancho:.6,alto:.6}
const CASOS={
 'vertical108':['108mp-vertical2.jpg',1,AUTO],'vertical108-manual':['108mp-vertical2.jpg',1,MAN],'vertical100':['100mp-vertical.jpg',1,AUTO],
 'progresiva108x3':['108mp-progresiva.jpg',3,MAN],'vertical108x3':['108mp-vertical2.jpg',3,AUTO],
 'jpg119':['119mp-vertical.jpg',1,AUTO],'jpg64':['64mp-vertical.jpg',1,AUTO],'jpg65':['65mp-vertical.jpg',1,AUTO],
 'jpg24x2':['24mp-exif6.jpg',2,AUTO],'jpg33x2':['33mp-vertical.jpg',2,AUTO],'jpg40x2':['40mp-vertical.jpg',2,AUTO],
 'paisaje47x2':['paisaje47.jpg',2,AUTO],'paisajewebp48':['paisaje48.webp',1,AUTO],'vertical48x3':['48mp-vertical.jpg',3,AUTO],
 'webp100':['100mp.webp',1,AUTO],'humo':['alfa-humo.png',1,AUTO],'textura':['alfa-textura.png',1,AUTO],'jpg47':['47mp-vertical.jpg',1,AUTO],
 'webp12':['12mp.webp',1,AUTO],'webp24':['24mp.webp',1,AUTO],'webp36':['36mp.webp',1,AUTO],
 'webp48':['48mp.webp',1,MAN],'webp48x3':['48mp.webp',3,MAN],'jpg47x3':['47mp-vertical.jpg',3,AUTO],'jpg47x2':['47mp-vertical.jpg',2,AUTO],'jpg64x3':['64mp-vertical.jpg',3,AUTO]}
const arrancar=async()=>{dk('rm','-f',N);const f=['LOG_LEVEL=warn','PORT=3131','PUBLIC_APP_URL=http://localhost:5331','SQS_WORKER_ENABLED=false','MATERIALES_WORKER=false','RENDER_WORKER=false','VIDEO_HLS_WORKER=false','TRANSCRIBE_WORKER=false','CERTIFICADOS_WORKER=false','AWS_REGION=us-east-1'].flatMap(x=>['-e',x])
 dk('run','-d','--name',N,'--memory=1024m','--memory-swap=1024m','--cpus='+(process.env.QA_CPU||'2'),'--read-only','--tmpfs','/tmp','-p',`127.0.0.1:${P}:3131`,'-e','DATABASE_URL','-e','JWT_ACCESS_SECRET',...f,'--entrypoint','node',IMG,'dist/main.js')
 for(let i=0;i<90;i++){try{if((await fetch(B+'/')).status<500)return}catch{}await new Promise(r=>setTimeout(r,500))}throw Error('la API no arrancó: '+dk('logs','--tail','5',N))}
const pico=()=>{const m=dk('exec',N,'cat','/sys/fs/cgroup/memory.peak');return m?Math.round(m/1048576)+' MB':'—'}
;(async()=>{let mal=0;for(const n of process.argv.slice(3)){const [foto,veces,rc]=CASOS[n];await arrancar()
 const r=await fetch(B+'/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({usuario:'sup.a',password:sec.usuario,subdominio:'qa-hu31-a'})}),k=r.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')
 const base=pico(),b=fs.readFileSync(h.img(foto)),pre=[];for(let i=0;i<veces;i++){const c=await h.curso(),p=await h.capsula(c,'Mem',1);await fetch(`${B}/capacitaciones/${c}/capsulas/${p}/juego/borrador`,{method:'PUT',headers:{cookie:k,'content-type':'application/json'},body:JSON.stringify(h.juego([h.F1]))});pre.push([c,p])}
 const t=Date.now(),x=await Promise.all(pre.map(async([c,p])=>{const f=new FormData();f.append('imagen',new Blob([b]),foto);for(const [a,v] of Object.entries(rc))f.append(a,String(v));try{const r=await fetch(`${B}/capacitaciones/${c}/imagenes-juegos/${p}/foto-1`,{method:'POST',headers:{cookie:k},body:f}),j=await r.json();return r.status+(r.status===201?'':' '+j.message)}catch{return 'sin respuesta'}}))
 const seg=((Date.now()-t)/1000).toFixed(1),est=dk('inspect','-f','{{.State.Status}}, sin memoria: {{.State.OOMKilled}}',N),vivo=est.startsWith('running')&&(await fetch(B+'/').then(r=>r.status<500,()=>false))
 const ok=vivo&&x.every(s=>s==='201');if(!ok)mal++
 console.log(`${ok?'PASA ':'FALLA'} ${foto} (${(b.length/1048576).toFixed(1)} MB) x${veces}, recorte ${rc===AUTO?'automático':'manual'} → ${x.join(' | ')} · pico ${pico()} (sin fotos: ${base}) · ${seg} s · API ${est}`)}
 dk('rm','-f',N);await h.cerrar();process.exitCode=mal?1:0})().catch(e=>{console.error(e.message);dk('rm','-f',N);process.exit(2)})
