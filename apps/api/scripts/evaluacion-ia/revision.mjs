import { renderActividades } from '../../../client/scripts/render-actividades.mjs'
import { writeFile } from 'node:fs/promises'
import { cargarReferencias, casosRevision } from './real.mjs'
const datos = await casosRevision(await cargarReferencias())
const actividades = await renderActividades(datos)
const pagina = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Apollo · Revisión de actividades</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f2f6f6;color:#142f40;font:16px/1.55 system-ui}header{background:#102c40;color:white}header div,main{max-width:1100px;margin:auto;padding:24px}header div,nav,footer{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
h1{font-size:clamp(23px,4vw,34px);letter-spacing:-.04em;margin:18px 0}h2{font-size:21px;line-height:1.3}nav{justify-content:flex-start}section{display:grid;grid-template-columns:1.1fr 1fr;gap:24px;align-items:start}article{background:white;padding:24px;border:1px solid #d9e4e6;border-radius:14px}a,small{color:#006f64;font-weight:650}button{background:white;color:#14344a;padding:10px 15px;font:inherit;font-weight:600;border:1px solid #b8cbd2;border-radius:9px;cursor:pointer}button[aria-pressed=true],#save{background:#00695e;color:white;border-color:#00695e}button:disabled{opacity:.48;cursor:default}button.done{border-bottom:4px solid #008673}footer{padding:24px 0}#body{white-space:pre-line}#choices p{padding:12px;border:1px solid #d8e1e4;border-radius:7px}#choices .key{background:#eef4fc;border-color:#82acce}#hint{font-size:14px} @media(max-width:760px){section{grid-template-columns:1fr}main{padding:14px}article{padding:16px}}

#choices .ht18-etiqueta{display:inline-flex;align-items:center;gap:10px}#choices svg{flex:none;color:#00695e}
#choices .alternativa,#choices li{padding:12px;border:1px solid #d8e1e4;border-radius:9px;margin:9px 0}#choices ol{padding:0;list-style:none}
#choices .key{border-color:#82acce}#choices strong{font-size:13px;color:#124e85;display:block;margin-top:4px}
#choices h3{font-size:17px;margin:20px 0 10px}#choices p{font-size:14px;padding:0;border:none;margin:8px 0;color:#345363}
#choices small{font-size:14px}
</style>
<header><div><b>APOLLO  /  CALIBRACIÓN DEL JUEZ</b><span id="count"></span></div></header>
<main><nav></nav><h1></h1><section><article><small>MATERIAL DEL CURSO</small><p id="body"></p><a target="_blank" rel="noopener">Abrir material original de Apollo ↗</a></article>
<article><small>REVISIÓN HUMANA</small><h2></h2><div id="choices"></div>
<p>Acepta solo si hay claridad y respaldo en el material. Para selección múltiple deben estar marcadas todas y solo las opciones válidas. En juegos, comprueba cada asociación, orden, consecuencia y explicación. Revisa si los iconos representan el texto y si sugieren la respuesta.</p>
<nav><button id="yes">Aceptar</button><button id="no">Rechazar</button></nav>
<p id="hint">Revisa los diez casos. El archivo requiere ejemplos aceptados y rechazados. Si todos merecen la misma calificación, revisa el conjunto antes de calibrar.</p></article></section>
<footer><button id="prev">← Anterior</button><button id="next">Siguiente →</button><button id="save">Descargar calibracion.json</button></footer></main>
${actividades.map((html, i) => '<template id="actividad-' + i + '">' + html + '</template>').join('')}
<script>
const datos=${JSON.stringify(datos.map(({ pregunta, ...resto }) => ({ ...resto, pregunta: { templateId: pregunta.templateId, questionText: pregunta.questionText } }))).replaceAll('<', '\\u003c')};
const el=s=>document.querySelector(s);let i=0
function mostrar(n){
 if(n!==i)window.scrollTo(0,0)
 i=n;const r=datos[i],p=r.pregunta
 el('#count').textContent=datos.filter(c=>c.aceptada!==null).length+' de 10 revisadas'
 el('nav').replaceChildren(...datos.map((c,k)=>{const b=document.createElement('button');b.textContent=k+1;b.className=c.aceptada===null?'':'done';b.setAttribute('aria-pressed',k===i);b.onclick=()=>mostrar(k);return b}))
 el('h1').textContent=r.titulo;el('#body').textContent=r.material;el('a').href=r.archivo;el('h2').textContent=(p.questionText?'Pregunta del curso':null)||({classify_blocks:'Clasifica las tarjetas',match_pairs:'Relaciona cada pareja',true_false:'Verifica las afirmaciones',decision_scenario:'Evalúa la decisión',drag_drop_blocks:'Comprueba el orden de los pasos'})[p.templateId]
 el('#choices').replaceChildren(el('#actividad-'+n).content.cloneNode(true))
 el('#prev').disabled=i===0;el('#next').disabled=i===datos.length-1
 el('#yes').setAttribute('aria-pressed',r.aceptada===true);el('#no').setAttribute('aria-pressed',r.aceptada===false)
 el('#save').disabled=datos.some(c=>c.aceptada===null)||new Set(datos.map(c=>c.aceptada)).size<2
}
el('#prev').onclick=()=>mostrar(i-1);el('#next').onclick=()=>mostrar(i+1)
el('#yes').onclick=()=>{datos[i].aceptada=true;mostrar(i)}
el('#no').onclick=()=>{datos[i].aceptada=false;mostrar(i)}
el('#save').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(datos.map(({id,sha256,aceptada})=>({id,sha256,aceptada})),null,2)],{type:'application/json'}));a.download='calibracion.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
mostrar(0)
</script></html>`
await writeFile(new URL('../../../../docs/ht16/revision.html', import.meta.url), pagina)
