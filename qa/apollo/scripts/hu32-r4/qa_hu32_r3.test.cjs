// QA HU-32 (APO-152) R3 · casos nuevos sobre el arreglo 295c77c (DEF-251) · dev 724611c3
const q=require('./lib.cjs'),{empresa,llenar,sugerir,sql}=q
afterAll(q.cerrar)
const OTROS=['Casco amarillo','Botas de acero','Guantes de cuero','Lentes claros','Escalera de tijera','Montacargas en almacén'].map(x=>[x])
const banco=async(...f)=>{const e=await empresa(['sup']);await llenar(e,[...f.map(x=>[x]),...OTROS]);return e}
const primera=async(e,b)=>{const r=await sugerir(e.K.sup,b),p=r.j[0];console.log(`«${b}» →`,p.descripcion,'· coincide:',p.coincidencia);return[p.descripcion,p.coincidencia]}
describe('CP-1150 · palabras que la búsqueda aún ignora',()=>{
  test.each([['paso','Señal de paso'],['puesto','Puesto de control'],['objetos','Caída de objetos'],['Etapa','Etapa de voladura'],['captura','Captura de polvo']])('sola: «%s» encuentra «%s»',async(b,x)=>expect(await primera(await banco(x),b)).toEqual([x,true]))
  test.each([['pasos','Señal de paso'],['puestos','Puesto de control'],['objeto','Caída de objetos']])('singular o plural: «%s» encuentra «%s»',async(b,x)=>expect(await primera(await banco(x),b)).toEqual([x,true]))
  test.each([['el paso','Señal de paso'],['puesto de vigilancia','Puesto de control'],['foto de un puesto','Puesto de control']])('en frase: «%s» encuentra «%s»',async(b,x)=>expect(await primera(await banco(x),b)).toEqual([x,true]))
  test.each([['niveles','Nivel de burbuja'],['nivel de aceite','Nivel de burbuja'],['foto de una pantalla','Pantalla facial'],['los módulos','Módulo de andamio'],['Cápsulas','Cápsula de gas']])('las 4 palabras de DEF-251 en otras formas: «%s» encuentra «%s»',async(b,x)=>expect(await primera(await banco(x),b)).toEqual([x,true]))
  test('negativo: «volcán» y «foto» no presentan fotos como parecidas',async()=>{const e=await banco('Nivel de burbuja');for(const b of ['volcán','foto','imagen'])expect((await sugerir(e.K.sup,b)).j.some(i=>i.coincidencia)).toBe(false)})
})
describe('CP-1151 · foto nueva y foto guardada antes del arreglo',()=>{
  test.each([['nivel','Nivel de burbuja'],['módulo','Módulo de andamio'],['cápsula','Cápsula de gas'],['pantalla','Pantalla facial']])('foto nueva guarda la etiqueta «%s»',async(b,x)=>{const e=await empresa(['sup']);const [f]=await llenar(e,[[x]]);expect(f.etiquetas).toContain(b)})
  test('foto antigua con etiquetas sin «nivel» se encuentra por su descripción',async()=>{const e=await banco('Nivel de burbuja');await sql("update imagenes_banco set etiquetas='{burbuja}' where empresa_id=$1 and descripcion='Nivel de burbuja'",[e.id]);expect(await primera(e,'nivel')).toEqual(['Nivel de burbuja',true])})
  test('OBS-176 informativo: cómo se ve la foto antigua',async()=>{const e=await banco('Polvo químico');await sql("update imagenes_banco set etiquetas='{polvo,quimico,pxl}' where empresa_id=$1 and descripcion='Polvo químico'",[e.id]);const p=(await sugerir(e.K.sup,'químico')).j[0];console.log('etiquetas visibles de la foto antigua:',p.etiquetas);expect(p.descripcion).toBe('Polvo químico')})
})
describe('CP-1152 · pedidos de la IA que incluyen «nivel», «módulo», «cápsula» o «pantalla»',()=>{
  const RUIDO=['Nivel de burbuja','Nivel de aceite','Módulo de andamio','Módulo solar','Cápsula de gas','Pantalla facial','Pantalla de control'].map(x=>[x])
  test.each([['Foto de un extintor cargado a nivel del piso; se usa en este módulo.','Extintor rojo'],['Foto de un casco sobre la mesa; se usa en la cápsula de protección.','Casco blanco'],['Captura de pantalla del detector portátil; se usa en el módulo de gases.','Detector de gases'],['Foto de un arnés a nivel del pecho; se usa en el paso de altura.','Arnés de cuerpo completo'],['Foto del tablero con el candado puesto; se usa en el módulo de bloqueo.','Tablero principal']])('«%s» sugiere «%s» entre las 6',async(b,x)=>{const e=await empresa(['sup']);await llenar(e,[[x],...RUIDO]);const l=(await sugerir(e.K.sup,b)).j.map(i=>i.descripcion);console.log('puesto',l.indexOf(x)+1,'·',l);expect(l).toContain(x)})
})
