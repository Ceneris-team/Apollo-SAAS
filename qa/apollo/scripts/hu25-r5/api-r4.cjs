// Misma API de dev, pero con preguntas.service.ts de 84f64c2 (ronda 4). Solo para comparar.
const M=require('module'),fs=require('fs'),R='C:/Proyectos/APOLO/Apollo-SAAS/apps/api/',ts=M.createRequire(R+'package.json')('typescript'),o=M._extensions['.js']
M._extensions['.js']=(m,f)=>{if(f.replace(/\\/g,'/').endsWith('/dist/preguntas/preguntas.service.js')){console.error('usa servicio de 84f64c2');return m._compile(ts.transpileModule(fs.readFileSync(__dirname+'/servicio-r4.ts','utf8'),{compilerOptions:{module:1,target:9,experimentalDecorators:true,emitDecoratorMetadata:true,esModuleInterop:true}}).outputText,f)}return o(m,f)}
require('./api.cjs')
