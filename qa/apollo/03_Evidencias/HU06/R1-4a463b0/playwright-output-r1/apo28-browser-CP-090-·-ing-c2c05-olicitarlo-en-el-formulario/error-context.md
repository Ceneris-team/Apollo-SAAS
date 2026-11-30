# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apo28-browser.spec.cjs >> CP-090 · ingreso de trabajador sin correo y sin solicitarlo en el formulario
- Location: ..\..\qa-run\apo28-browser.spec.cjs:79:1

# Error details

```
Error: response.json: Protocol error (Network.getResponseBody): No resource with given identifier found
Response body is not available for a response that was navigated away from. Read response.body() before triggering any navigation.
```

# Test source

```ts
  1   | const { test, expect } = require('C:/Proyectos/SIGMA/backend/node_modules/playwright/test');
  2   | const { execFileSync } = require('node:child_process');
  3   | const { join } = require('node:path');
  4   | const fixture = JSON.parse(process.env.APO28_FIXTURE);
  5   | const artifacts = process.env.APO28_EVIDENCE;
  6   | const suffix = process.env.APO28_UI_ATTEMPT;
  7   | 
  8   | function loginUrl(label) {
  9   |   const company = fixture.companies.find(({ id }) => id === fixture.people[label].empresaId);
  10  |   const host = company ? `${company.subdominio}.qa.localhost` : '127.0.0.1';
  11  |   return `http://${host}:55428/login`;
  12  | }
  13  | 
  14  | async function screenshot(page, info, name) {
  15  |   const filename = join(artifacts, `ui-${suffix}-${name}.png`);
  16  |   await page.screenshot({ path: filename });
  17  |   await info.attach(name, { path: filename, contentType: 'image/png' });
  18  | }
  19  | 
  20  | async function submit(page, username, password) {
  21  |   await page.getByLabel('Usuario', { exact: true }).fill(username);
  22  |   await page.getByLabel('Contraseña', { exact: true }).fill(password);
  23  |   const result = page.waitForResponse((response) => response.url().endsWith('/api/auth/login'));
  24  |   await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  25  |   return await result;
  26  | }
  27  | 
  28  | async function signIn(page, label) {
  29  |   await page.goto(loginUrl(label));
  30  |   const result = await submit(page, fixture.people[label].usuario, fixture.passwords.correct);
  31  |   expect(result.status()).toBe(200);
> 32  |   const { user } = await result.json();
      |                                 ^ Error: response.json: Protocol error (Network.getResponseBody): No resource with given identifier found
  33  |   expect(user.role).toBe(fixture.people[label].rol);
  34  |   expect(user.tenantId).toBe(fixture.people[label].empresaId);
  35  |   expect(user.email).toBeNull();
  36  | }
  37  | 
  38  | test.beforeEach(async ({ context }) => {
  39  |   await context.route('**/*', async (route) => {
  40  |     const { hostname } = new URL(route.request().url());
  41  |     if (hostname === '127.0.0.1' || hostname.endsWith('.localhost')) {
  42  |       await route.continue();
  43  |     } else {
  44  |       await route.abort();
  45  |     }
  46  |   });
  47  | });
  48  | 
  49  | test('CP-089 · superadministrador accede al inicio Empresas', async ({ page }, info) => {
  50  |   await signIn(page, 'superadmin');
  51  |   await expect(page).toHaveURL(/\/superadmin\/empresas$/);
  52  |   await expect(page.getByRole('heading', { name: 'Empresas', exact: true })).toBeVisible();
  53  |   await screenshot(page, info, 'superadmin');
  54  | });
  55  | 
  56  | test('CP-089 · administradora accede a Usuarios con su empresa', async ({ page }, info) => {
  57  |   await signIn(page, 'admin');
  58  |   await expect(page).toHaveURL(/\/admin\/usuarios$/);
  59  |   await expect(page.getByRole('heading', { name: 'Usuarios', exact: true })).toBeVisible();
  60  |   await expect(page.getByText('Empresa QA APO-28 A', { exact: true }).first()).toBeVisible();
  61  |   await screenshot(page, info, 'admin');
  62  | });
  63  | 
  64  | test('CP-089 · supervisor muestra su contexto de empresa al ingresar', async ({ page }, info) => {
  65  |   await signIn(page, 'supervisor');
  66  |   await expect(page.getByText('Empresa QA APO-28 A', { exact: true })).toBeVisible();
  67  |   await screenshot(page, info, 'supervisor');
  68  | });
  69  | 
  70  | for (const [company, label] of [['A', 'worker2'], ['B', 'worker']]) {
  71  |   test(`CP-089 · trabajador empresa ${company} no debe recibir el inicio administrativo`, async ({ page }, info) => {
  72  |     await signIn(page, label);
  73  |     await expect(page.getByText(`Empresa QA APO-28 ${company}`, { exact: true })).toBeVisible();
  74  |     await screenshot(page, info, `worker-${company.toLowerCase()}`);
  75  |     await expect(page.getByRole('navigation', { name: 'Administración' })).toHaveCount(0, { timeout: 1500 });
  76  |   });
  77  | }
  78  | 
  79  | test('CP-090 · ingreso de trabajador sin correo y sin solicitarlo en el formulario', async ({ page }) => {
  80  |   await page.goto(loginUrl('worker'));
  81  |   await expect(page.locator('input[type=email]')).toHaveCount(0);
  82  |   await signIn(page, 'worker');
  83  |   await expect(page.getByText('Empresa QA APO-28 B', { exact: true })).toBeVisible();
  84  | });
  85  | 
  86  | test('CP-091 · la pantalla muestra el mismo mensaje genérico para ambos errores', async ({ page }, info) => {
  87  |   const invalid = 'Usuario o contraseña incorrectos.';
  88  |   await page.goto(loginUrl('denial'));
  89  |   expect((await submit(page, fixture.people.denial.usuario, fixture.passwords.bad)).status()).toBe(401);
  90  |   await expect(page.getByText(invalid, { exact: true })).toBeVisible();
  91  |   await screenshot(page, info, 'invalid-password');
  92  |   expect((await submit(page, fixture.people.denial.usuario + 'x', fixture.passwords.correct)).status()).toBe(401);
  93  |   await expect(page.getByText(invalid, { exact: true })).toBeVisible();
  94  |   await screenshot(page, info, 'invalid-user');
  95  | });
  96  | 
  97  | test('CP-092 · mensaje de bloqueo después de cinco fallos', async ({ page }, info) => {
  98  |   await page.goto(loginUrl('lock'));
  99  |   for (const expected of [401, 401, 401, 401, 423]) {
  100 |     const response = await submit(page, fixture.people.lock.usuario, fixture.passwords.bad);
  101 |     expect(response.status()).toBe(expected);
  102 |     await expect(page.getByRole('button', { name: 'Ingresar', exact: true })).toBeEnabled();
  103 |   }
  104 |   expect((await submit(page, fixture.people.lock.usuario, fixture.passwords.correct)).status()).toBe(423);
  105 |   await expect(page.getByText('Tu cuenta está bloqueada temporalmente. Intenta nuevamente en 15 minutos.', { exact: true })).toBeVisible();
  106 |   await screenshot(page, info, 'locked');
  107 | });
  108 | 
  109 | test('CP-094 · al volver a una sesión QA vencida, el navegador pide ingresar otra vez', async ({ page }, info) => {
  110 |   await signIn(page, 'idle');
  111 |   await expect(page.getByText('Empresa QA APO-28 A', { exact: true })).toBeVisible();
  112 |   const id = fixture.people.idle.id;
  113 |   if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('Identificador QA inválido');
  114 |   const command = `UPDATE sesiones SET ultima_actividad=now()-interval '31 min', expira_en=now()-interval '1 min' WHERE usuario_id='${id}'::uuid AND revocada_en IS NULL`;
  115 |   const query = execFileSync('psql', ['-X', '--host=127.0.0.1', '--port=56428', '--username=apoqabase',
  116 |     '--dbname=apollo_apo28_qa', '--command', command], { windowsHide: true, encoding: 'utf8' });
  117 |   expect(query.trim()).toBe('UPDATE 1');
  118 |   const expired = page.waitForResponse((response) =>
  119 |     response.url().endsWith('/api/auth/refresh') && response.status() === 401);
  120 |   await page.reload();
  121 |   await expired;
  122 |   await expect(page).toHaveURL(/\/login$/);
  123 |   await expect(page.getByRole('button', { name: 'Ingresar', exact: true })).toBeVisible();
  124 |   await screenshot(page, info, 'expired');
  125 | });
  126 | 
  127 | test('CP-095 · APO-33 exige cambiar la contraseña temporal en el primer acceso', async ({ page }, info) => {
  128 |   await signIn(page, 'temporary');
  129 |   await expect(page).toHaveURL(/\/cambiar-password$/);
  130 |   await expect(page.getByRole('heading', { name: 'Crea tu nueva contraseña' })).toBeVisible();
  131 |   await screenshot(page, info, 'temporary');
  132 | });
```