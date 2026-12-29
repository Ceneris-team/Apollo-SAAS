// QA HU-57 R3 · copia de qa_hu57_leer_qr.cjs para el certificado emitido: extrae del PDF la imagen cuadrada del QR en vez de buscarla en una posición fija.
// Lector de QR propio (sin dependencias nuevas): localiza el QR en la imagen del PDF, muestrea módulos, quita la máscara y decodifica en modo byte.
const {execFileSync}=require('child_process'),path=require('path'),fs=require('fs')
const api='C:/Proyectos/APOLO/Apollo-SAAS/apps/api/package.json',req=require('module').createRequire(api),sharp=req('sharp')
const qr=path.dirname(req.resolve('qrcode/package.json'))+'/lib/core/'
const AP=require(qr+'alignment-pattern'),EC=require(qr+'error-correction-code'),MASK=require(qr+'mask-pattern'),FI=require(qr+'format-info'),U=require(qr+'utils'),EL=require(qr+'error-correction-level')
module.exports=async pdf=>{
 const os=require('os'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'qr-'));execFileSync('pdfimages',['-png',pdf,dir+'/i']);let img
 for(const f of fs.readdirSync(dir)){const b=fs.readFileSync(dir+'/'+f),m=await sharp(b).metadata();if(m.width===m.height&&m.width>=100)img=b}
 fs.rmSync(dir,{recursive:true});if(!img)throw Error('sin imagen de QR')
 const {data,info}=await sharp(img).flatten({background:'#fff'}).greyscale().raw().toBuffer({resolveWithObject:true}),x0=0,x1=info.width,y0=0,y1=info.height,osc=(x,y)=>data[Math.min(info.height-1,Math.floor(y))*info.width+Math.min(info.width-1,Math.floor(x))]<128
 let a=1e9,b=-1,c=1e9,d=-1;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(osc(x,y)){a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);d=Math.max(d,y)}
 // ancho del patrón de esquina: 7 módulos oscuros seguidos en la primera fila
 let w=a;while(osc(w,c+1))w++;const n=Math.round((b-a+1)/((w-a)/7)),v=(n-17)/4;if(!Number.isInteger(v))throw Error('tamaño '+n)
 const m=(b-a+1)/n,M=Array.from({length:n},(_,r)=>Array.from({length:n},(_,q)=>+osc(a+(q+.5)*m,c+(r+.5)*m)))
 let f=0;const bit=i=>i<6?M[i][8]:i<8?M[i+1][8]:M[n-15+i][8];for(let i=0;i<15;i++)f|=bit(i)<<i
 let nivel,mask;for(const e of [EL.L,EL.M,EL.Q,EL.H])for(let p=0;p<8;p++)if(FI.getEncodedBits(e,p)===f){nivel=e;mask=p}
 if(!nivel)throw Error('formato ilegible')
 const R=Array.from({length:n},()=>Array(n).fill(0)),res=(r,q,h,l)=>{for(let i=r;i<r+h;i++)for(let j=q;j<q+l;j++)if(i>=0&&j>=0&&i<n&&j<n)R[i][j]=1}
 res(0,0,9,9);res(0,n-8,9,8);res(n-8,0,8,9);res(6,0,1,n);res(0,6,n,1);for(const [r,q] of AP.getPositions(v))res(r-2,q-2,5,5);if(v>=7){res(0,n-11,6,3);res(n-11,0,3,6)}
 const bits=[];let up=true;for(let col=n-1;col>0;col-=2){if(col===6)col--;for(let i=0;i<n;i++){const r=up?n-1-i:i;for(const q of [col,col-1])if(!R[r][q]){const inv=[(i,j)=>(i+j)%2===0,(i,j)=>i%2===0,(i,j)=>j%3===0,(i,j)=>(i+j)%3===0,(i,j)=>(Math.floor(i/2)+Math.floor(j/3))%2===0,(i,j)=>(i*j)%2+(i*j)%3===0,(i,j)=>((i*j)%2+(i*j)%3)%2===0,(i,j)=>((i*j)%3+(i+j)%2)%2===0][mask](r,q);bits.push(M[r][q]^+inv)}}up=!up}
 const total=U.getSymbolTotalCodewords(v),cw=[];for(let i=0;i<total;i++)cw.push(parseInt(bits.slice(i*8,i*8+8).join(''),2))
 const ecT=EC.getTotalCodewordsCount(v,nivel),bl=EC.getBlocksCount(v,nivel),dT=total-ecT,g2=total%bl,g1=bl-g2,s1=Math.floor(dT/bl),B=Array.from({length:bl},()=>[]);let p=0
 for(let i=0;i<s1+1;i++)for(let j=0;j<bl;j++)if(i<(j<g1?s1:s1+1))B[j].push(cw[p++])
 const s=B.flat().map(z=>z.toString(2).padStart(8,'0')).join('');let pos=0;const t=l=>{const z=parseInt(s.slice(pos,pos+l),2);pos+=l;return z},out=[];let txt=''
 for(;;){const modo=t(4);if(!modo||pos>=s.length)break;if(modo===4){const l=t(v<10?8:16);const by=[];for(let i=0;i<l;i++)by.push(t(8));txt+=Buffer.from(by).toString()}else if(modo===2){const l=t(v<10?9:11),A='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';for(let i=0;i<l>>1;i++){const z=t(11);txt+=A[Math.floor(z/45)]+A[z%45]}if(l%2)txt+=A[t(6)]}else if(modo===1){const l=t(v<10?10:12);let r=l;while(r>=3){txt+=String(t(10)).padStart(3,'0');r-=3}if(r===2)txt+=String(t(7)).padStart(2,'0');if(r===1)txt+=t(4)}else throw Error('modo '+modo)}
 return {texto:txt,version:v,mm:(b-a+1)/300*25.4}
}
