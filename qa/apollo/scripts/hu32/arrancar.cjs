const {spawn}=require('child_process'),fs=require('fs'),R='C:/Proyectos/APOLO/Apollo-SAAS'
const go=(n,a,cwd,env={})=>{const f=fs.openSync(__dirname+'/'+n+'.log','w'),p=spawn(process.execPath,a,{cwd,env:{...process.env,...env},detached:true,windowsHide:true,stdio:['ignore',f,f]});p.unref();return p.pid}
fs.writeFileSync(__dirname+'/pids.json',JSON.stringify({api:go('api',['api.cjs'],__dirname),web:go('web',['node_modules/vite/bin/vite.js','preview','--port','5332','--strictPort'],R+'/apps/client',{APOLLO_API_URL:'http://127.0.0.1:3132'})}))
