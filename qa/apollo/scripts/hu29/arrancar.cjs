// node arrancar.cjs api lap and iph reg · levanta IA simulada, API y web de cada copia; guarda los PID
const{spawn}=require('child_process'),fs=require('fs'),R='C:/Proyectos/APOLO/Apollo-SAAS',f=__dirname+'/pids.json',pids=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{}
const go=(n,a,cwd,env)=>{const o=fs.openSync(`${__dirname}/${n}.log`,'w'),p=spawn(process.execPath,a,{cwd,env:{...process.env,...env},detached:true,windowsHide:true,stdio:['ignore',o,o]});p.unref();pids[n]=p.pid}
const N={api:0,lap:1,and:2,iph:3,reg:4}
for(const k of process.argv.slice(2)){go('nube-'+k,['nube.cjs'],__dirname,{QA_K:k});go('api-'+k,['api.cjs'],__dirname,{QA_K:k});if(k!=='api')go('web-'+k,['node_modules/vite/bin/vite.js','preview','--port',String(5290+N[k]),'--strictPort'],R+'/apps/client',{APOLLO_API_URL:'http://127.0.0.1:'+(3290+N[k])})}
fs.writeFileSync(f,JSON.stringify(pids));console.log(pids)
