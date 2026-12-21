# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qa_hu12_ui_followup.spec.cjs >> CP-878/869/872 · reporte con asignado pendiente, alcance y PDF
- Location: qa\apollo\_local\hu12-r2\qa_hu12_ui_followup.spec.cjs:5:1

# Error details

```
Error: expect(locator).toHaveAttribute(expected) failed

Locator:  getByRole('progressbar', { name: 'Avance de Tulio SinAvance en Reporte QA publicado' })
Expected: "0"
Received: ""
Timeout:  10000ms

Call log:
  - Expect "toHaveAttribute" getByRole('progressbar', { name: 'Avance de Tulio SinAvance en Reporte QA publicado' }) with timeout 10000ms
  - waiting for getByRole('progressbar', { name: 'Avance de Tulio SinAvance en Reporte QA publicado' })
    23 × locator resolved to <progress max="100" value="0" class="h-2 w-full accent-ds-accent" aria-label="Avance de Tulio SinAvance en Reporte QA publicado"></progress>
       - unexpected value "null"

```

```yaml
- progressbar "Avance de Tulio SinAvance en Reporte QA publicado"
```

# Test source

```ts
  1 | const {test,expect}=require('C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/_local/hu12-r2/pw/node_modules/@playwright/test');
  2 | const path=require('node:path');const ev='C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/03_Evidencias/HU12/R2-3bc98ea';
  3 | const shot=(p,n)=>p.screenshot({path:path.join(ev,n+'.png'),fullPage:true});
  4 | async function login(p,user){await p.goto('/login');await p.getByLabel('Subdominio de la empresa').fill('qa12a');await p.locator('#usuario').fill(user);await p.locator('input[type=password]').fill('QaHu12-Clave#2026');await p.getByRole('button',{name:'Ingresar'}).click();await p.waitForURL(u=>!u.pathname.startsWith('/login'));await p.getByRole('button',{name:/Menú de perfil/}).waitFor();}
> 5 | test('CP-878/869/872 · reporte con asignado pendiente, alcance y PDF',async({page})=>{await login(page,'sup.ambos');await page.goto('/supervisor/reportes');await expect(page.getByText('Sede Lima · Área Operaciones')).toBeVisible();await expect(page.getByText(/Tito LimaOps/)).toBeVisible();await expect(page.getByText(/Tulio SinAvance/)).toBeVisible();await expect(page.getByRole('progressbar',{name:'Avance de Tulio SinAvance en Reporte QA publicado'})).toHaveAttribute('aria-valuenow','0');await expect(page.getByText(/Tomas LimaCalidad|Tania AqpOps/)).toHaveCount(0);await shot(page,'EV-CP-878_reporte_pendiente');const dl=page.waitForEvent('download',{timeout:15000});await page.getByRole('button',{name:'Descargar Reporte'}).click();await (await dl).saveAs(path.join(ev,'EV-CP-872_reporte_supervisor.pdf'));await page.goto('/supervisor/equipo');await expect(page.getByText(/Tulio SinAvance|SinAvance, Tulio/).first()).toBeVisible();await shot(page,'EV-CP-878_equipo');});
    |                                                                                                                                                                                                                                                                                                                                                                                                                                                                        ^ Error: expect(locator).toHaveAttribute(expected) failed
  6 | test('CP-871 · sin alcance no permite descargar',async({page})=>{await login(page,'sup.nada');await page.goto('/supervisor/reportes');await expect(page.getByText('Aún no tienes una sede ni un área asignadas')).toBeVisible();await expect(page.getByRole('button',{name:'Descargar Reporte'})).toBeDisabled();await shot(page,'EV-CP-871_sin_sede_ni_area');await page.goto('/supervisor/equipo');await page.waitForLoadState('networkidle');await shot(page,'EV-CP-871_equipo_sin_alcance');});
  7 | test('CP-862 · curso con preguntas bloqueado para revisión',async({page})=>{await login(page,'sup.ambos');const list=await (await page.request.get('/api/capacitaciones')).json();const c=list.find(x=>x.titulo==='QA HU12 principal ñandú');expect(c).toBeTruthy();await page.goto('/supervisor/capacitaciones/'+c.id+'/revision');await expect(page.getByText(/Configura la cantidad de preguntas por intento en Evaluación/)).toBeVisible();await shot(page,'EV-CP-862_bloqueo_evaluacion');const response=await page.request.post('/api/capacitaciones/'+c.id+'/revision/enviar');expect(response.status()).toBe(400);const denied=await page.request.patch('/api/capacitaciones/'+c.id+'/evaluacion',{data:{notaMinima:11,preguntasEvaluacion:1}});expect(denied.status()).toBe(403);});
  8 | 
```