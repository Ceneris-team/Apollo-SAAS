// a = dev 184f83e (API 3134, web 5334) · b = control: misma API con la web de la ronda 1, 1dd323e (API 3136, web 5336)
const {spawn}=require('child_process'),fs=require('fs'),path=require('path'),R=path.resolve(__dirname,'../../../..'),L=R+'/qa/apollo/_local/apo515-r2',pids={}
for(const [k,api,web,dist] of [['a',3134,5334,'dist-r2'],['b',3136,5336,'dist-r1']]){const T=`${L}/${k}`
  const go=(n,a,cwd,env)=>{const f=fs.openSync(`${T}/${n}.log`,'w'),p=spawn(process.execPath,a,{cwd,env:{...process.env,...env},detached:true,windowsHide:true,stdio:['ignore',f,f]});p.unref();pids[k+n]=p.pid}
  go('api',[__dirname+'/api.cjs'],R+'/apps/api',{QA_TMP:T,QA_API:String(api),QA_WEB:`http://localhost:${web}`})
  go('web',['node_modules/vite/bin/vite.js','preview','--port',String(web),'--strictPort','--outDir',`${L}/${dist}`],R+'/apps/client',{APOLLO_API_URL:`http://127.0.0.1:${api}`})}
fs.writeFileSync(L+'/pids.json',JSON.stringify(pids));console.log(pids)
