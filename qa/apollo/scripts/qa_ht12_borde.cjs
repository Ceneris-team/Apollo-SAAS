// CloudFront simulado para QA HT-12: https, mismo dominio para web, /api y /media; /media exige cookies firmadas válidas (política, RSA-SHA1, vencimiento) como hace un trusted key group.
// /__red {kbps,ms,corte} limita SOLO la entrega del video (cubeta compartida por todas las descargas), igual en Chromium y WebKit.
const https=require('https'),http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),{sec,L}=require('./qa_ht12_env.cjs')
const WEB='C:/Proyectos/APOLO/Apollo-SAAS/apps/client/dist',red={kbps:0,ms:0,corte:false};let log=[],libreEn=0
const tipos={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.m3u8':'application/vnd.apple.mpegurl','.ts':'video/mp2t','.woff2':'font/woff2','.json':'application/json','.png':'image/png'}
const de=s=>Buffer.from(s.replace(/-/g,'+').replace(/_/g,'=').replace(/~/g,'/'),'base64'),espera=t=>new Promise(r=>setTimeout(r,t))
function firma(q,u){const c=Object.fromEntries((q.headers.cookie||'').split(/; */).map(x=>{const i=x.indexOf('=');return[x.slice(0,i),x.slice(i+1)]}));if(!c['CloudFront-Policy'])return'MissingKey'
 if(c['CloudFront-Key-Pair-Id']!=='KQAHT12')return'UnknownKey';const p=de(c['CloudFront-Policy']);if(!crypto.createVerify('RSA-SHA1').update(p).verify(sec.publica,de(c['CloudFront-Signature'])))return'InvalidSignature'
 const s=JSON.parse(p).Statement[0];if(s.Condition.DateLessThan['AWS:EpochTime']<Date.now()/1000)return'Expired';const re=new RegExp('^'+s.Resource.split('*').map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('.*')+'$');return re.test(('https://localhost:'+(process.env.HT12_BORDE||8612))+u.pathname)?null:'AccessDenied'}
const srv=https.createServer({key:fs.readFileSync(L+'/k.pem'),cert:fs.readFileSync(L+'/c.pem')},async(q,r)=>{const u=new URL(q.url,('https://localhost:'+(process.env.HT12_BORDE||8612)))
 if(u.pathname==='/__red'){const b=Buffer.concat(await q.toArray());Object.assign(red,JSON.parse(b));libreEn=0;return r.end('ok')}
 if(u.pathname==='/__log'){const x=JSON.stringify(log);if(u.searchParams.has('limpiar'))log=[];return r.end(x)}
 if(u.pathname.startsWith('/api')){const p=http.request({host:'127.0.0.1',port:+(process.env.HT12_API||3612),path:q.url,method:q.method,headers:{...q.headers,host:q.headers.host}},x=>{r.writeHead(x.statusCode,x.headers);x.pipe(r)});p.on('error',()=>{r.writeHead(502);r.end()});return q.pipe(p)}
 if(u.pathname.startsWith('/media/')){const e=firma(q,u),n=path.basename(u.pathname);if(e){r.writeHead(403);return r.end(e)}
  if(red.corte){q.socket.destroy();return}
  const f=L+'/s3/ht12-video'+decodeURIComponent(u.pathname);if(!fs.existsSync(f)){r.writeHead(403);return r.end()}
  const b0=fs.readFileSync(f),m=/bytes=(\d*)-(\d*)/.exec(q.headers.range||''),a=m?+m[1]:0,z=m&&m[2]?Math.min(+m[2],b0.length-1):b0.length-1,b=b0.subarray(a,z+1),t0=Date.now();const g={n,t:t0,bytes:b.length};log.push(g);if(red.ms)await espera(red.ms)
  r.writeHead(m?206:200,{'content-type':tipos[path.extname(f)]||'application/octet-stream','content-length':b.length,'accept-ranges':'bytes',...(m?{'content-range':`bytes ${a}-${z}/${b0.length}`}:{})})
  for(let i=0;i<b.length;i+=8192){if(q.socket.destroyed||r.destroyed)break;if(red.corte){q.socket.destroy();return}if(red.kbps){const c=b.subarray(i,i+8192).length*8/red.kbps;libreEn=Math.max(libreEn,Date.now())+c;const d=libreEn-Date.now();if(d>12)await espera(d)}r.write(b.subarray(i,i+8192))}g.ms=Date.now()-t0;return r.end()}
 let f=path.join(WEB,decodeURIComponent(u.pathname));if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=WEB+'/index.html';r.writeHead(200,{'content-type':tipos[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)})
srv.on('tlsClientError',()=>{});srv.listen(+(process.env.HT12_BORDE||8612),'127.0.0.1',()=>console.log('borde en 8612'))
