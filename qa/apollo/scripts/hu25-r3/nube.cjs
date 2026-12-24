// Bedrock simulado (API Converse). El modo se lee de modo.txt: ok | invalido | error | lento
const http=require('http2'),fs=require('fs'),path=require('path');let n=0;const K=Number(process.env.HU25_K||0);
http.createServer((rq,rs)=>{if(rq.method!=='POST'){rs.writeHead(200);return rs.end('ok')}let b='';rq.on('data',d=>b+=d);rq.on('end',()=>{n++;const f=path.join(__dirname,'modo-'+K+'.txt');const modo=fs.existsSync(f)?fs.readFileSync(f,'utf8').trim():'ok';
fs.appendFileSync(path.join(__dirname,'peticiones-'+K+'.jsonl'),JSON.stringify({n,modo,url:rq.url,body:b})+'\n');
if(modo==='error'){rs.writeHead(500,{'content-type':'application/json','x-amzn-errortype':'InternalServerException'});return rs.end('{"message":"fallo simulado"}')}
const tipo = b.includes('VERDADERO_FALSO') ? 'VERDADERO_FALSO' : b.includes('OPCION_MULTIPLE') ? 'OPCION_MULTIPLE' : 'OPCION_UNICA';
const options = tipo === 'VERDADERO_FALSO' ? [{id:'v',text:'Verdadero'},{id:'f',text:'Falso'}] : [{id:'a',text:'La del pecho'},{id:'b',text:'Ninguna'},{id:'c',text:'Solo la de la pierna'}];
const texto=modo==='invalido'?'no soy json':JSON.stringify({id:'r1',type:tipo,questionText:tipo==='VERDADERO_FALSO'? 'Regenerada: Las hebillas deben revisarse.': 'Regenerada '+n+': ¿qué hebilla se revisa primero?',options,correctOptionIds:tipo==='VERDADERO_FALSO'?['v']:tipo==='OPCION_MULTIPLE'?['a','c']:['a'],explanation:'Lo indica el material simulado.'});
setTimeout(()=>{rs.writeHead(200,{'content-type':'application/json'});rs.end(JSON.stringify({output:{message:{role:'assistant',content:[{text:texto}]}},stopReason:'end_turn',usage:{inputTokens:100,outputTokens:50,totalTokens:150},metrics:{latencyMs:5}}))},modo==='lento'?6000:600)})}).listen(4625+K,'127.0.0.1');
