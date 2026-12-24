# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: ui.spec.cjs >> CP-1013 DEF-188 escenario nuevo escrito a mano y nunca guardado: generar pide confirmación @movil
- Location: ui.spec.cjs:20:1

# Error details

```
Error: diálogos de confirmación

expect(received).toBe(expected) // Object.is equality

Expected: 1
Received: 0
```

# Page snapshot

```yaml
- generic [ref=f2e2]:
  - main [ref=f2e3]:
    - link "Volver a las cápsulas" [ref=f2e4] [cursor=pointer]:
      - /url: /supervisor/capacitaciones/9f7213f1-8b2e-4949-8585-262b3fa74c7c/capsulas
    - heading "Configurar juego" [level=1] [ref=f2e5]
    - status [ref=f2e6]: Escenario generado
    - generic [ref=f2e7]:
      - paragraph [ref=f2e8]: "Capacitación: Borrador"
      - paragraph [ref=f2e9]: "Juego: Borrador · Editable"
    - generic [ref=f2e10]:
      - generic [ref=f2e11]:
        - text: Situación o tema para generar
        - textbox "Situación o tema para generar" [ref=f2e12]:
          - /placeholder: Ej. Enchufe dañado antes de iniciar una tarea
          - text: UI pisa lo escrito
      - button "Generar escenario con IA" [ref=f2e13] [cursor=pointer]
    - group [ref=f2e14]:
      - generic [ref=f2e15]:
        - generic [ref=f2e16]:
          - heading "Escenario de decisión" [level=2] [ref=f2e17]
          - paragraph [ref=f2e18]: Plantea situaciones con distintas decisiones.
        - generic [ref=f2e19]:
          - generic [ref=f2e20]:
            - text: Puntos por acierto
            - spinbutton "Puntos por acierto" [ref=f2e21]: "1"
          - generic [ref=f2e22]:
            - text: Puntaje mínimo
            - spinbutton "Puntaje mínimo" [ref=f2e23]: "1"
        - generic [ref=f2e24]:
          - generic [ref=f2e25]:
            - text: Puntaje mínimo configurado
            - strong [ref=f2e26]: "1"
          - generic [ref=f2e27]:
            - text: Puntaje máximo alcanzable
            - strong [ref=f2e28]: "2"
        - generic [ref=f2e29]:
          - checkbox "Exigir que se complete toda la actividad" [checked] [ref=f2e30]
          - text: Exigir que se complete toda la actividad
      - generic [ref=f2e31]:
        - region "Opciones del juego" [ref=f2e32]:
          - generic [ref=f2e33]:
            - generic [ref=f2e34]:
              - heading "Opciones de respuesta" [level=2] [ref=f2e35]
              - paragraph [ref=f2e36]: Agrega las decisiones posibles y selecciónalas en cada situación.
            - button "Agregar opción" [ref=f2e37] [cursor=pointer]
          - generic [ref=f2e39]:
            - article [ref=f2e40]:
              - generic [ref=f2e41]:
                - generic [ref=f2e42]: Opción 1
                - button "Eliminar opción 1" [ref=f2e43] [cursor=pointer]
              - generic [ref=f2e47]:
                - text: Opción 1
                - textbox "Opción 1" [ref=f2e48]: Desconectar el equipo y avisar al supervisor
              - generic [ref=f2e49]:
                - text: Consecuencia de opción 1
                - textbox "Consecuencia de opción 1" [ref=f2e50]: El equipo queda fuera de servicio y nadie se expone a una descarga.
              - generic [ref=f2e51]:
                - text: Icono (opcional)
                - combobox "Icono (opcional)" [ref=f2e52]:
                  - option "Sin icono" [selected]
                  - option "Casco"
                  - option "Protección auditiva"
                  - option "Gafas"
                  - option "Vista"
                  - option "Mano"
                  - option "Oído"
                  - option "Seguridad"
                  - option "Candado"
                  - option "Encendido"
                  - option "Electricidad"
                  - option "Sin energía"
                  - option "Advertencia"
                  - option "Correcto"
                  - option "Incorrecto"
                  - option "Documento"
                  - option "Herramienta"
            - article [ref=f2e53]:
              - generic [ref=f2e54]:
                - generic [ref=f2e55]: Opción 2
                - button "Eliminar opción 2" [ref=f2e56] [cursor=pointer]
              - generic [ref=f2e60]:
                - text: Opción 2
                - textbox "Opción 2" [ref=f2e61]: Usar el enchufe con cuidado
              - generic [ref=f2e62]:
                - text: Consecuencia de opción 2
                - textbox "Consecuencia de opción 2" [ref=f2e63]: Puedes recibir una descarga eléctrica o provocar un incendio.
              - generic [ref=f2e64]:
                - text: Icono (opcional)
                - combobox "Icono (opcional)" [ref=f2e65]:
                  - option "Sin icono" [selected]
                  - option "Casco"
                  - option "Protección auditiva"
                  - option "Gafas"
                  - option "Vista"
                  - option "Mano"
                  - option "Oído"
                  - option "Seguridad"
                  - option "Candado"
                  - option "Encendido"
                  - option "Electricidad"
                  - option "Sin energía"
                  - option "Advertencia"
                  - option "Correcto"
                  - option "Incorrecto"
                  - option "Documento"
                  - option "Herramienta"
            - article [ref=f2e66]:
              - generic [ref=f2e67]:
                - generic [ref=f2e68]: Opción 3
                - button "Eliminar opción 3" [ref=f2e69] [cursor=pointer]
              - generic [ref=f2e73]:
                - text: Opción 3
                - textbox "Opción 3" [ref=f2e74]: Cubrir el enchufe con cinta aislante
              - generic [ref=f2e75]:
                - text: Consecuencia de opción 3
                - textbox "Consecuencia de opción 3" [ref=f2e76]: El daño sigue oculto y otro trabajador puede usarlo sin saberlo.
              - generic [ref=f2e77]:
                - text: Icono (opcional)
                - combobox "Icono (opcional)" [ref=f2e78]:
                  - option "Sin icono" [selected]
                  - option "Casco"
                  - option "Protección auditiva"
                  - option "Gafas"
                  - option "Vista"
                  - option "Mano"
                  - option "Oído"
                  - option "Seguridad"
                  - option "Candado"
                  - option "Encendido"
                  - option "Electricidad"
                  - option "Sin energía"
                  - option "Advertencia"
                  - option "Correcto"
                  - option "Incorrecto"
                  - option "Documento"
                  - option "Herramienta"
        - region "Elementos y soluciones" [ref=f2e79]:
          - generic [ref=f2e80]:
            - heading "Situaciones y decisiones" [level=2] [ref=f2e81]
            - button "Agregar situación" [ref=f2e82] [cursor=pointer]
          - article [ref=f2e84]:
            - generic [ref=f2e85]:
              - heading "Situación 1" [level=3] [ref=f2e86]
              - generic [ref=f2e87]:
                - button "Subir elemento 1" [disabled] [ref=f2e88]
                - button "Bajar elemento 1" [ref=f2e91] [cursor=pointer]
                - button "Eliminar elemento 1" [ref=f2e94] [cursor=pointer]
            - generic [ref=f2e98]:
              - generic [ref=f2e99]:
                - text: Texto de situación 1
                - textbox "Texto de situación 1" [ref=f2e100]: "Situación (UI pisa lo escrito): ves un enchufe con la carcasa rota. ¿Qué harías?"
              - generic [ref=f2e101]:
                - text: Icono (opcional)
                - combobox "Icono (opcional)" [ref=f2e102]:
                  - option "Sin icono" [selected]
                  - option "Casco"
                  - option "Protección auditiva"
                  - option "Gafas"
                  - option "Vista"
                  - option "Mano"
                  - option "Oído"
                  - option "Seguridad"
                  - option "Candado"
                  - option "Encendido"
                  - option "Electricidad"
                  - option "Sin energía"
                  - option "Advertencia"
                  - option "Correcto"
                  - option "Incorrecto"
                  - option "Documento"
                  - option "Herramienta"
            - group "Respuesta correcta" [ref=f2e103]:
              - generic [ref=f2e105]:
                - generic [ref=f2e106]:
                  - generic [ref=f2e107]:
                    - checkbox "Incluir opción" [checked] [ref=f2e108]
                    - text: Incluir opción
                  - generic [ref=f2e109] [cursor=pointer]:
                    - radio "Desconectar el equipo y avisar al supervisor" [checked] [ref=f2e110]
                    - generic [ref=f2e111]: Desconectar el equipo y avisar al supervisor
                - generic [ref=f2e114]:
                  - generic [ref=f2e115]:
                    - checkbox "Incluir opción" [checked] [ref=f2e116]
                    - text: Incluir opción
                  - generic [ref=f2e117] [cursor=pointer]:
                    - radio "Usar el enchufe con cuidado" [ref=f2e118]
                    - generic [ref=f2e119]: Usar el enchufe con cuidado
                - generic [ref=f2e120]:
                  - generic [ref=f2e121]:
                    - checkbox "Incluir opción" [checked] [ref=f2e122]
                    - text: Incluir opción
                  - generic [ref=f2e123] [cursor=pointer]:
                    - radio "Cubrir el enchufe con cinta aislante" [ref=f2e124]
                    - generic [ref=f2e125]: Cubrir el enchufe con cinta aislante
            - generic [ref=f2e126]:
              - text: Explicación de la respuesta correcta (obligatoria)
              - textbox "Explicación de la respuesta correcta (obligatoria)" [ref=f2e127]: Un enchufe dañado debe retirarse de uso.
          - article [ref=f2e128]:
            - generic [ref=f2e129]:
              - heading "Situación 2" [level=3] [ref=f2e130]
              - generic [ref=f2e131]:
                - button "Subir elemento 2" [ref=f2e132] [cursor=pointer]
                - button "Bajar elemento 2" [disabled] [ref=f2e135]
                - button "Eliminar elemento 2" [ref=f2e138] [cursor=pointer]
            - generic [ref=f2e142]:
              - generic [ref=f2e143]:
                - text: Texto de situación 2
                - textbox "Texto de situación 2" [ref=f2e144]: El supervisor no responde y el trabajo es urgente. ¿Qué harías?
              - generic [ref=f2e145]:
                - text: Icono (opcional)
                - combobox "Icono (opcional)" [ref=f2e146]:
                  - option "Sin icono" [selected]
                  - option "Casco"
                  - option "Protección auditiva"
                  - option "Gafas"
                  - option "Vista"
                  - option "Mano"
                  - option "Oído"
                  - option "Seguridad"
                  - option "Candado"
                  - option "Encendido"
                  - option "Electricidad"
                  - option "Sin energía"
                  - option "Advertencia"
                  - option "Correcto"
                  - option "Incorrecto"
                  - option "Documento"
                  - option "Herramienta"
            - group "Respuesta correcta" [ref=f2e147]:
              - generic [ref=f2e149]:
                - generic [ref=f2e150]:
                  - generic [ref=f2e151]:
                    - checkbox "Incluir opción" [checked] [ref=f2e152]
                    - text: Incluir opción
                  - generic [ref=f2e153] [cursor=pointer]:
                    - radio "Desconectar el equipo y avisar al supervisor" [checked] [ref=f2e154]
                    - generic [ref=f2e155]: Desconectar el equipo y avisar al supervisor
                - generic [ref=f2e158]:
                  - generic [ref=f2e159]:
                    - checkbox "Incluir opción" [checked] [ref=f2e160]
                    - text: Incluir opción
                  - generic [ref=f2e161] [cursor=pointer]:
                    - radio "Usar el enchufe con cuidado" [ref=f2e162]
                    - generic [ref=f2e163]: Usar el enchufe con cuidado
                - generic [ref=f2e164]:
                  - generic [ref=f2e165]:
                    - checkbox "Incluir opción" [checked] [ref=f2e166]
                    - text: Incluir opción
                  - generic [ref=f2e167] [cursor=pointer]:
                    - radio "Cubrir el enchufe con cinta aislante" [ref=f2e168]
                    - generic [ref=f2e169]: Cubrir el enchufe con cinta aislante
            - generic [ref=f2e170]:
              - text: Explicación de la respuesta correcta (obligatoria)
              - textbox "Explicación de la respuesta correcta (obligatoria)" [ref=f2e171]: La urgencia no justifica exponerse.
    - generic [ref=f2e172]:
      - button "Vista previa" [ref=f2e173] [cursor=pointer]
      - button "Guardar borrador" [disabled] [ref=f2e174]
      - button "Enviar a revisión" [ref=f2e175] [cursor=pointer]
    - paragraph [ref=f2e176]: Todos los cambios están guardados. Modifica algún campo para habilitar el guardado.
  - region "Notifications alt+T":
    - list:
      - listitem [ref=f2e177]:
        - button "Close toast" [ref=f2e178] [cursor=pointer]
        - generic [ref=f2e185]: Escenario generado y guardado como borrador
```

# Test source

```ts
  1  | // QA HU-27 R2 · pantalla real (dev 8b0fca7): web 5327 → API 3127 → IA simulada
  2  | const q=require('./lib.cjs'),{test,expect}=require(q.R+'/apps/api/node_modules/playwright/test'),{generar,nuevo,revs,pide}=q
  3  | const ESP={sup:'supervisor',admin:'admin',trab:'trabajador',superadmin:'superadmin'}
  4  | async function entrar(page,k){await page.goto('/login');if(q.sub(k))await page.fill('#subdominio',q.sub(k));await page.fill('#usuario','hu27.'+k);await page.fill('#password',q.sec.clave);await page.click('button[type=submit]');await page.waitForURL(u=>!u.pathname.startsWith('/login'))}
  5  | const abrir=async(page,k,d)=>{await page.goto(`/${ESP[k]}/capacitaciones/${d.c}/capsulas/${d.p}/juego`);await expect(page.getByLabel('Situación o tema para generar')).toBeVisible()}
  6  | const campo=(p,l)=>p.getByRole('textbox',{name:l,exact:true}),tema=(p,t)=>p.getByLabel('Situación o tema para generar').fill(t),btn=p=>p.getByRole('button',{name:/Generar escenario con IA|Generando escenario/})
  7  | const foto=(p,i,n,full=true)=>p.screenshot({path:`${q.EV}/${n}-${i.project.name}.png`,fullPage:full})
  8  | const dialogos=(page,aceptar)=>{const v=[];page.on('dialog',d=>{v.push(d.message());aceptar?d.accept():d.dismiss()});return v}
  9  | const listo=p=>expect(p.getByRole('status').filter({hasText:'Escenario generado'}).first()).toBeVisible({timeout:15000})
  10 | const guardado=p=>expect(p.getByText('Cambios del juego guardados correctamente').first()).toBeVisible()
  11 | 
  12 | test('CP-911 generar desde la pantalla @movil',async({page},i)=>{const d=await nuevo();await entrar(page,'sup');await abrir(page,'sup',d);await expect(btn(page)).toBeDisabled();await tema(page,'   ');await expect(btn(page)).toBeDisabled();await tema(page,'UI enchufe dañado');await btn(page).click();await expect(page.getByRole('button',{name:'Generando escenario…'})).toBeDisabled();await listo(page);for(const l of ['Opción 1','Consecuencia de opción 1','Consecuencia de opción 3','Texto de situación 1','Texto de situación 2'])await expect(campo(page,l)).not.toHaveValue('');await foto(page,i,'cp911')})
  13 | test('CP-912 y CP-918 DEF-189 lo editado se ve en la vista previa, también la consecuencia de la correcta @movil',async({page},i)=>{const d=await nuevo();await generar('sup',d,'cp918');await entrar(page,'sup');await abrir(page,'sup',d)
  14 |  await campo(page,'Texto de situación 1').fill('QA: ves un enchufe roto. ¿Qué harías?');await campo(page,'Opción 1').fill('QA: cortar la energía');await campo(page,'Consecuencia de opción 1').fill('QA: nadie se lastima.');await campo(page,'Opción 2').fill('QA: usarlo igual');await campo(page,'Consecuencia de opción 2').fill('QA: recibes una descarga.')
  15 |  await expect(page.getByRole('button',{name:'Vista previa'})).toBeDisabled();await page.getByRole('button',{name:'Guardar borrador'}).click();await guardado(page);await page.getByRole('button',{name:'Vista previa'}).click();const m=page.getByRole('dialog');await expect(m.getByText('QA: ves un enchufe roto')).toBeVisible({timeout:15000})
  16 |  for(const [o,c] of [['QA: usarlo igual','QA: recibes una descarga.'],['QA: cortar la energía','QA: nadie se lastima.']]){await m.getByText(o,{exact:true}).click();await expect(m.getByText('Consecuencia: '+c)).toBeVisible()}
  17 |  await foto(page,i,'cp918-correcta',false)})
  18 | for(const [n,acepta] of [['cancelar conserva el escenario',false],['aceptar lo reemplaza',true]])test('CP-915 DEF-188 escenario guardado: pide confirmación y '+n+' @movil',async({page},i)=>{const d=await nuevo();const g=await generar('sup',d,'cp915'),c=structuredClone(g.j.contenido);c.data.items[0].texto='QA: escrito a mano';await pide('sup','PUT',d.u+'/borrador',c);const v=dialogos(page,acepta);await entrar(page,'sup');await abrir(page,'sup',d);await expect(campo(page,'Texto de situación 1')).toHaveValue('QA: escrito a mano');await tema(page,'UI segundo');await btn(page).click();if(acepta)await listo(page);else await page.waitForTimeout(1500);expect(v).toHaveLength(1);expect(v[0]).toContain('reemplazará');const t=(await revs(d))[0].contenido.data.items[0].texto;if(acepta)expect(t).not.toBe('QA: escrito a mano');else{expect(t).toBe('QA: escrito a mano');await expect(campo(page,'Texto de situación 1')).toHaveValue('QA: escrito a mano')}})
  19 | test('CP-915b DEF-188 cambios sin guardar sobre un escenario guardado: pide confirmación',async({page})=>{const d=await nuevo();await generar('sup',d,'cp915b');const v=dialogos(page,false);await entrar(page,'sup');await abrir(page,'sup',d);await campo(page,'Texto de situación 1').fill('QA: sin guardar');await tema(page,'UI otro');await btn(page).click();await page.waitForTimeout(1500);expect(v).toHaveLength(1);expect(v[0]).toContain('no has guardado');await expect(campo(page,'Texto de situación 1')).toHaveValue('QA: sin guardar')})
> 20 | test('CP-1013 DEF-188 escenario nuevo escrito a mano y nunca guardado: generar pide confirmación @movil',async({page},i)=>{const d=await nuevo();const v=dialogos(page,false);await entrar(page,'sup');await abrir(page,'sup',d);await page.getByRole('region',{name:'Elegir plantilla'}).getByRole('button',{name:/decisi|escenario/i}).first().click();await campo(page,'Texto de situación 1').fill('QA: media hora de trabajo escrita a mano');await campo(page,'Consecuencia de opción 1').fill('QA: consecuencia escrita a mano');await foto(page,i,'cp1013-antes');await tema(page,'UI pisa lo escrito');await btn(page).click();await page.waitForTimeout(3500);await foto(page,i,'cp1013-despues');const x=await campo(page,'Texto de situación 1').inputValue();test.info().annotations.push({type:'observado',description:`diálogos: ${v.length} · situación 1 ahora: ${x}`});expect(v.length,'diálogos de confirmación').toBe(1);expect(x).toBe('QA: media hora de trabajo escrita a mano')})
     |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      ^ Error: diálogos de confirmación
  21 | test('CP-907e DEF-187 la pantalla explica el fallo de la IA y conserva el tema @movil',async({page},i)=>{const d=await nuevo();await entrar(page,'sup');await abrir(page,'sup',d);await tema(page,'[una_opcion] UI tema');await btn(page).click();await expect(page.getByText('La IA no generó un escenario válido después de dos intentos').first()).toBeVisible({timeout:15000});await expect(page.getByLabel('Situación o tema para generar')).toHaveValue('[una_opcion] UI tema');await expect(btn(page)).toBeEnabled();await foto(page,i,'cp907')})
  22 | test('CP-921 DEF-190 SUPERADMIN genera desde la pantalla',async({page},i)=>{const d=await nuevo();await entrar(page,'superadmin');await abrir(page,'superadmin',d);await tema(page,'UI superadmin');await btn(page).click();await page.waitForTimeout(3000);await foto(page,i,'cp921');expect(await page.getByRole('alert').allInnerTexts()).toEqual([]);await listo(page)})
  23 | test('CP-1014 el trabajador no ve la consecuencia antes de confirmar @movil',async({page},i)=>{const d=await nuevo();await generar('sup',d,'cp1014 ui');await q.publicar(d);await entrar(page,'trab');await page.goto(`/trabajador/capacitaciones/${d.c}/capsulas/${d.p}/juego`);const m=page.getByRole('dialog');const vistas=[];for(const o of ['Usar el enchufe con cuidado','Cubrir el enchufe con cinta aislante','Desconectar el equipo y avisar al supervisor']){await m.getByText(o,{exact:true}).click({timeout:15000});await page.waitForTimeout(250);const t=await m.getByText(/^Consecuencia:/).allInnerTexts();if(t.length)vistas.push(o+' → '+t[0]);if(o.startsWith('Usar'))await foto(page,i,'cp1014-antes-de-confirmar',false)}
  24 |  await expect(m.getByText('Pregunta 1 de 2')).toBeVisible();await foto(page,i,'cp1014-correcta-sin-confirmar',false);test.info().annotations.push({type:'observado',description:vistas.join(' | ')});expect(vistas,'consecuencias vistas sin confirmar ninguna respuesta').toEqual([])})
  25 | test('CP-919 sin desborde, axe WCAG A/AA y teclado @movil',async({page},i)=>{const d=await nuevo();await generar('sup',d,'cp919');await entrar(page,'sup');await abrir(page,'sup',d);await page.waitForTimeout(500);const ancho=()=>page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);expect(await ancho()).toBeLessThanOrEqual(1);const axe=async()=>{await page.addScriptTag({path:q.R+'/node_modules/.pnpm/axe-core@4.14.1/node_modules/axe-core/axe.min.js'});return page.evaluate(async()=>(await axe.run(document,{runOnly:['wcag2a','wcag2aa']})).violations.map(v=>v.id+' ('+v.impact+'): '+v.nodes[0].html.slice(0,160)))};expect(await axe()).toEqual([])
  26 |  await page.getByRole('button',{name:'Vista previa'}).click();const m=page.getByRole('dialog');await m.getByText('Usar el enchufe con cuidado',{exact:true}).click({timeout:15000});await expect(m.getByText(/^Consecuencia:/)).toBeVisible();await foto(page,i,'cp919-previa',false);expect(await axe()).toEqual([]);expect(await ancho()).toBeLessThanOrEqual(1);await page.keyboard.press('Escape')
  27 |  if(i.project.name==='laptop'){await page.getByLabel('Situación o tema para generar').focus();await page.keyboard.type('Teclado');await page.keyboard.press('Tab');await expect(btn(page)).toBeFocused()}})
  28 | test('CP-1015 la foto del escenario anterior no pasa al nuevo',async({page},i)=>{const d=await nuevo();await generar('sup',d,'[foto_a] enchufe');const f=new FormData();f.append('imagen',new Blob([require('fs').readFileSync(q.R+'/qa/apollo/_local/hu31-r2/img/horizontal.jpg')]),'enchufe.jpg');const u=await fetch(`http://127.0.0.1:3127/api/capacitaciones/${d.c}/imagenes-juegos/${d.p}/foto-1`,{method:'POST',headers:{cookie:await q.ck('sup')},body:f});expect(u.status).toBeLessThan(300);dialogos(page,true);await entrar(page,'sup');await abrir(page,'sup',d);await tema(page,'[foto_b] UI escalera');await btn(page).click();await listo(page);await page.goto(`/supervisor/capacitaciones/${d.c}/imagenes`);const fila=page.getByRole('region',{name:'Imágenes de los juegos'}).getByRole('listitem').first();await expect(fila.getByText('Foto de una escalera')).toBeVisible();await page.waitForLoadState('networkidle');await foto(page,i,'cp1015');await expect(fila.getByText('Pendiente')).toBeVisible()})
  29 | 
```