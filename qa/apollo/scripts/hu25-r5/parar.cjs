// Detiene solo los procesos que levantó arrancar.cjs para las copias indicadas.
const fs=require('fs'),PF=__dirname+'/pids.json',p=JSON.parse(fs.readFileSync(PF));for(const K of process.argv.slice(2))for(const n of ['nube','api','web']){try{process.kill(p[n+K]);console.log('detenido',n+K)}catch(e){console.log(n+K,e.code)}delete p[n+K]}fs.writeFileSync(PF,JSON.stringify(p))
