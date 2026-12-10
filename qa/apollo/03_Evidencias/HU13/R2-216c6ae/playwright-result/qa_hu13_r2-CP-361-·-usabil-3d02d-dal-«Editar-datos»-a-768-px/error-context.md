# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qa_hu13_r2.spec.cjs >> CP-361 · usabilidad del modal «Editar datos» a 768 px
- Location: qa\apollo\scripts\qa_hu13_r2.spec.cjs:198:3

# Error details

```
Error: controles por debajo de 44 px

expect(received).toEqual(expected) // deep equality

- Expected  -  1
+ Received  + 32

- Array []
+ Array [
+   Object {
+     "h": 42,
+     "n": "nombres",
+     "w": 472,
+   },
+   Object {
+     "h": 42,
+     "n": "apellidos",
+     "w": 472,
+   },
+   Object {
+     "h": 42,
+     "n": "email",
+     "w": 472,
+   },
+   Object {
+     "h": 42,
+     "n": "dni",
+     "w": 472,
+   },
+   Object {
+     "h": 42,
+     "n": "Cancelar",
+     "w": 230,
+   },
+   Object {
+     "h": 42,
+     "n": "Guardar cambios",
+     "w": 230,
+   },
+ ]
```

# Page snapshot

```yaml
- generic [ref=f2e2]:
  - generic [ref=f2e3]:
    - link "Saltar al contenido" [ref=f2e4] [cursor=pointer]:
      - /url: "#contenido"
    - generic [ref=f2e5]:
      - complementary [ref=f2e6]:
        - img "Apollo" [ref=f2e9]
        - navigation "Navegación principal" [ref=f2e12]:
          - generic [ref=f2e13]:
            - paragraph [ref=f2e14]: Formación
            - list [ref=f2e15]:
              - listitem [ref=f2e16]:
                - link "Inicio" [ref=f2e17] [cursor=pointer]:
                  - /url: /admin
              - listitem [ref=f2e22]:
                - link "Capacitaciones" [ref=f2e23] [cursor=pointer]:
                  - /url: /admin/capacitaciones
              - listitem [ref=f2e27]:
                - link "Contenido IA" [ref=f2e28] [cursor=pointer]:
                  - /url: /admin/contenido-ia
              - listitem [ref=f2e33]:
                - link "Evaluación" [ref=f2e34] [cursor=pointer]:
                  - /url: /admin/evaluacion
          - generic [ref=f2e39]:
            - paragraph [ref=f2e40]: Organización
            - list [ref=f2e41]:
              - listitem [ref=f2e42]:
                - link "Usuarios" [ref=f2e43] [cursor=pointer]:
                  - /url: /admin/usuarios
              - listitem [ref=f2e50]:
                - link "Sedes" [ref=f2e51] [cursor=pointer]:
                  - /url: /admin/sedes
              - listitem [ref=f2e56]:
                - link "Áreas y puestos" [ref=f2e57] [cursor=pointer]:
                  - /url: /admin/areas-puestos
              - listitem [ref=f2e63]:
                - link "Archivos" [ref=f2e64] [cursor=pointer]:
                  - /url: /admin/archivos
          - generic [ref=f2e69]:
            - paragraph [ref=f2e70]: Seguimiento
            - list [ref=f2e71]:
              - listitem [ref=f2e72]:
                - link "Reportes" [ref=f2e73] [cursor=pointer]:
                  - /url: /admin/reportes
        - button "Cerrar sesión" [ref=f2e79] [cursor=pointer]
      - generic [ref=f2e84]:
        - banner [ref=f2e85]:
          - generic "QA HU13 Empresa A SAC" [ref=f2e87]:
            - generic [aria-hidden] [ref=f2e88]: QH
            - generic [ref=f2e89]:
              - generic [ref=f2e90]: Empresa actual
              - generic [ref=f2e91]: QA HU13 Empresa A SAC
          - generic: Usuarios
          - button "Notificaciones" [ref=f2e93] [cursor=pointer]
          - 'button "Cambiar tema (actual: Sistema)" [ref=f2e97] [cursor=pointer]'
          - button "Menú de perfil de hu13.admin.a" [ref=f2e100] [cursor=pointer]:
            - generic [aria-hidden] [ref=f2e101]: HU
            - generic [ref=f2e102]:
              - generic [ref=f2e103]: hu13.admin.a
              - generic [ref=f2e104]: Administrador de empresa
        - main [ref=f2e107]:
          - generic [ref=f2e108]:
            - generic [ref=f2e109]:
              - generic [ref=f2e110]:
                - heading "Usuarios" [level=1] [ref=f2e111]
                - paragraph [ref=f2e112]: Gestiona los usuarios y sus accesos dentro de tu empresa.
              - generic [ref=f2e113]:
                - button "Cargar Excel" [ref=f2e114] [cursor=pointer]
                - button "Nuevo usuario" [ref=f2e119] [cursor=pointer]
            - generic [ref=f2e121]:
              - generic [ref=f2e122]:
                - paragraph [ref=f2e124]: Total usuarios
                - paragraph [ref=f2e131]: "5"
              - generic [ref=f2e132]:
                - paragraph [ref=f2e134]: Activos
                - paragraph [ref=f2e139]: "5"
              - generic [ref=f2e140]:
                - paragraph [ref=f2e142]: Inactivos
                - paragraph [ref=f2e148]: "0"
            - region "Listado de usuarios" [ref=f2e149]:
              - generic [ref=f2e150]:
                - heading "Listado de usuarios" [level=2] [ref=f2e151]
                - paragraph [ref=f2e152]: 1 registro
              - search "Buscar usuarios" [ref=f2e154]:
                - generic [ref=f2e155]:
                  - generic [ref=f2e156]:
                    - generic [ref=f2e157]: Buscar por nombre, usuario o DNI
                    - searchbox "Buscar por nombre, usuario o DNI" [ref=f2e158]: Luis
                  - generic [ref=f2e159]:
                    - generic [ref=f2e160]:
                      - generic [ref=f2e161]: Estado
                      - combobox "Estado" [ref=f2e163]
                    - button "Filtros" [ref=f2e164] [cursor=pointer]
                    - button "Buscar" [ref=f2e166] [cursor=pointer]
                    - button "Limpiar" [ref=f2e170] [cursor=pointer]
              - generic [ref=f2e175] [cursor=pointer]:
                - checkbox "Seleccionar esta página" [ref=f2e176]
                - text: Seleccionar esta página
              - table "Usuarios de la empresa" [ref=f2e178]:
                - rowgroup [ref=f2e179]:
                  - row [ref=f2e180]:
                    - columnheader "Seleccionar" [ref=f2e181]
                    - columnheader "Nombre / Usuario" [ref=f2e183]
                    - columnheader "Documento" [ref=f2e184]
                    - columnheader "Rol" [ref=f2e185]
                    - columnheader "Sede / Área" [ref=f2e186]
                    - columnheader "Puesto" [ref=f2e187]
                    - columnheader "Estado" [ref=f2e188]
                    - columnheader "Acciones" [ref=f2e189]
                - rowgroup [ref=f2e190]:
                  - row [ref=f2e191]:
                    - cell [ref=f2e192]:
                      - checkbox "Seleccionar a Luis QA HU13" [ref=f2e193]
                    - cell "Luis QA HU13 @hu13.otro" [ref=f2e194]:
                      - generic [ref=f2e195]:
                        - generic [aria-hidden] [ref=f2e196]: LQ
                        - generic [ref=f2e197]:
                          - generic "Luis QA HU13" [ref=f2e198]
                          - generic [ref=f2e199]: "@hu13.otro"
                    - cell "DNI70000004" [ref=f2e200]
                    - cell "Trabajador" [ref=f2e201]
                    - cell "Sede Lima QA Operaciones" [ref=f2e202]:
                      - generic [ref=f2e203]:
                        - generic [ref=f2e204]: Sede Lima QA
                        - generic [ref=f2e205]: Operaciones
                    - cell "Operario QA" [ref=f2e206]
                    - cell "Activo" [ref=f2e207]
                    - cell [ref=f2e210]:
                      - button "Acciones para Luis QA HU13" [active] [ref=f2e211] [cursor=pointer]
              - paragraph [ref=f2e217]: Mostrando 1–1 de 1 registros
  - region "Notifications alt+T"
```

# Test source

```ts
  106 |   await dlg.getByRole('button', { name: 'Guardar cambios' }).click();
  107 |   await page.getByRole('alertdialog').getByRole('button', { name: 'Guardar cambios' }).click();
  108 |   await expect(page.getByRole('dialog')).toContainText(/ya está registrado/i);
  109 |   await foto(page, 'cp358-dni-repetido');
  110 |   expect(doc(105)).toBe('DNI 70000005');
  111 | });
  112 | 
  113 | test('CP-359 · solo el administrador de la propia empresa edita el DNI', async () => {
  114 |   const cuerpo = { dni: '72222222', numeroDocumentoAnterior: '70000004' };
  115 |   const ruta = `/usuarios/${id(104)}/datos`;
  116 |   const casos = [['sin sesión', '', 401], ['trabajador', (await entrarApi('hu13.trab')).cookie, 403], ['el propio titular', (await entrarApi('hu13.otro')).cookie, 403],
  117 |     ['supervisor', (await entrarApi('hu13.sup.a')).cookie, 403], ['administrador de otra empresa', (await entrarApi('hu13.admin.b', PASS, 'qa-hu13-b')).cookie, 404]];
  118 |   for (const [quien, cookie, esperado] of casos) {
  119 |     const r = await api(cookie, 'PATCH', ruta, cuerpo);
  120 |     test.info().annotations.push({ type: 'respuesta', description: `${quien} → ${r.status}` });
  121 |     expect.soft(r.status, quien).toBe(esperado);
  122 |   }
  123 |   const a = await entrarApi('hu13.admin.a');
  124 |   const propio = await api(a.cookie, 'PATCH', `/usuarios/${id(101)}/datos`, { dni: '72222223', numeroDocumentoAnterior: '70000001' });
  125 |   test.info().annotations.push({ type: 'respuesta', description: `administrador sobre sí mismo → ${propio.status}` });
  126 |   expect.soft(propio.status).toBe(400);
  127 |   expect(doc(104)).toBe('DNI 70000004');
  128 | });
  129 | 
  130 | test('CP-360 · la API valida formato, duplicado y edición sobre un documento desactualizado', async () => {
  131 |   const a = await entrarApi('hu13.admin.a');
  132 |   const ruta = `/usuarios/${id(104)}/datos`;
  133 |   for (const [nombre, cuerpo, esperado] of [
  134 |     ['7 dígitos', { dni: '1234567', numeroDocumentoAnterior: '70000004' }, 400],
  135 |     ['con letras', { dni: '1234567A', numeroDocumentoAnterior: '70000004' }, 400],
  136 |     ['9 dígitos', { dni: '123456789', numeroDocumentoAnterior: '70000004' }, 400],
  137 |     ['repetido', { dni: '70000005', numeroDocumentoAnterior: '70000004' }, 409],
  138 |     ['documento anterior desactualizado', { dni: '73333333', numeroDocumentoAnterior: '00000000' }, 409],
  139 |   ]) {
  140 |     const r = await api(a.cookie, 'PATCH', ruta, cuerpo);
  141 |     test.info().annotations.push({ type: 'respuesta', description: `${nombre} → ${r.status} ${JSON.stringify(r.body.message)}` });
  142 |     expect.soft(r.status, nombre).toBe(esperado);
  143 |   }
  144 |   expect(doc(104)).toBe('DNI 70000004');
  145 | });
  146 | 
  147 | test('CP-290 · API del perfil: consulta la cuenta y conserva el cambio de contraseña', async () => {
  148 |   const s = await entrarApi('hu13.otro');
  149 |   const p = await api(s.cookie, 'GET', '/perfil');
  150 |   expect(p.status).toBe(200);
  151 |   expect(p.body.usuario).toBe('hu13.otro');
  152 |   const r = await api(s.cookie, 'PATCH', '/perfil/seguridad/password', { passwordActual: PASS, passwordNueva: NUEVA, passwordConfirmacion: NUEVA });
  153 |   expect(r.status).toBe(200);
  154 |   expect((await entrarApi('hu13.otro')).status).toBe(401);
  155 |   expect((await entrarApi('hu13.otro', NUEVA)).status).toBe(200);
  156 | });
  157 | 
  158 | async function seguridad(browser, usuario, actual, nueva, confirmacion) {
  159 |   const s = await entrar(browser, usuario);
  160 |   await s.page.goto(`${WEB}/perfil#seguridad`);
  161 |   await s.page.locator('#perfil-clave-actual').fill(actual);
  162 |   await s.page.locator('#perfil-clave-nueva').fill(nueva);
  163 |   await s.page.locator('#perfil-clave-confirmacion').fill(confirmacion);
  164 |   await s.page.getByRole('button', { name: 'Actualizar contraseña' }).click();
  165 |   return s.page;
  166 | }
  167 | 
  168 | test('CP-294 · rechaza la contraseña actual incorrecta y conserva la vigente', async ({ browser }) => {
  169 |   const page = await seguridad(browser, 'hu13.clave', 'Otra-Clave-999!', NUEVA, NUEVA);
  170 |   await expect(page.getByRole('alert').first()).toBeVisible();
  171 |   await foto(page, 'cp294-clave-incorrecta');
  172 |   expect((await entrarApi('hu13.clave')).status).toBe(200);
  173 | });
  174 | 
  175 | test('CP-295 · rechaza una confirmación distinta y conserva la vigente', async ({ browser }) => {
  176 |   const page = await seguridad(browser, 'hu13.clave', PASS, NUEVA, `${NUEVA}x`);
  177 |   await expect(page.getByText('Las contraseñas nuevas no coinciden.')).toBeVisible();
  178 |   await foto(page, 'cp295-confirmacion-distinta');
  179 |   expect((await entrarApi('hu13.clave')).status).toBe(200);
  180 | });
  181 | 
  182 | test('CP-296 · la confirmación vacía impide el cambio', async ({ browser }) => {
  183 |   const page = await seguridad(browser, 'hu13.clave', PASS, NUEVA, '');
  184 |   expect(await page.locator('#perfil-clave-confirmacion').evaluate((e) => e.validity.valueMissing)).toBe(true);
  185 |   await foto(page, 'cp296-confirmacion-vacia');
  186 |   expect((await entrarApi('hu13.clave')).status).toBe(200);
  187 | });
  188 | 
  189 | test('CP-292 · CA1: el perfil confirma el cambio y solo acepta la contraseña nueva', async ({ browser }) => {
  190 |   const page = await seguridad(browser, 'hu13.clave', PASS, NUEVA, NUEVA);
  191 |   await expect(page.getByText('Contraseña actualizada.')).toBeVisible();
  192 |   await foto(page, 'cp292-confirmacion');
  193 |   expect((await entrarApi('hu13.clave')).status).toBe(401);
  194 |   expect((await entrarApi('hu13.clave', NUEVA)).status).toBe(200);
  195 | });
  196 | 
  197 | for (const [ancho, alto] of [[375, 812], [768, 1024], [1440, 900]]) {
  198 |   test(`CP-361 · usabilidad del modal «Editar datos» a ${ancho} px`, async ({ browser }) => {
  199 |     const { page } = await entrar(browser, 'hu13.admin.a', { viewport: { width: ancho, height: alto } });
  200 |     const dlg = await abrirAccion(page, 'Luis', 'Editar datos');
  201 |     await page.waitForTimeout(500);
  202 |     await foto(page, `cp361-modal-${ancho}`);
  203 |     const medidas = await dlg.locator('input, button').evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => ({ n: e.getAttribute('aria-label') || e.textContent.trim() || e.id.split('-').pop(), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) })));
  204 |     test.info().annotations.push({ type: 'medidas', description: medidas.map((m) => `${m.n} ${m.w}×${m.h}`).join(' · ') });
  205 |     expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
> 206 |     if (ancho < 1440) expect.soft(medidas.filter((m) => m.h < 44 || m.w < 44), 'controles por debajo de 44 px').toEqual([]);
      |                                                                                                                 ^ Error: controles por debajo de 44 px
  207 |     await page.keyboard.press('Escape');
  208 |     await expect(dlg).toBeHidden();
  209 |   });
  210 | }
  211 | 
  212 | test('CP-045 (HU-08) · se puede crear un usuario con carné de extranjería', async () => {
  213 |   const a = await entrarApi('hu13.admin.a');
  214 |   const r = await api(a.cookie, 'POST', '/usuarios', { nombres: 'Extranjero', apellidos: 'QA HU13', usuario: 'hu13.ce', tipoDocumento: 'CE', numeroDocumento: 'C12345678', rol: 'TRABAJADOR', sedeId: id(31), areaId: id(11), puestoId: id(21) });
  215 |   test.info().annotations.push({ type: 'respuesta', description: `POST /usuarios con CE → ${r.status} ${JSON.stringify(r.body.message ?? '')}` });
  216 |   expect(r.status).toBe(201);
  217 | });
  218 | 
```