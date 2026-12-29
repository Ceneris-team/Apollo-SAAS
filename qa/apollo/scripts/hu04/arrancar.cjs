// node arrancar.cjs [ia] [api] [reg] [web] · guarda los PID en pids.json
const {spawn}=require('child_process'),fs=require('fs'),R='C:/Proyectos/APOLO/Apollo-SAAS',f=__dirname+'/pids.json',pids=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{}
const go=(n,a,cwd,env={})=>{const o=fs.openSync(`${__dirname}/${n}.log`,'w'),p=spawn(process.execPath,a,{cwd,env:{...process.env,...env},detached:true,windowsHide:true,stdio:['ignore',o,o]});p.unref();pids[n]=p.pid}
const T={ia:()=>go('ia',['ia.cjs'],__dirname),api:()=>go('api',['api.cjs'],__dirname),reg:()=>go('reg',['api.cjs'],__dirname,{HU04_BASE:'hu04_reg2',HU04_PUERTO:'3204'}),web:()=>go('web',['node_modules/vite/bin/vite.js','preview','--port','5304','--strictPort'],R+'/apps/client',{APOLLO_API_URL:'http://127.0.0.1:3104'})}
for(const n of process.argv.slice(2))T[n]();fs.writeFileSync(f,JSON.stringify(pids))
