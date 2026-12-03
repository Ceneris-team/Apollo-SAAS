# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apo63.spec.cjs >> CP-295 rechaza confirmación distinta y conserva la clave vigente
- Location: qa-run\apo63.spec.cjs:164:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: page.goto: net::ERR_ABORTED at http://qa-hu13.apollo.localhost:5163/perfil
Call log:
  - navigating to "http://qa-hu13.apollo.localhost:5163/perfil", waiting until "load"

```

# Page snapshot

```yaml
- generic [ref=f1e2]:
  - generic [ref=f1e3]:
    - link "Saltar al contenido" [ref=f1e4] [cursor=pointer]:
      - /url: "#contenido"
    - banner [ref=f1e5]:
      - generic [ref=f1e6]:
        - img "Apollo" [ref=f1e7]
        - generic [ref=f1e8]: Empresa ficticia QA
        - button "Notificaciones" [ref=f1e9] [cursor=pointer]
        - 'button "Cambiar tema (actual: Sistema)" [ref=f1e13] [cursor=pointer]'
        - button "Menú de perfil de hu13.negativo" [ref=f1e16] [cursor=pointer]:
          - generic [ref=f1e17]: HU
          - generic [ref=f1e18]:
            - generic [ref=f1e19]: hu13.negativo
            - generic [ref=f1e20]: Trabajador
    - main [ref=f1e23]:
      - generic [ref=f1e24]:
        - generic [ref=f1e25]:
          - heading "Hola, Carmen" [level=1] [ref=f1e26]
          - paragraph [ref=f1e27]: "Capacitaciones para tu puesto: Puesto QA Norte"
        - generic [ref=f1e28]:
          - paragraph [ref=f1e33]: No tienes capacitaciones asignadas
          - paragraph [ref=f1e34]: Cuando tu empresa te asigne una, aparecerá aquí.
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
> 32  |   await page.goto('/perfil');
      |              ^ Error: page.goto: net::ERR_ABORTED at http://qa-hu13.apollo.localhost:5163/perfil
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
  46  |   await page.getByLabel('Contraseña actual', { exact: true }).fill(current);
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
```