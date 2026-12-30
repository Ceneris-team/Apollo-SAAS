// fotos con detalle, verticales (EXIF 6), de tamaños que faltaban en la ronda 5
const sharp=require('module').createRequire('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/package.json')('sharp'),fs=require('fs'),d=n=>__dirname+'/img/'+n
;(async()=>{const base=await sharp(d('108mp-vertical2.jpg'),{limitInputPixels:false}).resize(4000,3000).png().toBuffer()
for(const [n,w,h,q] of [['47mp-vertical.jpg',7900,5950,80],['64mp-vertical.jpg',9200,6900,75],['65mp-vertical.jpg',9320,6990,75],['119mp-vertical.jpg',12600,9450,55]]){await sharp(base).resize(w,h).jpeg({quality:q}).withMetadata({orientation:6}).toFile(d(n))}
await sharp(base).resize(8000,6000).webp({quality:70,effort:2}).toFile(d('48mp.webp'))
for(const n of ['47mp-vertical.jpg','64mp-vertical.jpg','65mp-vertical.jpg','119mp-vertical.jpg','48mp.webp']){const m=await sharp(d(n)).metadata();console.log(n,m.width*m.height/1e6+' MP',(fs.statSync(d(n)).size/1048576).toFixed(1)+' MB','EXIF',m.orientation)}})()
