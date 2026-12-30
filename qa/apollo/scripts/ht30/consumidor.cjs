// QA HT-30 · módulo consumidor real de Nest: importa CorreoModule (compilado) y usa el logger de la API (nestjs-pino).
const R=process.env.QA_REPO,req=require('module').createRequire(R+'/apps/api/package.json');req('reflect-metadata')
const{NestFactory}=req('@nestjs/core'),{Module,Injectable}=req('@nestjs/common'),{LoggerModule,Logger}=req('nestjs-pino')
const{CorreoModule}=require(R+'/apps/api/dist/correo/correo.module'),{CorreoService}=require(R+'/apps/api/dist/correo/correo.service'),{opcionesLogger}=require(R+'/apps/api/dist/observabilidad/logger')
class Notificador{constructor(c){this.correo=c}avisar(x){return this.correo.enviar(x)}}
Injectable()(Notificador);Reflect.defineMetadata('design:paramtypes',[CorreoService],Notificador)
class ModuloConsumidor{};Module({imports:[LoggerModule.forRoot(opcionesLogger('api')),CorreoModule],providers:[Notificador]})(ModuloConsumidor)
const VACIO={'@undefined':undefined};const abrir=o=>o&&typeof o==='object'&&!Array.isArray(o)?Object.fromEntries(Object.entries(o).map(([k,v])=>[k,v in VACIO?undefined:v])):o==='@undefined'?undefined:o
;(async()=>{const app=await NestFactory.createApplicationContext(ModuloConsumidor,{bufferLogs:true});app.useLogger(app.get(Logger))
const n=app.get(Notificador),{envios,paralelo}=JSON.parse(process.env.QA_CASO)
const uno=async e=>{const t=Date.now();try{const r=await n.avisar(abrir(e));return{ok:true,r,ms:Date.now()-t}}catch(x){return{ok:false,nombre:x.name,mensaje:x.message,codigo:x.codigo,intentoId:x.intentoId,propias:Object.getOwnPropertyNames(x),pila:x.stack,causa:x.cause?String(x.cause):undefined,ms:Date.now()-t}}}
const s=paralelo?await Promise.all(envios.map(uno)):[];if(!paralelo)for(const e of envios)s.push(await uno(e))
await app.close();process.stdout.write('\n@@RES '+JSON.stringify(s)+'\n')})().catch(e=>{console.error('ARRANQUE',e);process.exit(1)})
