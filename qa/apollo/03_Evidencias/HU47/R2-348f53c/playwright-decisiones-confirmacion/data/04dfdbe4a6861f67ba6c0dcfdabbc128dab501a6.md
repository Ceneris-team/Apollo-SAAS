# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qa_hu47_juegos_348f53c.spec.cjs >> CP-849 · Decisiones con consecuencias conserva pregunta y respuesta
- Location: qa\apollo\_local\hu47-r2\qa_hu47_juegos_348f53c.spec.cjs:95:1

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: "Pregunta 2 de 2"
Received: "Pregunta 1 de 2"
```

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: "Pregunta 2 de 2"
Received: "Pregunta 1 de 2"
```

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: true
Received: false
```

# Page snapshot

```yaml
- generic:
  - generic:
    - generic:
      - link [aria-hidden]:
        - /url: "#contenido"
        - text: Saltar al contenido
      - banner [aria-hidden]:
        - generic:
          - link:
            - /url: /trabajador
            - generic: Apollo
          - navigation:
            - link:
              - /url: /trabajador
              - text: Inicio
            - link:
              - /url: /trabajador/capacitaciones
              - text: Mis capacitaciones
            - link:
              - /url: /trabajador/progreso
              - text: Mi progreso y constancias
          - generic:
            - generic:
              - generic [aria-hidden]: MA
              - generic:
                - generic: Empresa
                - generic: Minera Andina QA S.A.C.
          - button
          - button: T0
      - main:
        - generic:
          - generic [aria-hidden]:
            - generic:
              - paragraph: Capacitación
              - heading [level=1]: "QA HU47: Decidir ante un riesgo"
            - generic:
              - generic: 0 de 1 módulos
              - progressbar
              - generic: 0%
            - generic:
              - link:
                - /url: /trabajador/capacitaciones
                - text: Salir
          - generic:
            - navigation [aria-hidden]:
              - paragraph: Contenido del curso
              - list:
                - listitem:
                  - button:
                    - generic [aria-hidden]: "1"
                    - generic:
                      - generic: "Módulo 1: Decidir ante un riesgo"
                      - generic: Actividad práctica · En curso
                - listitem:
                  - button [disabled]:
                    - generic:
                      - generic: Evaluación final
                      - generic: Se desbloquea al completar los 1 módulos
            - article:
              - generic:
                - paragraph: Módulo 1
                - heading "Decidir ante un riesgo" [level=2]
                - generic:
                  - generic:
                    - paragraph: Actividad práctica
                    - paragraph: Pon en práctica lo aprendido con una actividad interactiva.
                  - button "Abrir módulo"
              - generic:
                - button "Siguiente Evaluación final" [disabled]:
                  - generic: Siguiente
                  - generic: Evaluación final
    - region "Notifications alt+T"
  - 'dialog "QA HU47: Decidir ante un riesgo" [ref=f2e2]':
    - generic [ref=f2e3]:
      - generic [ref=f2e4]:
        - 'heading "QA HU47: Decidir ante un riesgo" [level=2] [ref=f2e5]'
        - paragraph [ref=f2e6]: Recorrido de la capacitación
      - button "Cerrar" [active] [ref=f2e7] [cursor=pointer]
    - generic [ref=f2e12]:
      - navigation "Secciones del curso" [ref=f2e13]:
        - list [ref=f2e14]:
          - listitem [ref=f2e15]:
            - button "1. Decidir ante un riesgo Minijuego" [ref=f2e16] [cursor=pointer]:
              - generic [ref=f2e19]:
                - strong [ref=f2e20]: 1. Decidir ante un riesgo
                - generic [ref=f2e21]: Minijuego
      - generic [ref=f2e22]:
        - banner [ref=f2e23]:
          - generic [ref=f2e24]:
            - paragraph [ref=f2e25]: Sección 1 de 1
            - heading "Decidir ante un riesgo" [level=2] [ref=f2e28]
          - generic [ref=f2e29]:
            - button "Expandir reproductor" [ref=f2e30] [cursor=pointer]
            - button "Usar tema claro" [ref=f2e36] [cursor=pointer]
        - paragraph [ref=f2e43]: Completa esta sección para continuar.
        - region "Decidir ante un riesgo" [ref=f2e45]:
          - generic [ref=f2e46]:
            - generic [ref=f2e47]:
              - paragraph [ref=f2e48]: Pregunta 1 de 2
              - progressbar "Pregunta actual" [ref=f2e49]
            - group "Segunda decisión de prueba sobre el procedimiento" [ref=f2e50]:
              - generic [ref=f2e54]:
                - generic [ref=f2e55] [cursor=pointer]:
                  - radio "Continuar sin informar" [ref=f2e56]
                  - generic [ref=f2e57]: Continuar sin informar
                - generic [ref=f2e60] [cursor=pointer]:
                  - radio "Informar desde una zona segura" [ref=f2e61]
                  - generic [ref=f2e62]: Informar desde una zona segura
              - button "Confirmar respuesta" [disabled] [ref=f2e65]
    - generic [ref=f2e67]:
      - generic [ref=f2e68]:
        - generic [ref=f2e69]: Progreso del curso
        - strong [ref=f2e70]: 0/1
        - progressbar "Progreso del curso" [ref=f2e71]
      - navigation "Navegación entre secciones" [ref=f2e72]:
        - button "Anterior" [disabled] [ref=f2e73]
        - generic [ref=f2e76]: Paso 1 de 1
        - button "Finalizar curso" [disabled] [ref=f2e77]
```

# Test source

```ts
  32  |   const context = await browser.newContext({baseURL})
  33  |   try {
  34  |     const page = await context.newPage()
  35  |     await login(page)
  36  |     await action(page)
  37  |   } finally { await context.close() }
  38  | }
  39  | async function close(page) {
  40  |   await dialog(page).getByRole('button',{name:'Cerrar',exact:true}).click()
  41  |   await expect(dialog(page)).toHaveCount(0)
  42  | }
  43  | 
  44  | test('CP-848 · Verdadero/Falso en la sesión temporizada vigente',async({browser,page})=>{
  45  |   const course = courses[6]
  46  |   const filter = "usuario_id='"+worker+"' and revision_id in (select id from juegos_revisiones where capsula_id='"+course.capsula+"')"
  47  |   sql('delete from sesiones_juego_temporizado where '+filter)
  48  |   await login(page)
  49  |   const initial = await open(page,course)
  50  |   expect(initial.status()).toBe(200)
  51  |   const starting = (await initial.json()).temporizador
  52  |   await expect(page.getByText('Afirmación 1 de 5',{exact:true})).toBeVisible()
  53  |   const saved = page.waitForResponse(r=>r.url().endsWith(gameApi(course)+'/temporizado/respuesta') && r.request().method()==='POST')
  54  |   await page.getByRole('radio',{name:'Verdadero',exact:true}).focus()
  55  |   await page.keyboard.press('Space')
  56  |   await page.getByRole('button',{name:'Confirmar respuesta'}).click()
  57  |   const reply = await saved
  58  |   expect(reply.status()).toBe(201)
  59  |   const original = (await reply.json()).temporizador
  60  |   expect(original.id).toBe(starting.id)
  61  |   expect(original.respuestas).toHaveLength(1)
  62  |   expect(original.respuestas[0].opcionId).toBeTruthy()
  63  |   await expect(page.getByText('Afirmación 2 de 5',{exact:true})).toBeVisible()
  64  |   await close(page)
  65  |   const verify = async (tab, label) => {
  66  |     const loaded = await open(tab,course)
  67  |     expect(loaded.status()).toBe(200)
  68  |     const resumed = (await loaded.json()).temporizador
  69  |     await expect(tab.getByText('Afirmación 2 de 5',{exact:true})).toBeVisible()
  70  |     expect(resumed.id).toBe(original.id)
  71  |     expect(resumed.respuestas).toEqual(original.respuestas)
  72  |     expect(resumed.venceEn).toBe(original.venceEn)
  73  |     console.log(label,'Afirmación 2 de 5 · misma sesión y vencimiento · respuestas confirmadas:',resumed.respuestas.length,
  74  |       'segundos restantes:',Math.ceil((Date.parse(resumed.venceEn)-Date.parse(resumed.serverNow))/1000))
  75  |     await screenshot(tab,'EV-CP-848_'+label)
  76  |   }
  77  |   await verify(page,'mismo_contexto')
  78  |   await close(page)
  79  |   await anotherSession(browser,tab=>verify(tab,'segundo_contexto'))
  80  | })
  81  | 
  82  | test('CP-849 · una revisión de Decisiones publicada antes de la actualización abre en dev',async({page})=>{
  83  |   const course = courses[7]
  84  |   await login(page)
  85  |   const response = await open(page,course)
  86  |   console.log('HTTP de la revisión publicada:',response.status())
  87  |   await expect(dialog(page).getByRole('radio').first().or(dialog(page).getByRole('alert')).first()).toBeVisible()
  88  |   await screenshot(page,'EV-CP-849_revision_publicada_ronda_1')
  89  |   const alerts = await dialog(page).getByRole('alert').allTextContents()
  90  |   if (alerts.length) console.log('Aviso al jugador:',alerts.join(' | '))
  91  |   expect(alerts).toEqual([])
  92  |   await expect(dialog(page).getByRole('radio').first()).toBeVisible()
  93  | })
  94  | 
  95  | test('CP-849 · Decisiones con consecuencias conserva pregunta y respuesta',async({browser,page})=>{
  96  |   const course = courses[7]
  97  |   const filter = "capsula_id='"+course.capsula+"' and estado='PUBLISHED'"
  98  |   sql("update juegos_revisiones set contenido=jsonb_set(jsonb_set(contenido,'{data,opciones,0,consecuencia}',to_jsonb('El equipo despeja la salida.'::text)),'{data,opciones,1,consecuencia}',to_jsonb('La salida permanece bloqueada.'::text)) where "+filter)
  99  |   sql("update avances_capacitacion set punto_guardado=null,punto_guardado_en=null where usuario_id='"+worker+"' and capacitacion_id='"+course.curso+"'")
  100 |   try {
  101 |     await login(page)
  102 |     expect((await open(page,course)).status()).toBe(200)
  103 |     await expect(page.getByText('Pregunta 1 de 2',{exact:true})).toBeVisible()
  104 |     await page.getByRole('radio',{name:'Informar desde una zona segura',exact:true}).focus()
  105 |     await page.keyboard.press('Space')
  106 |     await page.getByRole('button',{name:'Confirmar respuesta'}).click()
  107 |     await expect(page.getByText('Pregunta 2 de 2',{exact:true})).toBeVisible()
  108 |     const saved = page.waitForResponse(r=>r.request().method()==='PUT' && r.url().endsWith(courseApi(course)+'/avance'))
  109 |     await close(page)
  110 |     expect((await saved).status()).toBe(200)
  111 |     const read = await page.request.get(courseApi(course)+'/capsulas')
  112 |     const state = (await read.json()).puntoGuardado.posiciones[course.capsula].juego.estado
  113 |     expect(state.indice).toBe(1)
  114 |     expect(state.respuestas).toHaveLength(1)
  115 |     for (const [label, tab] of [['mismo_contexto',page]]) {
  116 |       expect((await open(tab,course)).status()).toBe(200)
  117 |       const actual = await tab.getByText(/Pregunta [12] de 2/).textContent()
  118 |       console.log(label,actual,'· selección restaurada:',await tab.getByRole('radio',{name:'Informar desde una zona segura',exact:true}).isChecked())
  119 |       expect.soft(actual).toBe('Pregunta 2 de 2')
  120 |       await screenshot(tab,'EV-CP-849_compatible_'+label)
  121 |       await close(tab)
  122 |     }
  123 |     await anotherSession(browser,async second=>{
  124 |       expect((await open(second,course)).status()).toBe(200)
  125 |       const actual = await second.getByText(/Pregunta [12] de 2/).textContent()
  126 |       console.log('segundo_contexto',actual,'· estado antes de reabrir:',state.indice,'· respuestas:',state.respuestas.length)
  127 |       expect.soft(actual).toBe('Pregunta 2 de 2')
  128 |       await screenshot(second,'EV-CP-849_compatible_segundo_contexto')
  129 |       if (actual === 'Pregunta 2 de 2') await second.getByRole('button',{name:'Pregunta anterior'}).click()
  130 |       console.log('Respuesta anterior seleccionada en B:',await second.getByRole('radio',{name:'Informar desde una zona segura',exact:true}).isChecked())
  131 |       await screenshot(second,'EV-CP-849_compatible_respuesta')
> 132 |       expect.soft(await second.getByRole('radio',{name:'Informar desde una zona segura',exact:true}).isChecked()).toBe(true)
      |                                                                                                                   ^ Error: expect(received).toBe(expected) // Object.is equality
  133 |     })
  134 |   } finally {
  135 |     sql("update juegos_revisiones set contenido=contenido #- '{data,opciones,0,consecuencia}' #- '{data,opciones,1,consecuencia}' where "+filter)
  136 |   }
  137 | })
  138 | 
```