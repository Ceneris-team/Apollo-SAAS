# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qa_hu12_ui_followup.spec.cjs >> CP-878/869/872 · reporte con asignado pendiente, alcance y PDF
- Location: qa\apollo\_local\hu12-r2\qa_hu12_ui_followup.spec.cjs:5:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText(/Tito LimaOps/)
Expected: visible
Error: strict mode violation: getByText(/Tito LimaOps/) resolved to 2 elements:
    1) <p class="text-sm text-ds-text-secondary">Tito LimaOps · Lima · Operaciones</p> aka getByText('Tito LimaOps · Lima ·').first()
    2) <p class="text-sm text-ds-text-secondary">Tito LimaOps · Lima · Operaciones</p> aka getByText('Tito LimaOps · Lima ·').nth(1)

Call log:
  - Expect "toBeVisible" getByText(/Tito LimaOps/) with timeout 10000ms
  - waiting for getByText(/Tito LimaOps/)

```

# Page snapshot

```yaml
- generic [ref=f2e2]:
  - generic [ref=f2e3]:
    - link "Saltar al contenido" [ref=f2e4] [cursor=pointer]:
      - /url: "#contenido"
    - complementary [ref=f2e5]:
      - generic [ref=f2e6]:
        - link "Apollo, inicio" [ref=f2e7] [cursor=pointer]:
          - /url: /supervisor
          - generic [ref=f2e8]: Apollo
        - button "Contraer menú lateral" [expanded] [ref=f2e14] [cursor=pointer]
      - navigation "Navegación principal" [ref=f2e20]:
        - generic [ref=f2e21]:
          - paragraph [ref=f2e22]: Equipo
          - list [ref=f2e23]:
            - listitem [ref=f2e24]:
              - link "Inicio" [ref=f2e25] [cursor=pointer]:
                - /url: /supervisor
            - listitem [ref=f2e30]:
              - link "Mi equipo" [ref=f2e31] [cursor=pointer]:
                - /url: /supervisor/equipo
            - listitem [ref=f2e38]:
              - link "Verificar identidad" [ref=f2e39] [cursor=pointer]:
                - /url: /supervisor/verificaciones-identidad
            - listitem [ref=f2e47]:
              - link "Capacitaciones" [ref=f2e48] [cursor=pointer]:
                - /url: /supervisor/capacitaciones
            - listitem [ref=f2e52]:
              - link "Reportes" [ref=f2e53] [cursor=pointer]:
                - /url: ""
            - listitem [ref=f2e57]:
              - link "Archivos" [ref=f2e58] [cursor=pointer]:
                - /url: /supervisor/archivos
      - generic [ref=f2e65]:
        - generic [aria-hidden] [ref=f2e66]: SU
        - generic [ref=f2e67]:
          - generic [ref=f2e68]: sup.ambos
          - generic [ref=f2e69]: QA HU12 Empresa A
    - generic [ref=f2e70]:
      - banner [ref=f2e71]:
        - heading "Reportes de formación" [level=1] [ref=f2e73]
        - generic "QA HU12 Empresa A" [ref=f2e75]:
          - generic [aria-hidden] [ref=f2e76]: QH
          - generic [ref=f2e77]:
            - generic [ref=f2e78]: Empresa
            - generic [ref=f2e79]: QA HU12 Empresa A
        - 'button "Notificaciones: 3 sin leer" [ref=f2e80] [cursor=pointer]':
          - generic [aria-hidden] [ref=f2e84]: "3"
        - button "Menú de perfil de sup.ambos" [ref=f2e85] [cursor=pointer]: SU
      - main [ref=f2e86]:
        - generic [ref=f2e87]:
          - generic [ref=f2e88]:
            - paragraph [ref=f2e89]: Avance y notas de los trabajadores a tu cargo.
            - button "Descargar Reporte" [ref=f2e91] [cursor=pointer]
          - paragraph [ref=f2e95]:
            - generic [ref=f2e96]: Incluye solo a los trabajadores de
            - generic [ref=f2e97]: Sede Lima · Área Operaciones
          - generic [ref=f2e101]:
            - generic [ref=f2e102]: Estado del plazo
            - combobox "Estado del plazo" [ref=f2e104]:
              - option "Todas las capacitaciones" [selected]
              - option "Solo vencidas"
          - region "Resultados" [ref=f2e105]:
            - list [ref=f2e106]:
              - listitem [ref=f2e107]:
                - generic [ref=f2e108]:
                  - generic [ref=f2e109]:
                    - paragraph [ref=f2e110]: Reporte QA publicado
                    - paragraph [ref=f2e111]: Tito LimaOps · Lima · Operaciones
                  - generic [ref=f2e112]:
                    - generic [ref=f2e113]:
                      - generic [ref=f2e114]: 15/20 · Aprobada
                      - strong [ref=f2e115]: 100%
                    - progressbar "Avance de Tito LimaOps en Reporte QA publicado" [ref=f2e116]
              - listitem [ref=f2e117]:
                - generic [ref=f2e118]:
                  - generic [ref=f2e119]:
                    - paragraph [ref=f2e120]: Reporte QA publicado
                    - paragraph [ref=f2e121]: Teresa LimaOps · Lima · Operaciones
                  - generic [ref=f2e122]:
                    - generic [ref=f2e123]:
                      - generic [ref=f2e124]: 8/20 · En progreso
                      - strong [ref=f2e125]: 100%
                    - progressbar "Avance de Teresa LimaOps en Reporte QA publicado" [ref=f2e126]
              - listitem [ref=f2e127]:
                - generic [ref=f2e128]:
                  - generic [ref=f2e129]:
                    - paragraph [ref=f2e130]: QA HU12 R2 revisión sin banco
                    - paragraph [ref=f2e131]: Tito LimaOps · Lima · Operaciones
                  - generic [ref=f2e132]:
                    - generic [ref=f2e133]:
                      - generic [ref=f2e134]: Sin nota · Sin empezar
                      - strong [ref=f2e135]: 0%
                    - progressbar "Avance de Tito LimaOps en QA HU12 R2 revisión sin banco" [ref=f2e136]
              - listitem [ref=f2e137]:
                - generic [ref=f2e138]:
                  - generic [ref=f2e139]:
                    - paragraph [ref=f2e140]: Reporte QA publicado
                    - paragraph [ref=f2e141]: Tulio SinAvance · Lima · Operaciones
                  - generic [ref=f2e142]:
                    - generic [ref=f2e143]:
                      - generic [ref=f2e144]: Sin nota · Sin empezar
                      - strong [ref=f2e145]: 0%
                    - progressbar "Avance de Tulio SinAvance en Reporte QA publicado" [ref=f2e146]
          - paragraph [ref=f2e147]: Puedes descargar el reporte de esta página en PDF. Los certificados oficiales se emiten en PDF con un QR de verificación.
  - region "Notifications alt+T"
```

# Test source

```ts
  1 | const {test,expect}=require('C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/_local/hu12-r2/pw/node_modules/@playwright/test');
  2 | const path=require('node:path');const ev='C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/03_Evidencias/HU12/R2-3bc98ea';
  3 | const shot=(p,n)=>p.screenshot({path:path.join(ev,n+'.png'),fullPage:true});
  4 | async function login(p,user){await p.goto('/login');await p.getByLabel('Subdominio de la empresa').fill('qa12a');await p.locator('#usuario').fill(user);await p.locator('input[type=password]').fill('QaHu12-Clave#2026');await p.getByRole('button',{name:'Ingresar'}).click();await p.waitForURL(u=>!u.pathname.startsWith('/login'));await p.getByRole('button',{name:/Menú de perfil/}).waitFor();}
> 5 | test('CP-878/869/872 · reporte con asignado pendiente, alcance y PDF',async({page})=>{await login(page,'sup.ambos');await page.goto('/supervisor/reportes');await expect(page.getByText('Sede Lima · Área Operaciones')).toBeVisible();await expect(page.getByText(/Tito LimaOps/)).toBeVisible();await expect(page.getByText(/Tulio SinAvance/)).toBeVisible();await expect(page.getByRole('progressbar',{name:'Avance de Tulio SinAvance en Reporte QA publicado'})).toHaveAttribute('value','0');await expect(page.getByText(/Tomas LimaCalidad|Tania AqpOps/)).toHaveCount(0);await shot(page,'EV-CP-878_reporte_pendiente');const dl=page.waitForEvent('download',{timeout:15000});await page.getByRole('button',{name:'Descargar Reporte'}).click();await (await dl).saveAs(path.join(ev,'EV-CP-872_reporte_supervisor.pdf'));await page.goto('/supervisor/equipo');await expect(page.getByText(/Tulio SinAvance|SinAvance, Tulio/).first()).toBeVisible();await shot(page,'EV-CP-878_equipo');});
    |                                                                                                                                                                                                                                                                                     ^ Error: expect(locator).toBeVisible() failed
  6 | test('CP-871 · sin alcance no permite descargar',async({page})=>{await login(page,'sup.nada');await page.goto('/supervisor/reportes');await expect(page.getByText('Aún no tienes una sede ni un área asignadas')).toBeVisible();await expect(page.getByRole('button',{name:'Descargar Reporte'})).toBeDisabled();await shot(page,'EV-CP-871_sin_sede_ni_area');await page.goto('/supervisor/equipo');await page.waitForLoadState('networkidle');await shot(page,'EV-CP-871_equipo_sin_alcance');});
  7 | test('CP-862 · curso con preguntas bloqueado para revisión',async({page})=>{await login(page,'sup.ambos');const list=await (await page.request.get('/api/capacitaciones')).json();const c=list.find(x=>x.titulo==='QA HU12 principal ñandú');expect(c).toBeTruthy();await page.goto('/supervisor/capacitaciones/'+c.id+'/revision');await expect(page.getByText(/Configura la cantidad de preguntas por intento en Evaluación/)).toBeVisible();await shot(page,'EV-CP-862_bloqueo_evaluacion');const response=await page.request.post('/api/capacitaciones/'+c.id+'/revision/enviar');expect(response.status()).toBe(400);const denied=await page.request.patch('/api/capacitaciones/'+c.id+'/evaluacion',{data:{notaMinima:11,preguntasEvaluacion:1}});expect(denied.status()).toBe(403);});
  8 | 
  9 | 
```