const sharp=require('sharp'),fs=require('fs')
const t=async(n,f)=>{const a=Date.now();let r;try{r=await f()}catch(e){r='ERR '+e.message.slice(0,60)}console.log(n,((Date.now()-a)/1000).toFixed(1)+' s',typeof r==='string'?r:'')}
;(async()=>{for(const f of process.argv.slice(2)){const b=fs.readFileSync('/img/'+f),m=await sharp(b).metadata(),g=m.orientation>=5,W=g?m.height:m.width,H=g?m.width:m.height,rg={left:Math.round(.1*W),top:Math.round(.15*H),width:Math.round(.6*W),height:Math.round(.6*H)};console.log('--',f)
await t('principal',()=>sharp(b,{sequentialRead:true}).rotate().extract(rg).resize(960,720).png({compressionLevel:1}).toBuffer())
await t('recodificar timeout 3',()=>sharp(b,{sequentialRead:true}).rotate().timeout({seconds:3}).toFile('/tmp/o.'+m.format))
if(process.env.TODO)await t('recodificar entera',()=>sharp(b,{sequentialRead:true}).rotate().toFile('/tmp/o.'+m.format))}})()
