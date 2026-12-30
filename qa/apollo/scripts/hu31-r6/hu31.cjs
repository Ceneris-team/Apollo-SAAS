const q=require('./lib.cjs'),fs=require('fs'),path=require('path'),sharp=require('module').createRequire('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/package.json')('sharp')
const API='http://127.0.0.1:3131/api',img=n=>path.join(__dirname,'img',n)
const F1={id:'foto-1',descripcion:'Foto del tablero con el candado puesto.'},F2={id:'foto-2',descripcion:'Foto de guantes dieléctricos.'}
async function subir(k,c,p,e,archivo,campos={},nombre){const f=new FormData();if(archivo)f.append('imagen',new Blob([Buffer.isBuffer(archivo)?archivo:fs.readFileSync(img(archivo))]),nombre??(Buffer.isBuffer(archivo)?'x.jpg':archivo));for(const [a,b] of Object.entries(campos))f.append(a,String(b));const r=await fetch(`${API}/capacitaciones/${c}/imagenes-juegos/${p}/${e}`,{method:'POST',headers:k?{cookie:k}:{},body:f});const t=await r.text();let j;try{j=JSON.parse(t)}catch{j=t}return{s:r.status,j}}
const bajar=async(k,url)=>{const r=await fetch('http://127.0.0.1:3131'+url,{headers:k?{cookie:k}:{}});return{s:r.status,h:r.headers,b:Buffer.from(await r.arrayBuffer())}}
async function esquinas(b){const {data,info}=await sharp(b).raw().toBuffer({resolveWithObject:true});const c=(x,y)=>{const i=(Math.floor(y*info.height)*info.width+Math.floor(x*info.width))*info.channels;const [r,g,a]=data.subarray(i,i+3);return r>170&&g>150?'amarillo':r>120&&g<90?'rojo':g>110?'verde':a>120?'azul':'otro'};return[c(.03,.03),c(.97,.03),c(.03,.97),c(.97,.97)].join(',')}
const cfg={pointsPerHit:1,passingScore:1,requireCompletion:true}
const sel=(t,data)=>({templateId:t,version:'1.0',espaciosImagen:[F1],config:cfg,data})
const op=(...x)=>x.map((texto,i)=>({id:'o'+(i+1),texto})),it=(id,texto,ids,ok)=>({id,texto,opcionesIds:ids,correctaId:ok,explanation:'Porque sí.'})
const plantillas={drag_drop_blocks:q.juego([F1]),
 classify_blocks:sel('classify_blocks',{opciones:op('Seguro','Inseguro'),items:[it('i1','Casco puesto',['o1','o2'],'o1'),it('i2','Cable pelado',['o1','o2'],'o2'),it('i3','Guantes puestos',['o1','o2'],'o1'),it('i4','Piso mojado',['o1','o2'],'o2')]}),
 match_pairs:sel('match_pairs',{opciones:op('Cabeza','Manos','Pies'),items:[it('i1','Casco',['o1','o2','o3'],'o1'),it('i2','Guantes',['o1','o2','o3'],'o2'),it('i3','Botas',['o1','o2','o3'],'o3')]}),
 true_false:sel('true_false',{segundos:20,opciones:op('Verdadero','Falso'),items:[1,2,3,4,5].map(n=>it('i'+n,'Afirmación '+n+' sobre el bloqueo.',['o1','o2'],'o1'))}),
 decision_scenario:sel('decision_scenario',{opciones:[{id:'o1',texto:'Reportar',consecuencia:'Se evita el accidente.'},{id:'o2',texto:'Usarlo',consecuencia:'Hay riesgo.'}],items:[it('i1','Ves un enchufe roto.',['o1','o2'],'o1')]})}
module.exports={...q,F1,F2,subir,bajar,esquinas,plantillas,img,sharp}
