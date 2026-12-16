// QA HT-24: proxy entre la API (:4625) y el S3 local (:4624). Anota cada pedido y simula fallos de S3 por método y foto.
const http=require('http'); let reglas=[],log=[]
http.createServer((q,r)=>{
  if(q.url.startsWith('/__qa/')){let b='';q.on('data',d=>b+=d).on('end',()=>{ if(q.url==='/__qa/reglas'){reglas=JSON.parse(b||'[]')} if(q.url==='/__qa/limpiar')log=[]; r.setHeader('content-type','application/json');r.end(JSON.stringify(log))});return}
  const falla=reglas.some(x=>x.metodo===q.method&&q.url.includes(x.texto)); const e={metodo:q.method,url:q.url.split('?')[0],host:q.headers.host,sse:q.headers['x-amz-server-side-encryption']??null,cache:q.headers['cache-control']??null,acl:q.headers['x-amz-acl']??null}; log.push(e)
  if(falla){q.resume();q.on('end',()=>{e.estado='500 simulado';r.writeHead(500,{'content-type':'application/xml'});r.end('<Error><Code>InternalError</Code><Message>QA</Message></Error>')});return}
  const p=http.request({host:'127.0.0.1',port:4624,method:q.method,path:q.url,headers:q.headers},s=>{e.estado=s.statusCode;r.writeHead(s.statusCode,s.headers);s.pipe(r)}); p.on('error',()=>{r.writeHead(502);r.end()}); q.pipe(p)
}).listen(4625,'127.0.0.1',()=>console.log('proxy S3 :4625'))
