// QA HU-04 (APO-17) · API compilada de dev 73a787f0, PostgreSQL con RLS y servidor en UTC (como el contenedor).
const q=require('./lib.cjs'),{sql,pide,sesion,consumo,de,E}=q,ExcelJS=q.req('exceljs')
const XLSX='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';let su
const libro=async b=>{const w=new ExcelJS.Workbook();await w.xlsx.load(b);return w.worksheets[0]}
const excel=async mes=>{const r=await pide(su,'/consumo/empresas/exportar?mes='+mes);expect(r.s).toBe(200);return{r,h:await libro(r.b)}}
const celdas=(h,n)=>Array.from({length:8},(_,i)=>h.getRow(n).getCell(i+1).value)
beforeAll(async()=>{su=await sesion('super.qa')});afterAll(q.cerrar)
describe('CP-1089 · CA-01 tokens y costo por empresa del mes elegido',()=>{
 test('B y C suman exactamente sus registros de noviembre',async()=>{const j=await consumo(su,'2026-11');expect(de(j,'B')).toMatchObject({tokensEntrada:400,tokensSalida:100,tokensTotales:500,costoEstimadoUsd:0.000900123456});expect(de(j,'C')).toMatchObject({tokensEntrada:800,tokensSalida:200,tokensTotales:1000,costoEstimadoUsd:0.0018})})
 test('los totales son la suma de las filas',async()=>{const j=await consumo(su,'2026-11');for(const k of ['tokensEntrada','tokensSalida','tokensTotales','costoEstimadoUsd','almacenamientoBytes'])expect(j.totales[k]).toBeCloseTo(j.empresas.reduce((s,e)=>s+e[k],0),9)})
 test('otro mes no arrastra datos: septiembre en cero',async()=>{const j=await consumo(su,'2026-09');expect(j.totales).toMatchObject({tokensTotales:0,costoEstimadoUsd:0});expect(j.mes).toBe('2026-09')})
})
describe('CP-1090 · CA-01 el mes se corta en hora de Perú, como los créditos de HU-03',()=>{
 test('lo usado el 31/10 a las 23:30 (Perú) cuenta en octubre',async()=>expect(de(await consumo(su,'2026-10'),'A').tokensTotales).toBe(7700))
 test('lo usado el 30/11 a las 20:00 (Perú) cuenta en noviembre',async()=>expect(de(await consumo(su,'2026-11'),'A').tokensTotales).toBe(1250+6200+9900))
 test('lo usado el 31/12/2025 a las 21:00 (Perú) cuenta en diciembre de 2025',async()=>expect(de(await consumo(su,'2025-12'),'A').tokensTotales).toBe(3300))
})
describe('CP-1091 · CA-01 los GB corresponden al mes elegido',()=>{
 test('empresa A: septiembre 0 GB, octubre y noviembre 2,5 GB, diciembre 3,75 GB',async()=>{const v=[];for(const m of ['2026-09','2026-10','2026-11','2026-12'])v.push(de(await consumo(su,m),'A').almacenamientoGb);expect(v).toEqual([0,2.5,2.5,3.75])})
})
describe('CP-1092 · CA-01 los GB actuales coinciden con Empresas (HU-03)',()=>{
 test('mismo valor que «Plan y uso» y sin contar los cancelados',async()=>{const j=await consumo(su,'2026-12'),u=(await pide(su,'/empresas/uso')).j,lista=Array.isArray(u)?u:Object.values(u).find(Array.isArray)??u;console.log(JSON.stringify(lista).slice(0,600));for(const k of ['A','B','C','D']){const x=(Array.isArray(lista)?lista:[]).find(e=>(e.empresaId??e.id)===E[k]);const n=JSON.stringify(x??u);expect(n).toContain(String(de(j,k).almacenamientoBytes))}expect(de(j,'A').almacenamientoBytes).toBe(3750000000)})
})
describe('CP-1093 · Detalle 1 una llamada por el AiGateway llega al panel',()=>{
 test('el costo sube lo mismo que registró la llamada y la fila es de la empresa que la hizo',async()=>{const adm=await sesion('admin.demo','minera-demo'),mes='2026-12',a=await consumo(su,mes),n0=(await sql('select count(*)::int n from usos_ia_modelo'))[0].n
  const r=await pide(adm,'/capacitaciones/propuestas-ia/vista-previa','POST',{tema:'Bloqueo de energía'});expect([r.s,r.j?.message]).toEqual([200,undefined])
  const f=(await sql('select * from usos_ia_modelo order by creado_en desc limit 1'))[0];expect((await sql('select count(*)::int n from usos_ia_modelo'))[0].n).toBe(n0+1);expect(f.empresa_id).toBe(E.A);expect([f.tokens_entrada,f.tokens_salida,f.tokens_cache_lectura,f.tokens_cache_escritura,Number(f.costo_usd)]).toEqual([1000,500,20000,3000,0.00925])
  const d=await consumo(su,mes);expect(de(d,'A').costoEstimadoUsd-de(a,'A').costoEstimadoUsd).toBeCloseTo(0.00925,9);expect(de(d,'A').tokensEntrada-de(a,'A').tokensEntrada).toBeGreaterThanOrEqual(1000);expect(de(d,'B')).toEqual(de(a,'B'))})
 test('la cantidad de tokens incluye los de caché, que sí se cobran (julio, empresa B: 100 + 50 + 40 000)',async()=>{const x=de(await consumo(su,'2026-07'),'B');expect(x.costoEstimadoUsd).toBeCloseTo(0.00435,9);expect(x.tokensTotales).toBe(40150)})
})
describe('CP-1094 · CA-01 casos límite de empresas y cantidades',()=>{
 test('aparecen todas las empresas, también la suspendida y la que no tiene consumo, ordenadas',async()=>{const j=await consumo(su,'2026-11');expect(j.empresas).toHaveLength(4);expect(de(j,'D')).toMatchObject({tokensTotales:0,costoEstimadoUsd:0,almacenamientoBytes:0});expect(de(j,'C').empresa).toContain('Áridos Ñandú')})
 test('sumas mayores de 2 147 483 647 tokens',async()=>{const x=de(await consumo(su,'2026-08'),'A');expect([x.tokensEntrada,x.tokensSalida,x.tokensTotales]).toEqual([4000000000,147483647,4147483647]);expect(x.costoEstimadoUsd).toBeCloseTo(4737.418235,6)})
 test('mes futuro: 200 con ceros de IA',async()=>expect((await consumo(su,'2027-06')).totales.tokensTotales).toBe(0))
})
describe('CP-1095 · CA-01 meses inválidos',()=>{
 test.each(['','?mes=','?mes=2026-13','?mes=2026-00','?mes=2026-1','?mes=2026-11-05','?mes=diciembre','?mes=1999-12','?mes=9999-01','?mes=2026-11%27%20or%201=1','?mes=2026-11&mes=2026-12','?mes[a]=1'])('%s → 400 en español, sin detalles internos',async s=>{for(const u of ['/consumo/empresas','/consumo/empresas/exportar']){const r=await pide(su,u+s);expect([u,r.s,r.j?.message]).toEqual([u,400,'Selecciona un mes válido en formato AAAA-MM.'])}})
})
describe('CP-1096 · CA-02 el Excel trae la misma información que el panel',()=>{
 test.each(['2026-11','2026-08'])('%s: filas, orden y totales iguales',async mes=>{const j=await consumo(su,mes),{r,h}=await excel(mes);expect(r.h.get('content-type')).toContain(XLSX);expect(r.h.get('content-disposition')).toContain(`consumo-ia-${mes}.xlsx`);expect(r.b.subarray(0,2).toString()).toBe('PK')
  expect(celdas(h,1)).toEqual(['Empresa','RUC','Mes de IA','Tokens de entrada','Tokens de salida','Tokens totales','Costo estimado (USD)','Almacenamiento actual (GB)'])
  j.empresas.forEach((e,i)=>expect(celdas(h,i+2)).toEqual([e.empresa,e.ruc,mes,e.tokensEntrada,e.tokensSalida,e.tokensTotales,e.costoEstimadoUsd,e.almacenamientoGb]))
  const t=celdas(h,j.empresas.length+2),x=j.totales;expect([t[0],t[3],t[4],t[5],t[6],t[7]]).toEqual(['TOTAL',x.tokensEntrada,x.tokensSalida,x.tokensTotales,x.costoEstimadoUsd,x.almacenamientoGb])})
})
describe('CP-1097 · CA-02 casos límite del Excel',()=>{
 test('un nombre que empieza con «=» queda como texto, no como fórmula; tildes intactas',async()=>{const {h}=await excel('2026-11'),n=[2,3,4,5].map(i=>h.getRow(i).getCell(1));const f=n.find(c=>String(c.value).startsWith('=1+1'));expect(typeof f.value).toBe('string');expect(f.formula).toBeUndefined();expect(n.some(c=>c.value==='Áridos Ñandú & Cía. S.A.C. (ficticia)')).toBe(true)})
 test('la hora de consulta está en hora de Perú',async()=>{const antes=Date.now(),{h}=await excel('2026-11'),t=String(h.lastRow.getCell(1).value),m=/consultado: (\d+)\/(\d+)\/(\d+), (\d+):(\d+):(\d+)\s*(a|p)?/i.exec(t);const hh=(+m[4]%12)+(/p/i.test(m[7]??'')?12:0);const visto=Date.UTC(+m[3],+m[2]-1,+m[1],m[7]?hh:+m[4],+m[5],+m[6]),peru=antes-5*3600e3;expect({texto:t,diferenciaHoras:Math.round((visto-peru)/3600e3)}).toEqual({texto:t,diferenciaHoras:0})})
})
describe('CP-1098 · Seguridad: solo el superadministrador',()=>{
 test.each([['sin sesión',null,null,401],['administrador A','admin.demo','minera-demo',403],['supervisor A','supervisor.demo','minera-demo',403],['trabajador A','operario.demo','minera-demo',403],['administrador B','admin.b','qa-empresa-b',403]])('%s: consulta y exportación bloqueadas, sin datos',async(_,u,s,c)=>{const k=u&&await sesion(u,s);for(const p of ['/consumo/empresas','/consumo/empresas/exportar']){const r=await pide(k,p+'?mes=2026-11');expect([p,r.s]).toEqual([p,c]);expect(r.b.toString()).not.toMatch(/tokens|Cordillera|razon/i)}})
 test('cookie alterada → 401; respuestas sin caché compartida',async()=>{expect((await pide(su.replace(/(apollo_access=.{20})./,'$1x'),'/consumo/empresas?mes=2026-11')).s).toBe(401);for(const p of ['','/exportar'])expect((await pide(su,`/consumo/empresas${p}?mes=2026-11`)).h.get('cache-control')).toBe('private, no-store')})
})
