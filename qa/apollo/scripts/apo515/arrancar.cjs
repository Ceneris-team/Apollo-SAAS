const {spawn}=require('child_process'),fs=require('fs'),path=require('path'),R=path.resolve(__dirname,'../../../..'),T=process.env.QA_TMP
const go=(n,a,cwd,env={})=>{const f=fs.openSync(`${T}/${n}.log`,'w'),p=spawn(process.execPath,a,{cwd,env:{...process.env,...env},detached:true,windowsHide:true,stdio:['ignore',f,f]});p.unref();return p.pid}
const que={api:()=>go('api',['api.cjs'],__dirname),web:()=>go('web',['node_modules/vite/bin/vite.js','preview','--port','5334','--strictPort'],R+'/apps/client',{APOLLO_API_URL:'http://127.0.0.1:3134'})}
const f=T+'/pids.json',p=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{}
for(const n of process.argv.length>2?process.argv.slice(2):Object.keys(que))p[n]=que[n]()
fs.writeFileSync(f,JSON.stringify(p));console.log(p)
