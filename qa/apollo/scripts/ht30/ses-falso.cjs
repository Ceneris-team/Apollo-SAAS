// QA HT-30 · Amazon SES v2 simulado por HTTP. Ningún correo sale del equipo.
const http=require('http');const ERR=(s,t,m)=>({s,h:{'x-amzn-errortype':t},b:{message:m}})
const PRIV='detalle privado: destino@example.com clave SECRETO-DE-AWS'
const MODOS={ok:null,'sin-id':{s:200,b:{}},rechazado:ERR(400,'MessageRejected',PRIV),remitente:ERR(400,'MailFromDomainNotVerifiedException',PRIV),permiso:ERR(403,'AccessDeniedException',PRIV),firma:ERR(403,'InvalidClientTokenId',PRIV),limite:ERR(429,'TooManyRequestsException',PRIV),cuota:ERR(400,'LimitExceededException',PRIV),suspendida:ERR(400,'AccountSuspendedException',PRIV),e500:ERR(500,'InternalFailure',PRIV),e503:ERR(503,'ServiceUnavailable',PRIV)}
module.exports=()=>new Promise(z=>{const e={modo:'ok',pedidos:[]};let n=0;const s=http.createServer((q,r)=>{let b='';q.on('data',d=>b+=d).on('end',()=>{let j;try{j=JSON.parse(b)}catch{};const id='ses-qa-'+(++n);e.pedidos.push({metodo:q.method,ruta:q.url,region:/\/(\w+-[\w-]+-\d+)\/ses\//.exec(q.headers.authorization||'')?.[1],cuerpo:j,id})
if(e.modo==='cuelga')return;if(e.modo==='medio'){r.writeHead(200,{'content-type':'application/json'});r.write('{"Mess');return}
if(e.modo==='basura'){r.writeHead(200,{'content-type':'text/html'});return r.end('<html>proxy</html>')}
if(e.modo==='corta')return q.socket.destroy()
const m=MODOS[e.modo]||{s:200,b:{MessageId:id+':'+(j?.Destination?.ToAddresses?.[0]||'').split('@')[0]}}
setTimeout(()=>{r.writeHead(m.s,{'content-type':'application/json',...m.h});r.end(JSON.stringify(m.b))},e.modo==='ok'&&e.azar?Math.random()*120:0)})})
s.listen(0,'127.0.0.1',()=>z(Object.assign(e,{url:'http://127.0.0.1:'+s.address().port,cerrar:()=>{s.closeAllConnections();s.close()}})))})
