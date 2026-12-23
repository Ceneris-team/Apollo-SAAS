// Lector de QR propio (sin dependencias nuevas): localiza el QR en la imagen del PDF, muestrea módulos, quita la máscara y decodifica en modo byte.
const {execFileSync}=require('child_process'),path=require('path'),fs=require('fs')
const api='C:/Proyectos/APOLO/Apollo-SAAS/apps/api/package.json',req=require('module').createRequire(api),sharp=req('sharp')
const qr=path.dirname(req.resolve('qrcode/package.json'))+'/lib/core/'
const AP=require(qr+'alignment-pattern'),EC=require(qr+'error-correction-code'),MASK=require(qr+'mask-pattern'),FI=require(qr+'format-info'),U=require(qr+'utils'),EL=require(qr+'error-correction-level')
/** Busca los tres patrones de esquina (1:1:3:1:1) en toda la hoja y devuelve la caja del QR en puntos. */
function buscar(osc,W,H){const c=[],prueba=(g,p,max)=>{const r=[0,0,0,0,0];let i=p;if(!g(i))return 0;while(i>=0&&g(i)){r[2]++;i--}while(i>=0&&!g(i)&&r[1]<max){r[1]++;i--}while(i>=0&&g(i)&&r[0]<max){r[0]++;i--}i=p+1;while(g(i)&&r[2]<9*max){r[2]++;i++}const fin=i;while(!g(i)&&r[3]<max){r[3]++;i++}while(g(i)&&r[4]<max){r[4]++;i++}const t=r.reduce((x,y)=>x+y),m=t/7;return m>=2&&[1,1,3,1,1].every((e,k)=>Math.abs(r[k]-e*m)<=e*m*.45)?{m,cen:fin-r[2]/2}:0}
 for(let y=2;y<H;y+=2){let x=0;while(x<W){while(x<W&&!osc(x,y))x++;let e=x;while(e<W&&osc(e,y))e++;if(e-x>=6){const p=(x+e)>>1,h=prueba(i=>i<W&&osc(i,y),p,60);if(h){const v=prueba(i=>i<H&&osc(Math.round(h.cen),i),y,60);if(v&&Math.abs(v.m-h.m)<h.m*.3){const o=c.find(z=>Math.hypot(z.x-h.cen,z.y-v.cen)<3*h.m);if(o)o.n++;else c.push({x:h.cen,y:v.cen,m:(h.m+v.m)/2,n:1})}}}x=e+1}}
 const t=c.sort((p,q)=>q.n-p.n).slice(0,3);if(t.length<3)return null;const m=t.reduce((p,q)=>p+q.m,0)/3,X=t.map(z=>z.x),Y=t.map(z=>z.y);return{x0:Math.min(...X)-3.5*m,x1:Math.max(...X)+3.5*m,y0:Math.min(...Y)-3.5*m,y1:Math.max(...Y)+3.5*m,m}}
module.exports=async (pdf,pag=1)=>{
 const D=600,png=pdf.replace(/\.pdf$/,'')+'_qr'+process.pid; execFileSync('pdftoppm',['-r',''+D,'-f',''+pag,'-l',''+pag,'-gray','-png','-singlefile',pdf,png],{stdio:['ignore','ignore','ignore']})
 const {data,info}=await sharp(png+'.png').greyscale().raw().toBuffer({resolveWithObject:true});fs.unlinkSync(png+'.png')
 const osc=(x,y)=>data[Math.round(y)*info.width+Math.round(x)]<128,q=buscar(osc,info.width,info.height);if(!q)throw Error('no se encontró un QR legible en la hoja '+pag)
 const n=Math.round(((q.x1-q.x0)/q.m-17)/4)*4+17,v=(n-17)/4,a=q.x0,c=q.y0,m=(q.x1-q.x0)/n,M=Array.from({length:n},(_,r)=>Array.from({length:n},(_,k)=>+osc(a+(k+.5)*m,c+(r+.5)*m)))
 const caja=[q.x0,q.y0,q.x1,q.y1].map(z=>z*72/D),mm=(q.x1-q.x0)/D*25.4
 let f=0;const bit=i=>i<6?M[i][8]:i<8?M[i+1][8]:M[n-15+i][8];for(let i=0;i<15;i++)f|=bit(i)<<i
 let nivel,mask;for(const e of [EL.L,EL.M,EL.Q,EL.H])for(let p=0;p<8;p++)if(FI.getEncodedBits(e,p)===f){nivel=e;mask=p}
 if(!nivel)throw Object.assign(Error('formato ilegible'),{caja,mm,v})
 const R=Array.from({length:n},()=>Array(n).fill(0)),res=(r,q,h,l)=>{for(let i=r;i<r+h;i++)for(let j=q;j<q+l;j++)if(i>=0&&j>=0&&i<n&&j<n)R[i][j]=1}
 res(0,0,9,9);res(0,n-8,9,8);res(n-8,0,8,9);res(6,0,1,n);res(0,6,n,1);for(const [r,q] of AP.getPositions(v))res(r-2,q-2,5,5);if(v>=7){res(0,n-11,6,3);res(n-11,0,3,6)}
 const bits=[];let up=true;for(let col=n-1;col>0;col-=2){if(col===6)col--;for(let i=0;i<n;i++){const r=up?n-1-i:i;for(const q of [col,col-1])if(!R[r][q]){const inv=[(i,j)=>(i+j)%2===0,(i,j)=>i%2===0,(i,j)=>j%3===0,(i,j)=>(i+j)%3===0,(i,j)=>(Math.floor(i/2)+Math.floor(j/3))%2===0,(i,j)=>(i*j)%2+(i*j)%3===0,(i,j)=>((i*j)%2+(i*j)%3)%2===0,(i,j)=>((i*j)%3+(i+j)%2)%2===0][mask](r,q);bits.push(M[r][q]^+inv)}}up=!up}
 const total=U.getSymbolTotalCodewords(v),cw=[];for(let i=0;i<total;i++)cw.push(parseInt(bits.slice(i*8,i*8+8).join(''),2))
 const ecT=EC.getTotalCodewordsCount(v,nivel),bl=EC.getBlocksCount(v,nivel),dT=total-ecT,g2=total%bl,g1=bl-g2,s1=Math.floor(dT/bl),B=Array.from({length:bl},()=>[]);let p=0
 for(let i=0;i<s1+1;i++)for(let j=0;j<bl;j++)if(i<(j<g1?s1:s1+1))B[j].push(cw[p++])
 const s=B.flat().map(z=>z.toString(2).padStart(8,'0')).join('');let pos=0;const t=l=>{const z=parseInt(s.slice(pos,pos+l),2);pos+=l;return z},out=[];let txt=''
 for(;;){const modo=t(4);if(!modo||pos>=s.length)break;if(modo===4){const l=t(v<10?8:16);const by=[];for(let i=0;i<l;i++)by.push(t(8));txt+=Buffer.from(by).toString()}else if(modo===2){const l=t(v<10?9:11),A='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';for(let i=0;i<l>>1;i++){const z=t(11);txt+=A[Math.floor(z/45)]+A[z%45]}if(l%2)txt+=A[t(6)]}else if(modo===1){const l=t(v<10?10:12);let r=l;while(r>=3){txt+=String(t(10)).padStart(3,'0');r-=3}if(r===2)txt+=String(t(7)).padStart(2,'0');if(r===1)txt+=t(4)}else throw Error('modo '+modo)}
 return {texto:txt,version:v,mm,modulo:mm/n,caja}
}
