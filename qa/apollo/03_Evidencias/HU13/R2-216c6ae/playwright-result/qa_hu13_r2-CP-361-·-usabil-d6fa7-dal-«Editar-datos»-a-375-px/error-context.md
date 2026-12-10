# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qa_hu13_r2.spec.cjs >> CP-361 · usabilidad del modal «Editar datos» a 375 px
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
+     "w": 295,
+   },
+   Object {
+     "h": 42,
+     "n": "apellidos",
+     "w": 295,
+   },
+   Object {
+     "h": 42,
+     "n": "email",
+     "w": 295,
+   },
+   Object {
+     "h": 42,
+     "n": "dni",
+     "w": 295,
+   },
+   Object {
+     "h": 42,
+     "n": "Cancelar",
+     "w": 142,
+   },
+   Object {
+     "h": 42,
+     "n": "Guardar cambios",
+     "w": 142,
+   },
+ ]
```

# Page snapshot

```yaml
- generic [ref=f2e2]:
  - generic [ref=f2e3]:
    - link "Saltar al contenido" [ref=f2e4] [cursor=pointer]:
      - /url: "#contenido"
    - banner [ref=f2e5]:
      - generic [ref=f2e6]:
        - img "Apollo" [ref=f2e7]
        - generic [ref=f2e8]: QA HU13 Empresa A SAC
        - button "Notificaciones" [ref=f2e9] [cursor=pointer]
        - 'button "Cambiar tema (actual: Sistema)" [ref=f2e13] [cursor=pointer]'
        - button "Menú de perfil de hu13.trab" [ref=f2e16] [cursor=pointer]:
          - generic [aria-hidden] [ref=f2e17]: HU
          - generic [ref=f2e18]:
            - generic [ref=f2e19]: hu13.trab
            - generic [ref=f2e20]: Trabajador
      - navigation "Mi formación" [ref=f2e23]:
        - link "Inicio" [ref=f2e24] [cursor=pointer]:
          - /url: /trabajador
        - link "Mis capacitaciones" [ref=f2e28] [cursor=pointer]:
          - /url: /trabajador/capacitaciones
        - link "Mi progreso y constancias" [ref=f2e31] [cursor=pointer]:
          - /url: /trabajador/progreso
    - main [ref=f2e35]:
      - generic [ref=f2e36]:
        - heading "Mi perfil" [level=1] [ref=f2e37]
        - paragraph [ref=f2e38]: Administra tu información personal, credenciales y preferencias.
      - tablist "Secciones de mi perfil" [ref=f2e39]:
        - tab "Datos personales" [selected] [ref=f2e40] [cursor=pointer]
        - tab "Seguridad" [ref=f2e44] [cursor=pointer]
        - tab "Notificaciones" [ref=f2e48] [cursor=pointer]
      - tabpanel "Datos personales" [ref=f2e52]:
        - generic [ref=f2e53]:
          - generic [ref=f2e54]:
            - generic [ref=f2e55]:
              - generic [ref=f2e56]:
                - generic [aria-hidden] [ref=f2e58]: RQ
                - button "Cambiar foto de perfil" [ref=f2e59] [cursor=pointer]
              - generic [ref=f2e63]:
                - heading "Rosa QA HU13" [level=2] [ref=f2e64]
                - paragraph [ref=f2e65]: "@hu13.trab"
              - generic [ref=f2e66]:
                - generic [ref=f2e67]: Trabajador
                - generic [ref=f2e68]: Activo
              - generic [ref=f2e69]:
                - button "Subir nueva foto" [ref=f2e70] [cursor=pointer]
                - button "Quitar" [disabled] [ref=f2e74]
            - generic [ref=f2e78]:
              - generic [ref=f2e79]: Entorno Apollo
              - heading "Gestión Central de Identidad" [level=2] [ref=f2e85]
              - generic [ref=f2e86]:
                - generic [ref=f2e87]: Rol
                - generic [ref=f2e88]: Trabajador
            - generic [ref=f2e95]:
              - paragraph [ref=f2e96]: Última actualización de perfil
              - paragraph [ref=f2e97]: Sin cambios registrados
          - generic [ref=f2e98]:
            - group [ref=f2e99]:
              - generic [ref=f2e100]:
                - heading "Identificación personal" [level=2] [ref=f2e109]
                - generic [ref=f2e110]:
                  - generic [ref=f2e111]:
                    - generic [ref=f2e112]: Nombres *
                    - textbox "Nombres *" [ref=f2e113]: Rosa
                  - generic [ref=f2e114]:
                    - generic [ref=f2e115]: Apellidos *
                    - textbox "Apellidos *" [ref=f2e116]: QA HU13
                  - generic [ref=f2e117]:
                    - generic [ref=f2e118]: Nombre de usuario
                    - textbox "Nombre de usuario" [ref=f2e119]: "@hu13.trab"
                    - paragraph [ref=f2e120]: Identificador fijo para iniciar sesión.
                  - generic [ref=f2e121]:
                    - generic [ref=f2e122]: Documento de identidad
                    - textbox "Documento de identidad" [ref=f2e123]: DNI 70000003
                    - paragraph [ref=f2e124]: Gestionado por la administración.
              - generic [ref=f2e125]:
                - heading "Datos corporativos y contacto" [level=2] [ref=f2e134]
                - generic [ref=f2e135]:
                  - generic [ref=f2e136]:
                    - generic [ref=f2e137]: Empresa
                    - textbox "Empresa" [ref=f2e138]: QA HU13 Empresa A SAC
                  - generic [ref=f2e139]:
                    - generic [ref=f2e140]: Sede
                    - textbox "Sede" [ref=f2e141]: Sede Lima QA
                  - generic [ref=f2e142]:
                    - generic [ref=f2e143]: Correo corporativo
                    - textbox "Correo corporativo" [ref=f2e144]
                  - generic [ref=f2e145]:
                    - generic [ref=f2e146]: Teléfono de contacto
                    - textbox "Teléfono de contacto" [ref=f2e147]:
                      - /placeholder: +51 987 654 321
                  - generic [ref=f2e148]:
                    - generic [ref=f2e149]: Cargo / Área funcional
                    - textbox "Cargo / Área funcional" [ref=f2e150]: Operario QA / Operaciones
                  - generic [ref=f2e151]:
                    - generic [ref=f2e152]: Región y zona horaria
                    - combobox "Región y zona horaria" [ref=f2e154]:
                      - option "Español (Perú) · Lima" [selected]
                      - option "Español (España) · Madrid"
                      - option "English (US) · New York"
            - paragraph [ref=f2e155]:
              - generic [ref=f2e158]: Para cambiar tu correo corporativo, confirma tu contraseña actual.
            - generic [ref=f2e159]:
              - button "Descartar cambios" [disabled] [ref=f2e160]
              - button "Guardar cambios" [disabled] [ref=f2e161]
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