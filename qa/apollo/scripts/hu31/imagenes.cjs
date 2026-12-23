// Fotos ficticias generadas (sin personas): formatos, límites, EXIF y archivos inválidos.
const fs=require('fs'),path=require('path'),sharp=require('module').createRequire('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/package.json')('sharp'),d=n=>path.join(__dirname,'img',n),MB=1048576
const svg=(w,h)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w/2}" height="${h/2}" fill="#d00000"/><rect x="${w/2}" width="${w/2}" height="${h/2}" fill="#00a000"/><rect y="${h/2}" width="${w/2}" height="${h/2}" fill="#0000d0"/><rect x="${w/2}" y="${h/2}" width="${w/2}" height="${h/2}" fill="#e0c000"/></svg>`)
const foto=(w,h)=>sharp(svg(w,h))
const rell=(b,n)=>Buffer.concat([b,Buffer.alloc(n-b.length)])
;(async()=>{
 await foto(1600,900).jpeg({quality:92}).toFile(d('horizontal.jpg')); await foto(900,1600).jpeg({quality:92}).toFile(d('vertical.jpg'))
 await foto(1000,1000).png().toFile(d('cuadrada.png')); await foto(1200,600).webp({quality:90}).toFile(d('ancha.webp')); await foto(1600,1200).jpeg({quality:92}).toFile(d('cuatro-tercios.jpg')); await foto(4000,250).jpeg().toFile(d('panoramica.jpg'))
 const j=fs.readFileSync(d('horizontal.jpg')); fs.writeFileSync(d('10mb-exactos.jpg'),rell(j,10*MB)); fs.writeFileSync(d('10mb-mas-1.jpg'),rell(j,10*MB+1))
 for(const [n,w,h] of [['12mp',4032,3024],['48mp',8064,6048],['50mp',8160,6120]]) await foto(w,h).jpeg({quality:85}).toFile(d(n+'.jpg'))
 await sharp(svg(1600,900)).jpeg().withMetadata({orientation:6}).toFile(d('exif-girada.jpg'))
 await foto(400,300).gif().toFile(d('foto.gif')); fs.writeFileSync(d('documento.jpg'),'%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF'); fs.writeFileSync(d('vacia.jpg'),''); fs.writeFileSync(d('danada.jpg'),j.subarray(0,j.length/3|0))
 require('child_process').execFileSync('ffmpeg',['-y','-loglevel','error','-f','lavfi','-i','testsrc=size=200x150:rate=4:duration=1','-c:v','libwebp_anim','-loop','0',d('animada.webp')])
 // Ruido realista para medir la optimización
 const n=Buffer.alloc(3000*2250*3);for(let i=0;i<n.length;i++)n[i]=(128+60*Math.sin(i/9000)+Math.random()*50)|0; await sharp(n,{raw:{width:3000,height:2250,channels:3}}).jpeg({quality:93}).toFile(d('detalle.jpg'))
 for(const f of fs.readdirSync(d(''))){const m=await sharp(d(f)).metadata().catch(e=>({format:'(no imagen)'}));console.log(f,fs.statSync(d(f)).size,m.format,m.width,m.height,'orient',m.orientation??'-','pag',m.pages??1)}
})()
