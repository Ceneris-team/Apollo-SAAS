# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apo63.spec.cjs >> CP-296 exige completar los campos y conserva la clave vigente
- Location: qa-run\apo63.spec.cjs:179:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.fill: Test timeout of 30000ms exceeded.
Call log:
  - waiting for getByLabel('Contraseña actual', { exact: true })

```

# Page snapshot

```yaml
- generic [ref=f1e2]:
  - generic [ref=f1e3]:
    - link "Saltar al contenido" [ref=f1e4] [cursor=pointer]:
      - /url: "#contenido"
    - generic [ref=f1e5]:
      - complementary [ref=f1e6]:
        - img "Apollo" [ref=f1e9]
        - navigation "Navegación principal" [ref=f1e12]:
          - generic [ref=f1e13]:
            - paragraph [ref=f1e14]: Apollo
            - list [ref=f1e15]:
              - listitem [ref=f1e16]:
                - link "Inicio" [ref=f1e17] [cursor=pointer]:
                  - /url: /trabajador
              - listitem [ref=f1e22]:
                - link "Mis capacitaciones" [ref=f1e23] [cursor=pointer]:
                  - /url: /trabajador/capacitaciones
        - button "Cerrar sesión" [ref=f1e29] [cursor=pointer]
      - generic [ref=f1e34]:
        - banner [ref=f1e35]:
          - generic "Empresa ficticia QA" [ref=f1e36]:
            - generic [ref=f1e37]: EF
            - generic [ref=f1e38]:
              - generic [ref=f1e39]: Empresa actual
              - generic [ref=f1e40]: Empresa ficticia QA
          - generic: Mi perfil
          - 'button "Cambiar tema (actual: Sistema)" [ref=f1e42] [cursor=pointer]'
          - button "Menú de perfil de hu13.negativo" [ref=f1e45] [cursor=pointer]:
            - generic [ref=f1e46]: HU
            - generic [ref=f1e47]:
              - generic [ref=f1e48]: hu13.negativo
              - generic [ref=f1e49]: Trabajador
        - main [ref=f1e52]:
          - generic [ref=f1e53]:
            - generic [ref=f1e54]:
              - heading "Mi perfil" [level=1] [ref=f1e55]
              - paragraph [ref=f1e56]: Administra tu información personal, credenciales y preferencias.
            - tablist "Secciones de mi perfil" [ref=f1e57]:
              - tab "Datos personales" [ref=f1e58] [cursor=pointer]
              - tab "Seguridad" [active] [selected] [ref=f1e62] [cursor=pointer]
              - tab "Notificaciones" [ref=f1e66] [cursor=pointer]
            - tabpanel "Seguridad" [ref=f1e70]:
              - generic [ref=f1e71]:
                - generic [ref=f1e72]:
                  - generic [ref=f1e73]:
                    - generic [ref=f1e74]:
                      - heading "Estado de la cuenta" [level=2] [ref=f1e81]
                      - generic [ref=f1e82]: Activa
                    - generic [ref=f1e83]:
                      - term [ref=f1e84]: Último cambio de contraseña
                      - definition [ref=f1e85]: Sin fecha registrada
                  - generic [ref=f1e86]:
                    - generic [ref=f1e87]: Entorno Apollo
                    - heading "Gestión Central de Identidad" [level=2] [ref=f1e93]
                    - generic [ref=f1e94]:
                      - generic [ref=f1e95]: Rol
                      - generic [ref=f1e96]: Trabajador
                - generic [ref=f1e97]:
                  - generic [ref=f1e98]:
                    - generic [ref=f1e99]:
                      - generic [ref=f1e100]:
                        - heading "Cambiar contraseña" [level=2] [ref=f1e108]
                        - button "Mostrar contraseñas" [ref=f1e109] [cursor=pointer]
                      - group [ref=f1e113]:
                        - generic [ref=f1e114]:
                          - generic [ref=f1e115]: Contraseña actual *
                          - textbox "Contraseña actual *" [ref=f1e116]
                        - generic [ref=f1e117]:
                          - generic [ref=f1e118]: Nueva contraseña *
                          - textbox "Nueva contraseña *" [ref=f1e119]
                        - generic [ref=f1e120]:
                          - generic [ref=f1e121]: Confirmar nueva contraseña *
                          - textbox "Confirmar nueva contraseña *" [ref=f1e122]
                      - list "Requisitos de contraseña" [ref=f1e123]:
                        - listitem [ref=f1e124]:
                          - generic [ref=f1e127]: "Pendiente:"
                          - text: De 10 a 128 caracteres
                        - listitem [ref=f1e128]:
                          - generic [ref=f1e131]: "Pendiente:"
                          - text: Al menos una mayúscula
                        - listitem [ref=f1e132]:
                          - generic [ref=f1e135]: "Pendiente:"
                          - text: Al menos una minúscula
                        - listitem [ref=f1e136]:
                          - generic [ref=f1e139]: "Pendiente:"
                          - text: Al menos un dígito (0–9)
                        - listitem [ref=f1e140]:
                          - generic [ref=f1e143]: "Pendiente:"
                          - text: "Al menos un símbolo, como !, @ o #"
                    - paragraph [ref=f1e144]:
                      - generic [ref=f1e147]: Al cambiar la contraseña se cerrarán las demás sesiones. Tu sesión actual seguirá activa.
                    - generic [ref=f1e148]:
                      - button "Descartar cambios" [disabled] [ref=f1e149]
                      - button "Actualizar contraseña" [disabled] [ref=f1e150]
                  - generic [ref=f1e155]:
                    - generic [ref=f1e156]:
                      - heading "Autenticación en dos pasos (2FA)" [level=2] [ref=f1e162]
                      - generic [ref=f1e163]: No disponible
                    - paragraph [ref=f1e164]: Apollo aún no admite aplicaciones de autenticación ni códigos de respaldo.
                  - generic [ref=f1e165]:
                    - generic [ref=f1e166]:
                      - generic [ref=f1e172]:
                        - heading "Sesiones activas" [level=2] [ref=f1e173]
                        - paragraph [ref=f1e174]: Dispositivos con acceso vigente a Apollo.
                      - button "Cerrar las demás sesiones" [ref=f1e175] [cursor=pointer]
                    - list [ref=f1e176]:
                      - listitem [ref=f1e177]:
                        - generic [ref=f1e182]:
                          - generic [ref=f1e183]:
                            - generic [ref=f1e184]: Edge en Windows
                            - generic [ref=f1e185]: Sesión actual
                          - paragraph [ref=f1e186]:
                            - text: Última actividad ·
                            - time [ref=f1e187]: 3 dic. 2026, 10:51 a. m.
                      - listitem [ref=f1e188]:
                        - generic [ref=f1e193]:
                          - generic [ref=f1e194]: Navegador
                          - paragraph [ref=f1e196]:
                            - text: Última actividad ·
                            - time [ref=f1e197]: 3 dic. 2026, 10:51 a. m.
                        - button "Cerrar sesión" [ref=f1e198] [cursor=pointer]
                      - listitem [ref=f1e199]:
                        - generic [ref=f1e204]:
                          - generic [ref=f1e205]: Edge en Windows
                          - paragraph [ref=f1e207]:
                            - text: Última actividad ·
                            - time [ref=f1e208]: 3 dic. 2026, 10:51 a. m.
                        - button "Cerrar sesión" [ref=f1e209] [cursor=pointer]
                      - listitem [ref=f1e210]:
                        - generic [ref=f1e215]:
                          - generic [ref=f1e216]: Navegador
                          - paragraph [ref=f1e218]:
                            - text: Última actividad ·
                            - time [ref=f1e219]: 3 dic. 2026, 10:51 a. m.
                        - button "Cerrar sesión" [ref=f1e220] [cursor=pointer]
                      - listitem [ref=f1e221]:
                        - generic [ref=f1e226]:
                          - generic [ref=f1e227]: Edge en Windows
                          - paragraph [ref=f1e229]:
                            - text: Última actividad ·
                            - time [ref=f1e230]: 3 dic. 2026, 10:51 a. m.
                        - button "Cerrar sesión" [ref=f1e231] [cursor=pointer]
                      - listitem [ref=f1e232]:
                        - generic [ref=f1e237]:
                          - generic [ref=f1e238]: Navegador
                          - paragraph [ref=f1e240]:
                            - text: Última actividad ·
                            - time [ref=f1e241]: 3 dic. 2026, 10:51 a. m.
                        - button "Cerrar sesión" [ref=f1e242] [cursor=pointer]
                      - listitem [ref=f1e243]:
                        - generic [ref=f1e248]:
                          - generic [ref=f1e249]: Edge en Windows
                          - paragraph [ref=f1e251]:
                            - text: Última actividad ·
                            - time [ref=f1e252]: 3 dic. 2026, 10:51 a. m.
                        - button "Cerrar sesión" [ref=f1e253] [cursor=pointer]
                      - listitem [ref=f1e254]:
                        - generic [ref=f1e259]:
                          - generic [ref=f1e260]: Edge en Windows
                          - paragraph [ref=f1e262]:
                            - text: Última actividad ·
                            - time [ref=f1e263]: 3 dic. 2026, 10:51 a. m.
                        - button "Cerrar sesión" [ref=f1e264] [cursor=pointer]
                      - listitem [ref=f1e265]:
                        - generic [ref=f1e270]:
                          - generic [ref=f1e271]: Edge en Windows
                          - paragraph [ref=f1e273]:
                            - text: Última actividad ·
                            - time [ref=f1e274]: 3 dic. 2026, 10:50 a. m.
                        - button "Cerrar sesión" [ref=f1e275] [cursor=pointer]
  - region "Notifications alt+T"
```

# Test source

```ts
  1   | const { test, expect, request } = require(process.env.QA_PLAYWRIGHT_TEST);
  2   | const { join } = require('node:path');
  3   | 
  4   | const initial = process.env.QA_HU13_INITIAL;
  5   | const updated = process.env.QA_HU13_UPDATED;
  6   | const wrong = process.env.QA_HU13_WRONG;
  7   | const evidence = process.env.QA_EVIDENCE;
  8   | const tenant = 'qa-hu13';
  9   | const worker = 'hu13.trabajador';
  10  | const admin = 'hu13.admin';
  11  | const negative = 'hu13.negativo';
  12  | const workerId = '63630000-0000-4000-8000-000000000101';
  13  | 
  14  | async function apiContext() {
  15  |   return request.newContext({ baseURL: 'http://127.0.0.1:3063' });
  16  | }
  17  | 
  18  | function apiLogin(api, usuario, password) {
  19  |   return api.post('/api/auth/login', { data: { usuario, password, subdominio: tenant } });
  20  | }
  21  | 
  22  | async function uiLogin(page, user, password) {
  23  |   await page.goto('/login');
  24  |   await page.locator('#usuario').fill(user);
  25  |   await page.locator('#password').fill(password);
  26  |   const response = page.waitForResponse(r => new URL(r.url()).pathname === '/api/auth/login');
  27  |   await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  28  |   return (await response).status();
  29  | }
  30  | 
  31  | async function openProfile(page) {
  32  |   await page.goto('/perfil');
  33  |   await expect(page.getByRole('tab', { name: 'Seguridad' })).toBeVisible();
  34  | }
  35  | 
  36  | async function openSecurity(page) {
  37  |   await openProfile(page);
  38  |   await page.getByRole('tab', { name: 'Seguridad' }).click();
  39  | }
  40  | 
  41  | function screen(page, name) {
  42  |   return page.screenshot({ path: join(evidence, name), animations: 'disabled' });
  43  | }
  44  | 
  45  | async function fillChange(page, current, next, confirmation) {
> 46  |   await page.getByLabel('Contraseña actual', { exact: true }).fill(current);
      |                                                               ^ Error: locator.fill: Test timeout of 30000ms exceeded.
  47  |   await page.getByLabel('Nueva contraseña', { exact: true }).fill(next);
  48  |   await page.getByLabel('Confirmar nueva contraseña', { exact: true }).fill(confirmation);
  49  | }
  50  | 
  51  | const savePassword = page => page.getByRole('button', { name: 'Actualizar contraseña' });
  52  | const passwordResponse = page => page.waitForResponse(r =>
  53  |   r.request().method() === 'PATCH' && new URL(r.url()).pathname === '/api/perfil/seguridad/password');
  54  | 
  55  | test('CP-290 API devuelve el perfil y conserva el cambio de contraseña', async () => {
  56  |   const api = await apiContext();
  57  |   const fresh = await apiContext();
  58  |   try {
  59  |     expect((await apiLogin(api, 'hu13.api', initial)).status()).toBe(200);
  60  |     const before = await api.get('/api/perfil');
  61  |     expect(before.status()).toBe(200);
  62  |     expect((await before.json()).usuario).toBe('hu13.api');
  63  |     const change = await api.patch('/api/perfil/seguridad/password', {
  64  |       data: { passwordActual: initial, passwordNueva: updated, passwordConfirmacion: updated },
  65  |     });
  66  |     expect(change.status()).toBe(200);
  67  |     expect(typeof (await change.json()).passwordCambiadoEn).toBe('string');
  68  |     expect((await apiLogin(fresh, 'hu13.api', initial)).status()).toBe(401);
  69  |     expect((await apiLogin(fresh, 'hu13.api', updated)).status()).toBe(200);
  70  |     expect((await fresh.get('/api/perfil')).status()).toBe(200);
  71  |   } finally {
  72  |     await api.dispose();
  73  |     await fresh.dispose();
  74  |   }
  75  | });
  76  | 
  77  | test('CP-291 perfil del trabajador muestra DNI, sede y puesto sin edición', async ({ page }) => {
  78  |   expect(await uiLogin(page, worker, initial)).toBe(200);
  79  |   await openProfile(page);
  80  |   await expect(page.getByLabel('Documento de identidad')).toHaveValue('DNI 90006301');
  81  |   await expect(page.getByLabel('Documento de identidad')).not.toBeEditable();
  82  |   await expect(page.getByLabel('Sede', { exact: true })).toHaveValue('Sede QA Norte');
  83  |   await expect(page.getByLabel('Sede', { exact: true })).not.toBeEditable();
  84  |   await expect(page.getByText('Puesto QA Norte / Area QA', { exact: true })).toBeVisible();
  85  |   await expect(page.getByRole('textbox', { name: 'Puesto' })).toHaveCount(0);
  86  |   await screen(page, 'cp291-perfil.png');
  87  | });
  88  | 
  89  | test('CP-292 el perfil confirma el cambio y solo acepta la clave nueva', async ({ page, browser }) => {
  90  |   expect(await uiLogin(page, worker, initial)).toBe(200);
  91  |   await openSecurity(page);
  92  |   await fillChange(page, initial, updated, updated);
  93  |   const response = passwordResponse(page);
  94  |   await savePassword(page).click();
  95  |   expect((await response).status()).toBe(200);
  96  |   await expect(page.getByText('Contraseña actualizada.', { exact: true })).toBeVisible();
  97  |   await screen(page, 'cp292-confirmacion.png');
  98  |   const fresh = await browser.newContext({ baseURL: 'http://qa-hu13.apollo.localhost:5163' });
  99  |   try {
  100 |     const loginPage = await fresh.newPage();
  101 |     expect(await uiLogin(loginPage, worker, initial)).toBe(401);
  102 |     await expect(loginPage.getByText('Usuario o contraseña incorrectos.')).toBeVisible();
  103 |     await screen(loginPage, 'cp292-rechazo-anterior.png');
  104 |     expect(await uiLogin(loginPage, worker, updated)).toBe(200);
  105 |     await openProfile(loginPage);
  106 |     await screen(loginPage, 'cp292-ingreso-nueva.png');
  107 |   } finally {
  108 |     await fresh.close();
  109 |   }
  110 | });
  111 | 
  112 | test('CP-293 el cambio administrativo de sede y puesto se refleja en el perfil', async ({ page }) => {
  113 |   const api = await apiContext();
  114 |   try {
  115 |     expect((await apiLogin(api, admin, initial)).status()).toBe(200);
  116 |     const change = await api.patch('/api/usuarios/' + workerId + '/puesto', {
  117 |       data: {
  118 |         sedeId: '63630000-0000-4000-8000-000000000012',
  119 |         areaId: '63630000-0000-4000-8000-000000000021',
  120 |         puestoId: '63630000-0000-4000-8000-000000000032',
  121 |       },
  122 |     });
  123 |     expect(change.status()).toBe(200);
  124 |     expect(await uiLogin(page, worker, updated)).toBe(200);
  125 |     await openProfile(page);
  126 |     await expect(page.getByLabel('Sede', { exact: true })).toHaveValue('Sede QA Sur');
  127 |     await expect(page.getByText('Puesto QA Sur / Area QA', { exact: true })).toBeVisible();
  128 |     await screen(page, 'cp293-perfil-actualizado.png');
  129 |   } finally {
  130 |     await api.dispose();
  131 |   }
  132 | });
  133 | 
  134 | test('CP-293 inspección de opciones administrativas para cambiar DNI', async ({ page }) => {
  135 |   expect(await uiLogin(page, admin, initial)).toBe(200);
  136 |   await page.goto('/admin/usuarios');
  137 |   await page.getByPlaceholder('Buscar nombre, usuario o DNI').fill('90006301');
  138 |   const row = page.getByRole('row').filter({ hasText: '90006301' });
  139 |   await expect(row).toBeVisible();
  140 |   await screen(page, 'cp293-gestion-usuarios.png');
  141 |   const actions = await row.getByRole('button').evaluateAll(buttons =>
  142 |     buttons.map(button => button.getAttribute('aria-label') || button.getAttribute('title') || button.innerText));
  143 |   console.log('CP-293 acciones de fila:', JSON.stringify(actions));
  144 | });
  145 | 
  146 | test('CP-294 rechaza la contraseña actual incorrecta y conserva la vigente', async ({ page }) => {
```