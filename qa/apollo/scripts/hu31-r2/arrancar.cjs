// arranca nube, API y web compilada; deja los PID en pids.json
const {spawn}=require('child_process'),fs=require('fs'),R='C:/Proyectos/APOLO/Apollo-SAAS',o=n=>fs.openSync(__dirname+'/'+n+'.log','w')
const go=(n,a,cwd,env={})=>{const f=o(n),p=spawn(process.execPath,a,{cwd,env:{...process.env,...env},detached:true,windowsHide:true,stdio:['ignore',f,f]});p.unref();return p.pid}
fs.writeFileSync(__dirname+'/pids.json',JSON.stringify({nube:go('nube',['nube.cjs'],__dirname),api:go('api',['api.cjs'],__dirname),web:go('web',['node_modules/vite/bin/vite.js','preview','--port','5331','--strictPort'],R+'/apps/client',{APOLLO_API_URL:'http://127.0.0.1:3131'})}))
