# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qa_hu12_ui_r3.spec.cjs >> CP-944 · el administrador configura la evaluación de la capacitación en revisión
- Location: qa_hu12_ui_r3.spec.cjs:171:1

# Error details

```
Error: el administrador puede escribir la cantidad

expect(locator).toBeEditable() failed

Locator:  locator('form').filter({ has: locator('#preguntas-ayuda-896330a6-6c4d-4a60-90ba-6094aeb2a45e') }).locator('input[name=preguntas]')
Expected: editable
Received: readOnly
Timeout:  10000ms

Call log:
  - el administrador puede escribir la cantidad locator('form').filter({ has: locator('#preguntas-ayuda-896330a6-6c4d-4a60-90ba-6094aeb2a45e') }).locator('input[name=preguntas]') with timeout 10000ms
  - waiting for locator('form').filter({ has: locator('#preguntas-ayuda-896330a6-6c4d-4a60-90ba-6094aeb2a45e') }).locator('input[name=preguntas]')
    23 × locator resolved to <input min="1" step="1" readonly value="" max="100" type="number" name="preguntas" id="preguntas-896330a6-6c4d-4a60-90ba-6094aeb2a45e" class="h-12 w-full min-w-0 rounded-ds-control border border-ds-border bg-ds-input px-4 text-[14px] text-ds-text placeholder:text-ds-text-secondary/80 transition-colors duration-150 hover:border-ds-input-border focus:border-primary focus:bg-ds-surface focus:outline-none focus-visible:outline-none focus:ring-4 focus:ring-ds-accent-subtle aria-[invalid=true]:border-ds-da…/>
       - unexpected value "readOnly"

```

```yaml
- spinbutton "Preguntas por intento"
```

# Test source

```ts
  83  |   await login(page, 'sup.ambos');
  84  |   await page.goto(`/supervisor/capacitaciones/${cursoId}/revision`);
  85  |   await expect(page.getByRole('heading', { name: 'Revisión y publicación' })).toBeVisible();
  86  |   await expect(page.getByRole('button', { name: /publicar|aprobar/i })).toHaveCount(0);
  87  |   await shot(page, 'EV-CP-862_configuracion_borrador');
  88  |   await page.getByRole('button', { name: 'Enviar a revisión' }).focus();
  89  |   await shot(page, 'EV-CP-876_foco_enviar');
  90  |   await page.keyboard.press('Enter');
  91  |   await expect(page.getByRole('status').filter({ hasText: 'La enviaste el' })).toBeVisible();
  92  |   await expect(page.getByRole('button', { name: 'Enviar a revisión' })).toHaveCount(0);
  93  |   await shot(page, 'EV-CP-862_en_revision');
  94  | });
  95  | 
  96  | test('CP-867/868 · CA2 · el administrador recibe el aviso, ve el autor y devuelve', async ({ page }) => {
  97  |   await login(page, 'admin');
  98  |   await page.goto('/admin');
  99  |   await expect(page.getByText(TITULO).first()).toBeVisible();
  100 |   await shot(page, 'EV-CP-868_inicio_admin');
  101 |   await page.getByRole('button', { name: /notificaciones/i }).first().click();
  102 |   await expect(page.getByText(`Capacitación para revisar: ${TITULO}`)).toBeVisible();
  103 |   await shot(page, 'EV-CP-868_campana_admin');
  104 |   await page.getByText(`Capacitación para revisar: ${TITULO}`).click();
  105 |   await page.waitForURL(`**/admin/capacitaciones/${cursoId}/revision`);
  106 |   await shot(page, 'EV-CP-867_revision_admin');
  107 |   const r = await page.request.post(`/api/capacitaciones/${cursoId}/revision/devolver`, { data: { observaciones: 'Agrega la foto del arnés.' } });
  108 |   expect(r.status()).toBe(201);
  109 |   await page.goto('/admin/capacitaciones');
  110 |   await expect(page.getByRole('columnheader', { name: 'Creada por' })).toBeVisible();
  111 |   await shot(page, 'EV-CP-868_listado_admin');
  112 | });
  113 | 
  114 | test('CP-867/868 · CA2 · el supervisor ve «Observada», las observaciones y su aviso', async ({ page }) => {
  115 |   await login(page, 'sup.ambos');
  116 |   await page.goto(`/supervisor/capacitaciones/${cursoId}/revision`);
  117 |   await expect(page.getByText('Agrega la foto del arnés.')).toBeVisible();
  118 |   await expect(page.getByRole('button', { name: 'Volver a enviar a revisión' })).toBeVisible();
  119 |   await shot(page, 'EV-CP-867_observada_supervisor');
  120 |   await page.getByRole('button', { name: /notificaciones/i }).first().click();
  121 |   await expect(page.getByText(`Capacitación observada: ${TITULO}`)).toBeVisible();
  122 |   await shot(page, 'EV-CP-868_campana_supervisor');
  123 | });
  124 | 
  125 | test('CP-878/869/872 · reporte con asignado pendiente, alcance y PDF',async({page})=>{await login(page,'sup.ambos');await page.goto('/supervisor/reportes');await expect(page.getByText('Sede Lima · Área Operaciones')).toBeVisible();await expect(page.getByRole('progressbar',{name:'Avance de Tito LimaOps en Reporte QA publicado'})).toBeVisible();await expect(page.getByText(/Tulio SinAvance/)).toBeVisible();await expect(page.getByRole('progressbar',{name:'Avance de Tulio SinAvance en Reporte QA publicado'})).toHaveAttribute('value','0');await expect(page.getByText(/Tomas LimaCalidad|Tania AqpOps/)).toHaveCount(0);await shot(page,'EV-CP-878_reporte_pendiente');const dl=page.waitForEvent('download',{timeout:15000});await page.getByRole('button',{name:'Descargar Reporte'}).click();await (await dl).saveAs(path.join(ev,'EV-CP-872_reporte_supervisor.pdf'));await page.goto('/supervisor/equipo');await expect(page.getByText(/Tulio SinAvance|SinAvance, Tulio/).first()).toBeVisible();await shot(page,'EV-CP-878_equipo');});
  126 | test('CP-871 · sin alcance no permite descargar',async({page})=>{await login(page,'sup.nada');await page.goto('/supervisor/reportes');await expect(page.getByText('Aún no tienes una sede ni un área asignadas')).toBeVisible();await expect(page.getByRole('button',{name:'Descargar Reporte'})).toBeDisabled();await shot(page,'EV-CP-871_sin_sede_ni_area');await page.goto('/supervisor/equipo');await page.waitForLoadState('networkidle');await shot(page,'EV-CP-871_equipo_sin_alcance');});
  127 | 
  128 | async function prepararCurso(page, titulo, n) {
  129 |   const post = (u, data) => page.request.post('/api' + u, { data });
  130 |   const c = await (await post('/capacitaciones', { titulo, descripcion: 'QA', categoria: 'Seguridad', duracionMinutos: 15, intentos: 3 })).json();
  131 |   const b = '/capacitaciones/' + c.id;
  132 |   expect((await post(b + '/capsulas', { tipo: 'DIAPOSITIVAS', titulo: 'Intro', pantalla: { texto: 'Hola' } })).status()).toBe(201);
  133 |   for (let i = 0; i < n; i++) {
  134 |     const { version } = await (await page.request.get('/api' + b + '/preguntas')).json();
  135 |     expect((await post(b + '/preguntas', { tipo: 'VERDADERO_FALSO', enunciado: `¿Pregunta ${i}?`, esVerdadera: true, explicacion: 'Sí.', version })).status()).toBe(201);
  136 |   }
  137 |   return c.id;
  138 | }
  139 | let conBanco;
  140 | test('CP-862 · DEF-186 · el supervisor envía a revisión un curso con 2 preguntas en el banco', async ({ page }) => {
  141 |   await login(page, 'sup.ambos');
  142 |   conBanco = await prepararCurso(page, 'QA UI evaluación con banco', 2);
  143 |   await page.goto(`/supervisor/capacitaciones/${conBanco}/revision`);
  144 |   await expect(page.getByRole('button', { name: 'Enviar a revisión' })).toBeEnabled();
  145 |   await expect(page.getByText(/Configura la cantidad de preguntas/)).toHaveCount(0);
  146 |   await shot(page, 'EV-CP-862_banco_borrador');
  147 |   await page.getByRole('button', { name: 'Enviar a revisión' }).click();
  148 |   await expect(page.getByRole('status').filter({ hasText: 'La enviaste el' })).toBeVisible();
  149 |   await shot(page, 'EV-CP-862_banco_en_revision');
  150 | });
  151 | test('CP-875 · celular 390 px sin desborde ni errores', async ({ page }) => {
  152 |   let conBanco;
  153 |   const errores = [];
  154 |   page.on('pageerror', (e) => errores.push(e.message));
  155 |   await page.setViewportSize({ width: 390, height: 844 });
  156 |   await login(page, 'sup.ambos');
  157 |   conBanco = (await (await page.request.get('/api/capacitaciones')).json()).find((c) => c.titulo === 'QA UI evaluación con banco').id;
  158 |   for (const [nombre, ruta, titulo] of [
  159 |     ['listado', '/supervisor/capacitaciones', 'Capacitaciones'],
  160 |     ['configuracion', `/supervisor/capacitaciones/${conBanco}/revision`, 'Revisión y publicación'],
  161 |     ['reportes', '/supervisor/reportes', 'Reportes de formación'],
  162 |   ]) {
  163 |     await page.goto(ruta);
  164 |     await page.getByRole('heading', { name: titulo, exact: true }).first().waitFor();
  165 |     await page.waitForLoadState('networkidle');
  166 |     expect(await sinDesborde(page), nombre).toBeLessThanOrEqual(0);
  167 |     await shot(page, `EV-CP-875_movil_${nombre}`);
  168 |   }
  169 |   expect(errores).toEqual([]);
  170 | });
  171 | test('CP-944 · el administrador configura la evaluación de la capacitación en revisión', async ({ page }) => {
  172 |   await login(page, 'admin');
  173 |   await page.goto(`/admin/capacitaciones/${conBanco}/revision`);
  174 |   await expect(page.getByText(/Configura la cantidad de preguntas por intento/)).toBeVisible();
  175 |   await shot(page, 'EV-CP-944_admin_pendiente');
  176 |   await page.getByRole('link', { name: 'Configurar evaluación' }).first().click();
  177 |   await page.waitForURL('**/admin/evaluacion**');
  178 |   const form = page.locator('form').filter({ has: page.locator(`#preguntas-ayuda-${conBanco}`) });
  179 |   await form.waitFor();
  180 |   await form.scrollIntoViewIfNeeded();
  181 |   await form.screenshot({ path: path.join(ev, 'EV-CP-944_formulario.png') });
  182 |   await shot(page, 'EV-CP-944_evaluacion_bloqueada');
> 183 |   await expect(form.locator('input[name=preguntas]'), 'el administrador puede escribir la cantidad').toBeEditable();
      |                                                                                                      ^ Error: el administrador puede escribir la cantidad
  184 | });
  185 | 
```