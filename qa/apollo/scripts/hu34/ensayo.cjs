// QA HU-34 · ensayo de las correcciones sugeridas (DEF-232, 233 y 234) SIN tocar el repo: copia del cliente compilado en QA_TMP y parche en memoria de la API.
const fs=require('fs'),path=require('path'),R=path.resolve(__dirname,'../../../..')
const cambia=(t,a,b)=>{if(t.split(a).length!==2)throw Error(`se esperaba 1 vez: ${a.slice(0,80)} (${t.split(a).length-1})`);return t.replace(a,()=>b)}
exports.api=()=>{const o=require.extensions['.js'];require.extensions['.js']=(m,f)=>{if(!f.endsWith(path.join('juegos','juegos.service.js')))return o(m,f);const t=cambia(fs.readFileSync(f,'utf8'),'const previo = mapaAnteriores.get(espacio.id);','const previo = mapaAnteriores.get(espacio.id);\n        if (previo && previo.descripcion !== espacio.descripcion) return espacio;');console.log('ENSAYO DEF-233 aplicado en memoria');m._compile(t,f)}}
if(require.main===module){const D=process.env.QA_TMP+'/ensayo/dist';fs.rmSync(D,{recursive:true,force:true});fs.cpSync(R+'/apps/client/dist',D,{recursive:true});const A=D+'/assets/',f=n=>A+fs.readdirSync(A).find(x=>x.startsWith(n+'-')&&x.endsWith('.js')),edita=(n,...p)=>{let t=fs.readFileSync(f(n),'utf8');for(const [a,b] of p)t=cambia(t,a,b);fs.writeFileSync(f(n),t)}
// DEF-232: en el juego la tarjeta muestra todo el texto y crece; la miniatura del creador (sin className) sigue recortada
const s=fs.readFileSync(f('TarjetaSoloTexto'),'utf8'),v=s.match(/className:(\w+)\}\)\{/)[1]
edita('TarjetaSoloTexto',['className:"line-clamp-3 break-words',`className:(${v}?"":"line-clamp-3 ")+"break-words`])
const j=fs.readFileSync(f('JuegoTrabajadorPage'),'utf8'),k=j.match(/className:"aspect-\[4\/3\] w-full overflow-hidden bg-ds-surface-subtle",children:(\w+)\.imagenUrl/)[1],m=j.match(new RegExp(`e\\.jsx\\((\\w+),\\{descripcion:${k}\\.descripcion\\}\\)`)) 
edita('JuegoTrabajadorPage',['className:"aspect-[4/3] w-full overflow-hidden bg-ds-surface-subtle"',`className:"aspect-[4/3] w-full bg-ds-surface-subtle"+(${k}.imagenUrl?" overflow-hidden":" grid")`],[m[0],m[0].replace('descripcion})','descripcion,className:"h-auto gap-3"})')])
// DEF-234
edita('ImagenesJuegosPage',['o instanceof Error?o.message:"No se pudo marcar el espacio como solo texto."','o instanceof TypeError?"Sin conexión. Comprueba tu conexión de red y vuelve a intentarlo.":o instanceof Error?o.message:"No se pudo marcar el espacio como solo texto."'])
console.log('copia lista en',D)}
