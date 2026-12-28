// QA HU-57 R3 · CP-1001 (re-testing de DEF-215, mismos textos que en HU-56 R5) y CP-1120 (bordes). Uso: node retest.cjs 1001|1120
const L=require('./lib.cjs'),A=process.argv[2]==='1120'?'admin.b':'admin.a',{N,C}=L,sp=s=>s.replace(/\s+/g,'')
const corta=(s,n)=>{let r=s.slice(0,n);return r.endsWith(' ')||r.startsWith(' ')?r.trim().padEnd(n,'a'):r}
async function medir(cp,k,firmas,ids){const p=await L.leer(await (async()=>{const b=await L.previa(A);L.guardar(b,`${cp.toLowerCase()}-${k}`);return b})()),bl=L.bloques(p)
 let todo=p.paginas===1&&bl.length===firmas.length,minN=99,minC=99,aire=99,corte=false,completo=true,ancho=true
 bl.forEach(({raya,filas},i)=>{const s=filas.map(f=>f.t).join('');corte||=s.includes('…');completo&&=sp(s)===sp(firmas[i][0]+firmas[i][1]);aire=Math.min(aire,...filas.map(f=>f.y-0.21*f.size-p.pie));minN=Math.min(minN,filas[0].size);minC=Math.min(minC,filas.at(-1).size)})
 // Líneas del bloque sin encimarse entre sí
 const enc=bl.some(({filas})=>filas.some((f,i)=>i&&filas[i-1].y-f.y<f.size*0.9)),bajo=p.textos.filter(t=>t.y<p.pie).map(t=>t.t)
 const libre=bajo.length===2&&bajo.some(t=>t.startsWith('Código:'))&&bajo.some(t=>/^https?:/.test(t))
 L.ok(cp,k,todo&&completo&&!corte&&aire>0&&!enc&&libre,`completo ${completo?'sí':'NO'}${corte?' (cortado con «…»)':''} · aire sobre la raya ${aire.toFixed(1)} pt · letra nombre ${minN} / cargo ${minC} pt · bajo la raya solo código y enlace: ${libre?'sí':'NO'}`)}
;(async()=>{const a=await L.firmante(A,'P1','X'),b=await L.firmante(A,'P2','X'),U=s=>s.toUpperCase(),q=process.argv[2]
 const caso=async(cp,k,n,c,dos=true)=>{for(const i of dos?[a,b]:[a])await L.editar(A,i,n,c);await L.elegir(A,dos?[a,b]:[a]);await medir(cp,k,dos?[[n,c],[n,c]]:[[n,c]])}
 if(q==='1001')for(const[k,n,c]of[['48-75',48,75],['48-103',48,103],['63-103',63,103],['110-110',110,110]])await caso('CP-1001',k,N.slice(0,n).trim(),C.slice(0,c).trim())
 else{for(const[m,f]of[['minusculas',s=>s],['MAYUSCULAS',U]])for(const n of[100,110,120,135,150])for(const d of[true,false])await caso('CP-1120',`${n}-${m}-${d?'2firmas':'1firma'}`,corta(f(N),n),corta(f(C),n),d)
  await caso('CP-1120','sin-espacios-150','a'.repeat(150),'e'.repeat(150));await caso('CP-1120','nombre-corto-cargo-150','Ana Paz',corta(C,150));await caso('CP-1120','nombre-150-cargo-corto',corta(N,150),'Gerente')
  await L.editar(A,a,'Ing. Carlos Rojas Díaz','Gerente de Seguridad');await L.editar(A,b,corta(N,150),corta(C,150));await L.elegir(A,[a,b]);await medir('CP-1120','corto-y-largo-juntos',[['Ing. Carlos Rojas Díaz','Gerente de Seguridad'],[corta(N,150),corta(C,150)]])
  const r=await L.pedir(A,'PATCH','/firmas/'+a,await(async()=>{const f=new FormData();f.append('nombre','a'.repeat(151));return f})());L.ok('CP-574 y CP-1120','151 caracteres se rechaza',r.status===400,`${r.status} ${JSON.stringify(r.cuerpo.message??r.cuerpo)}`)}
 await L.elegir(A,[])
 if(q==='1120'){const f=L.guardar(await L.previa(A),'regresion-previa-sin-logo-ni-firmantes'),t=L.texto(f);L.ok('CP-572 y CP-573','empresa sin logo ni firmantes: razón social y firma institucional',t.includes('BÓRAX ÑANDÚ QA S.A.')&&t.includes('Firma institucional'))}
 for(const i of[a,b])await L.pedir(A,'DELETE','/firmas/'+i);L.fin()})().catch(e=>{console.error(e);process.exit(1)})
