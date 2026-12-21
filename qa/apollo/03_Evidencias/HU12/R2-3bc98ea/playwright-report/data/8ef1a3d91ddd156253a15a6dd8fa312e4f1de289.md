# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qa_hu12_ui_r2.spec.cjs >> CP-869/878 · CA3 · reporte del supervisor, alcance y trabajador asignado sin avance
- Location: qa\apollo\_local\hu12-r2\qa_hu12_ui_r2.spec.cjs:125:1

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: page.waitForEvent: Test timeout of 60000ms exceeded.
=========================== logs ===========================
waiting for event "download"
============================================================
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
        - 'button "Notificaciones: 1 sin leer" [ref=f2e80] [cursor=pointer]':
          - generic [aria-hidden] [ref=f2e84]: "1"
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
                    - paragraph [ref=f2e130]: Reporte QA publicado
                    - paragraph [ref=f2e131]: Tulio SinAvance · Lima · Operaciones
                  - generic [ref=f2e132]:
                    - generic [ref=f2e133]:
                      - generic [ref=f2e134]: Sin nota · Sin empezar
                      - strong [ref=f2e135]: 0%
                    - progressbar "Avance de Tulio SinAvance en Reporte QA publicado" [ref=f2e136]
          - paragraph [ref=f2e137]: Puedes descargar el reporte de esta página en PDF. Los certificados oficiales se emiten en PDF con un QR de verificación.
  - region "Notifications alt+T"
```

# Test source

```ts
  33  |   await page.locator('#titulo').fill(TITULO);
  34  |   await page.locator('#descripcion').fill('Uso de arnés y línea de vida');
  35  |   await page.locator('#categoria').fill('Seguridad');
  36  |   await page.locator('#duracionMinutos').fill('20');
  37  |   if (await page.locator('#intentos').count()) await page.locator('#intentos').fill('3');
  38  |   const respuesta = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/api/capacitaciones'));
  39  |   await page.getByRole('button', { name: /^Guardar|Crear/ }).last().click();
  40  |   cursoId = (await (await respuesta).json()).id;
  41  |   await page.goto('/supervisor/capacitaciones');
  42  |   await expect(page.getByText(TITULO)).toBeVisible();
  43  |   await shot(page, 'EV-CP-859_listado_supervisor');
  44  |   const api = await page.request.post(`/api/capacitaciones/${cursoId}/capsulas`, { data: { tipo: 'DIAPOSITIVAS', titulo: 'Intro', pantalla: { texto: 'Arnés' } } });
  45  |   expect(api.status()).toBe(201);
  46  | });
  47  | 
  48  | test('CP-877 · CA1 · edición de título, descripción, categoría y duración', async ({ page }) => {
  49  |   await login(page, 'sup.ambos');
  50  |   await page.goto('/supervisor/capacitaciones');
  51  |   await page.getByRole('button', { name: `Acciones de ${TITULO}` }).click();
  52  |   const acciones = await page.getByRole('menuitem').allInnerTexts();
  53  |   console.log('menú supervisor:', acciones.join(' · '));
  54  |   await shot(page, 'EV-CP-877_menu_editar');
  55  |   expect(acciones.some((a) => /editar|datos/i.test(a)), 'existe una acción para editar los datos').toBeTruthy();
  56  |   await page.getByRole('menuitem', {name:'Editar datos'}).click();
  57  |   await expect(page.locator('#titulo')).toHaveValue(TITULO);
  58  |   await expect(page.locator('#descripcion')).toHaveValue('Uso de arnés y línea de vida');
  59  |   await expect(page.locator('#categoria')).toHaveValue('Seguridad');
  60  |   await expect(page.locator('#duracionMinutos')).toHaveValue('20');
  61  |   await shot(page,'EV-CP-877_formulario_precargado');
  62  |   const actualizado = TITULO + ' corregido';
  63  |   await page.locator('#titulo').fill(actualizado);
  64  |   await page.locator('#descripcion').fill('Arnés corregido');
  65  |   await page.locator('#categoria').fill('Salud');
  66  |   await page.locator('#duracionMinutos').fill('25');
  67  |   const patch = page.waitForResponse(r=>r.request().method()==='PATCH'&&r.url().includes('/api/capacitaciones/'));
  68  |   await page.getByRole('button', {name:'Guardar cambios'}).click();
  69  |   expect((await patch).status()).toBe(200);
  70  |   await page.reload();
  71  |   await expect(page.getByText(actualizado,{exact:true})).toBeVisible();
  72  |   await page.getByRole('button', {name:`Acciones de ${actualizado}`}).click();
  73  |   await page.getByRole('menuitem',{name:'Editar datos'}).click();
  74  |   await expect(page.locator('#titulo')).toHaveValue(actualizado);
  75  |   await expect(page.locator('#descripcion')).toHaveValue('Arnés corregido');
  76  |   await expect(page.locator('#categoria')).toHaveValue('Salud');
  77  |   await expect(page.locator('#duracionMinutos')).toHaveValue('25');
  78  |   await shot(page,'EV-CP-877_persistencia');
  79  |   TITULO=actualizado;
  80  | });
  81  | 
  82  | test('CP-862 · CA1/CA2 · Configuración: etapas, un solo botón de envío y sin publicar', async ({ page }) => {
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
  125 | test('CP-869/878 · CA3 · reporte del supervisor, alcance y trabajador asignado sin avance', async ({ page }) => {
  126 |   await login(page, 'sup.ambos');
  127 |   await page.goto('/supervisor/reportes');
  128 |   await expect(page.getByText('Sede Lima · Área Operaciones')).toBeVisible();
  129 |   await expect(page.getByText(/Tito LimaOps/)).toBeVisible();
  130 |   await expect(page.getByText(/Tomas LimaCalidad|Tania AqpOps/)).toHaveCount(0);
  131 |   await expect(page.getByLabel('Sede', { exact: true })).toHaveCount(0);
  132 |   await shot(page, 'EV-CP-869_reporte_sede_area');
> 133 |   const descarga = page.waitForEvent('download');
      |                         ^ Error: page.waitForEvent: Test timeout of 60000ms exceeded.
  134 |   await page.getByRole('button', { name: 'Descargar PDF' }).click();
  135 |   await (await descarga).saveAs(path.join(ev, 'EV-CP-872_reporte_supervisor.pdf'));
  136 |   await page.goto('/supervisor/equipo');
  137 |   await expect(page.getByText(/Tulio SinAvance|SinAvance, Tulio/).first()).toBeVisible();
  138 |   await shot(page, 'EV-CP-878_equipo_incluye_tulio');
  139 | });
  140 | 
  141 | test('CP-878 · CA3 · el trabajador asignado que no empezó aparece en el avance', async ({ page }) => {
  142 |   await login(page, 'sup.ambos');
  143 |   await page.goto('/supervisor/reportes');
  144 |   await expect(page.getByText(/Tito LimaOps/)).toBeVisible();
  145 |   await expect(page.getByText(/Tulio SinAvance/), 'Tulio está asignado y es del equipo').toBeVisible({ timeout: 3000 });
  146 |   const row=page.getByRole('row').filter({hasText:'Tulio SinAvance'}).filter({hasText:'Reporte QA publicado'});
  147 |   await expect(row).toContainText('0%');
  148 |   await shot(page,'EV-CP-878_reporte_pendiente');
  149 | });
  150 | 
  151 | test('CP-871 · CA3 · supervisor sin sede ni área', async ({ page }) => {
  152 |   await login(page, 'sup.nada');
  153 |   await page.goto('/supervisor/reportes');
  154 |   await expect(page.getByText('Aún no tienes una sede ni un área asignadas')).toBeVisible();
  155 |   await expect(page.getByRole('button', { name: 'Descargar PDF' })).toBeDisabled();
  156 |   await shot(page, 'EV-CP-871_sin_sede_ni_area');
  157 |   await page.goto('/supervisor/equipo');
  158 |   await page.waitForLoadState('networkidle');
  159 |   await shot(page, 'EV-CP-871_equipo_sin_alcance');
  160 | });
  161 | 
  162 | test('CP-875 · usabilidad en celular (390 px) y errores de consola', async ({ page }) => {
  163 |   const errores = [];
  164 |   page.on('pageerror', (e) => errores.push(e.message));
  165 |   page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  166 |   await page.setViewportSize({ width: 390, height: 844 });
  167 |   await login(page, 'sup.ambos');
  168 |   const desbordes = {};
  169 |   for (const [nombre, ruta] of [
  170 |     ['listado', '/supervisor/capacitaciones'],
  171 |     ['configuracion', `/supervisor/capacitaciones/${cursoId}/revision`],
  172 |     ['reportes', '/supervisor/reportes'],
  173 |   ]) {
  174 |     await page.goto(ruta);
  175 |     await page.waitForLoadState('networkidle');
  176 |     desbordes[nombre] = await sinDesborde(page);
  177 |     await shot(page, `EV-CP-875_movil_${nombre}`);
  178 |   }
  179 |   console.log('desborde horizontal (px):', JSON.stringify(desbordes), 'errores:', JSON.stringify(errores));
  180 |   expect(Object.values(desbordes).every((d) => d <= 0)).toBeTruthy();
  181 | });
  182 | 
  183 | test('R6 · verificación de identidad del supervisor (fuera del módulo de reportes)', async ({ page }) => {
  184 |   await login(page, 'sup.ambos');
  185 |   await page.goto('/supervisor/verificaciones-identidad');
  186 |   await page.waitForLoadState('networkidle');
  187 |   console.log('verificaciones:', (await page.locator('main').innerText()).slice(0, 600).replace(/\n+/g, ' | '));
  188 |   await shot(page, 'EV-R6_verificaciones_supervisor');
  189 | });
  190 | 
  191 | 
```