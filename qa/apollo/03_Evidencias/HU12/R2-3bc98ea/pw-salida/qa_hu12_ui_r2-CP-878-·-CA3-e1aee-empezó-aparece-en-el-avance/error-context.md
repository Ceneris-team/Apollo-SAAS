# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qa_hu12_ui_r2.spec.cjs >> CP-878 · CA3 · el trabajador asignado que no empezó aparece en el avance
- Location: qa\apollo\_local\hu12-r2\qa_hu12_ui_r2.spec.cjs:141:1

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: getByRole('row').filter({ hasText: 'Tulio SinAvance' }).filter({ hasText: 'Reporte QA publicado' })
Expected substring: "0%"
Timeout: 10000ms
Error: element(s) not found

Call log:
  - Expect "toContainText" getByRole('row').filter({ hasText: 'Tulio SinAvance' }).filter({ hasText: 'Reporte QA publicado' }) with timeout 10000ms
  - waiting for getByRole('row').filter({ hasText: 'Tulio SinAvance' }).filter({ hasText: 'Reporte QA publicado' })

```

```yaml
- link "Saltar al contenido":
  - /url: "#contenido"
- complementary:
  - link "Apollo, inicio":
    - /url: /supervisor
    - text: Apollo
  - button "Contraer menú lateral" [expanded]
  - navigation "Navegación principal":
    - paragraph: Equipo
    - list:
      - listitem:
        - link "Inicio":
          - /url: /supervisor
      - listitem:
        - link "Mi equipo":
          - /url: /supervisor/equipo
      - listitem:
        - link "Verificar identidad":
          - /url: /supervisor/verificaciones-identidad
      - listitem:
        - link "Capacitaciones":
          - /url: /supervisor/capacitaciones
      - listitem:
        - link "Reportes":
          - /url: /supervisor/reportes
      - listitem:
        - link "Archivos":
          - /url: /supervisor/archivos
  - text: sup.ambos QA HU12 Empresa A
- banner:
  - heading "Reportes de formación" [level=1]
  - text: Empresa QA HU12 Empresa A
  - 'button "Notificaciones: 1 sin leer"'
  - button "Menú de perfil de sup.ambos": SU
- main:
  - paragraph: Avance y notas de los trabajadores a tu cargo.
  - button "Descargar Reporte"
  - paragraph: Incluye solo a los trabajadores de Sede Lima · Área Operaciones
  - text: Estado del plazo
  - combobox "Estado del plazo":
    - option "Todas las capacitaciones" [selected]
    - option "Solo vencidas"
  - region "Resultados":
    - list:
      - listitem:
        - paragraph: Reporte QA publicado
        - paragraph: Tito LimaOps · Lima · Operaciones
        - text: 15/20 · Aprobada
        - strong: 100%
        - progressbar "Avance de Tito LimaOps en Reporte QA publicado"
      - listitem:
        - paragraph: Reporte QA publicado
        - paragraph: Teresa LimaOps · Lima · Operaciones
        - text: 8/20 · En progreso
        - strong: 100%
        - progressbar "Avance de Teresa LimaOps en Reporte QA publicado"
      - listitem:
        - paragraph: Reporte QA publicado
        - paragraph: Tulio SinAvance · Lima · Operaciones
        - text: Sin nota · Sin empezar
        - strong: 0%
        - progressbar "Avance de Tulio SinAvance en Reporte QA publicado"
  - paragraph: Puedes descargar el reporte de esta página en PDF. Los certificados oficiales se emiten en PDF con un QR de verificación.
- region "Notifications alt+T"
```

# Test source

```ts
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
  133 |   const descarga = page.waitForEvent('download');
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
> 147 |   await expect(row).toContainText('0%');
      |                     ^ Error: expect(locator).toContainText(expected) failed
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