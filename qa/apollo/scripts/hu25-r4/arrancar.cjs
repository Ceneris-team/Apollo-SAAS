// Copias k0 (API), k1 (escritorio), k2 (Android y laptop), k3 (iPhone) y k4 (sin IA); nube 4625+K, API 3325+K, web 5525+K
const {spawn,execFileSync}=require('child_process'),fs=require('fs'),R='C:/Proyectos/APOLO/Apollo-SAAS',{db}=require('../base/hu25_r4.json')
const psql=(q,d='postgres')=>execFileSync('docker',['exec','-i','apollo-qa-db','psql','-U','apollo','-d',d,'-At'],{input:q,encoding:'utf8'}).trim()
const go=(n,a,cwd,env)=>{const f=fs.openSync(__dirname+'/'+n+'.log','w'),p=spawn(process.execPath,a,{cwd,env:{...process.env,...env},detached:true,windowsHide:true,stdio:['ignore',f,f]});p.unref();return p.pid}
const PF=__dirname+'/pids.json',pids=fs.existsSync(PF)?JSON.parse(fs.readFileSync(PF)):{};for(const K of process.argv.slice(2).map(Number)){const e={HU25_K:String(K)};if(!psql(`select 1 from pg_database where datname='${db}_k${K}'`))psql(`create database ${db}_k${K} template ${db}`)
psql('create table if not exists qa_snap_preguntas as select * from preguntas',`${db}_k${K}`);fs.writeFileSync(`${__dirname}/modo-${K}.txt`,'ok')
pids['nube'+K]=go('nube'+K,['nube.cjs'],__dirname,e);pids['api'+K]=go('api'+K,['api.cjs'],__dirname,e);pids['web'+K]=go('web'+K,['node_modules/vite/bin/vite.js','preview','--port',String(5525+K),'--strictPort'],R+'/apps/client',{APOLLO_API_URL:'http://127.0.0.1:'+(3325+K)})}
fs.writeFileSync(__dirname+'/pids.json',JSON.stringify(pids));console.log(pids)
