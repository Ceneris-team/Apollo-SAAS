// QA HU-32 (APO-152) R4 · casos nuevos sobre el arreglo de090a39 (DEF-260) · dev 724611c3
const q=require('./lib.cjs'),{empresa,llenar,sugerir}=q
afterAll(q.cerrar)
const con=n=>['Motor con','Bidón de','Derrame de','Filtro de','Tambor de','Mancha de','Bomba de'].map(s=>s+' '+n)
const sale=async(foto,otras,b)=>{const e=await empresa(['sup']);await llenar(e,[foto,...otras].map(x=>[x]));const l=(await sugerir(e.K.sup,b)).j;console.log(`«${b}» →`,l.map(i=>`${i.descripcion} (${i.coincidencia})`).join(' · '));return l.map(i=>i.descripcion)}
describe('CP-1240 · la foto con el nombre exacto sale primera aunque haya 7 más nuevas que comparten una palabra',()=>{
  test.each([['nivel de aceite','Nivel de aceite','aceite'],['Puesto de control','Puesto de control','control'],['Módulo de baterías','Módulo de baterías','baterías']])('«%s»',async(b,x,n)=>expect((await sale(x,con(n),b))[0]).toBe(x))
  test('control: con una palabra que no se ignora sí sale primera',async()=>expect((await sale('Válvula de aceite',con('aceite'),'válvula de aceite'))[0]).toBe('Válvula de aceite'))
})
describe('CP-1241 · frases que empiezan por «foto de» o «imagen de»',()=>{
  const O=['Casco amarillo','Botas de acero','Guantes de cuero','Lentes claros','Escalera de tijera','Montacargas en almacén']
  test.each([['foto de un nivel','Nivel de burbuja'],['imagen de un paso','Señal de paso'],['foto de la cápsula','Cápsula de gas'],['foto de un casco','Casco blanco']])('«%s» encuentra «%s»',async(b,x)=>expect(await sale(x,x==='Casco blanco'?O.slice(1):O,b)).toContain(x))
})
