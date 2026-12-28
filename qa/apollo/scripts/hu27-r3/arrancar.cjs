const {spawn}=require('child_process'),fs=require('fs'),R='C:/Proyectos/APOLO/Apollo-SAAS'
const go=(n,a,cwd,env={})=>{const f=fs.openSync(__dirname+'/'+n+'.log','w'),p=spawn(process.execPath,a,{cwd,env:{...process.env,...env},detached:true,windowsHide:true,stdio:['ignore',f,f]});p.unref();return p.pid}
const pids={nube:go('nube',['nube.cjs'],__dirname),web:go('web',['node_modules/vite/bin/vite.js','preview','--port','5327','--strictPort'],R+'/apps/client',{APOLLO_API_URL:'http://127.0.0.1:3127'})}
for(const P of ['3127','3128','3129'])pids['api'+P]=go('api'+P,['api.cjs'],__dirname,{PORT:P})
fs.writeFileSync(__dirname+'/pids.json',JSON.stringify(pids))
