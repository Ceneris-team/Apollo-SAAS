# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apo28-browser.spec.cjs >> CP-094 · al volver a una sesión QA vencida, el navegador pide ingresar otra vez
- Location: ..\..\qa-run\apo28-browser.spec.cjs:109:1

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
> 32  |   await expect(page).not.toHaveURL(/\/login$/);
      |                                 ^ Error: response.json: Protocol error (Network.getResponseBody): No resource with given identifier found
  33  |   const selected = await page.evaluate(() => {
  34  |     const user = JSON.parse(sessionStorage.getItem('apollo-usuario-sesion') ?? '{}');
  35  |     return { role: user.role, tenantId: user.tenantId, email: user.email };
  36  |   });
  37  |   expect(selected).toEqual({
  38  |     role: fixture.people[label].rol, tenantId: fixture.people[label].empresaId, email: null,
  39  |   });
  40  | }
  41  | 
  42  | test.beforeEach(async ({ context }) => {
  43  |   await context.route('**/*', async (route) => {
  44  |     const { hostname } = new URL(route.request().url());
  45  |     if (hostname === '127.0.0.1' || hostname.endsWith('.localhost')) {
  46  |       await route.continue();
  47  |     } else {
  48  |       await route.abort();
  49  |     }
  50  |   });
  51  | });
  52  | 
  53  | test('CP-089 · superadministrador accede al inicio Empresas', async ({ page }, info) => {
  54  |   await signIn(page, 'superadmin');
  55  |   await expect(page).toHaveURL(/\/superadmin\/empresas$/);
  56  |   await expect(page.getByRole('heading', { name: 'Empresas', exact: true })).toBeVisible();
  57  |   await screenshot(page, info, 'superadmin');
  58  | });
  59  | 
  60  | test('CP-089 · administradora accede a Usuarios con su empresa', async ({ page }, info) => {
  61  |   await signIn(page, 'admin');
  62  |   await expect(page).toHaveURL(/\/admin\/usuarios$/);
  63  |   await expect(page.getByRole('heading', { name: 'Usuarios', exact: true })).toBeVisible();
  64  |   await expect(page.getByText('Empresa QA APO-28 A', { exact: true }).first()).toBeVisible();
  65  |   await screenshot(page, info, 'admin');
  66  | });
  67  | 
  68  | test('CP-089 · supervisor muestra su contexto de empresa al ingresar', async ({ page }, info) => {
  69  |   await signIn(page, 'supervisor');
  70  |   await expect(page.getByText('Empresa QA APO-28 A', { exact: true })).toBeVisible();
  71  |   await screenshot(page, info, 'supervisor');
  72  | });
  73  | 
  74  | for (const [company, label] of [['A', 'worker2'], ['B', 'worker']]) {
  75  |   test(`CP-089 · trabajador empresa ${company} no debe recibir el inicio administrativo`, async ({ page }, info) => {
  76  |     await signIn(page, label);
  77  |     await expect(page.getByText(`Empresa QA APO-28 ${company}`, { exact: true })).toBeVisible();
  78  |     await screenshot(page, info, `worker-${company.toLowerCase()}`);
  79  |     await expect(page.getByRole('navigation', { name: 'Administración' })).toHaveCount(0, { timeout: 1500 });
  80  |   });
  81  | }
  82  | 
  83  | test('CP-090 · ingreso de trabajador sin correo y sin solicitarlo en el formulario', async ({ page }) => {
  84  |   await page.goto(loginUrl('worker'));
  85  |   await expect(page.locator('input[type=email]')).toHaveCount(0);
  86  |   await signIn(page, 'worker');
  87  |   await expect(page.getByText('Empresa QA APO-28 B', { exact: true })).toBeVisible();
  88  | });
  89  | 
  90  | test('CP-091 · la pantalla muestra el mismo mensaje genérico para ambos errores', async ({ page }, info) => {
  91  |   const invalid = 'Usuario o contraseña incorrectos.';
  92  |   await page.goto(loginUrl('denial'));
  93  |   expect((await submit(page, fixture.people.denial.usuario, fixture.passwords.bad)).status()).toBe(401);
  94  |   await expect(page.getByText(invalid, { exact: true })).toBeVisible();
  95  |   await screenshot(page, info, 'invalid-password');
  96  |   expect((await submit(page, fixture.people.denial.usuario + 'x', fixture.passwords.correct)).status()).toBe(401);
  97  |   await expect(page.getByText(invalid, { exact: true })).toBeVisible();
  98  |   await screenshot(page, info, 'invalid-user');
  99  | });
  100 | 
  101 | test('CP-092 · mensaje de bloqueo después de cinco fallos', async ({ page }, info) => {
  102 |   await page.goto(loginUrl('lock'));
  103 |   for (const expected of [401, 401, 401, 401, 423]) {
  104 |     const response = await submit(page, fixture.people.lock.usuario, fixture.passwords.bad);
  105 |     expect(response.status()).toBe(expected);
  106 |     await expect(page.getByRole('button', { name: 'Ingresar', exact: true })).toBeEnabled();
  107 |   }
  108 |   expect((await submit(page, fixture.people.lock.usuario, fixture.passwords.correct)).status()).toBe(423);
  109 |   await expect(page.getByText('Tu cuenta está bloqueada temporalmente. Intenta nuevamente en 15 minutos.', { exact: true })).toBeVisible();
  110 |   await screenshot(page, info, 'locked');
  111 | });
  112 | 
  113 | test('CP-094 · al volver a una sesión QA vencida, el navegador pide ingresar otra vez', async ({ page }, info) => {
  114 |   await signIn(page, 'idle');
  115 |   await expect(page.getByText('Empresa QA APO-28 A', { exact: true })).toBeVisible();
  116 |   const id = fixture.people.idle.id;
  117 |   if (!/^[a-f0-9-]{36}$/.test(id)) throw new Error('Identificador QA inválido');
  118 |   const command = `UPDATE sesiones SET ultima_actividad=now()-interval '31 min', expira_en=now()-interval '1 min' WHERE usuario_id='${id}'::uuid AND revocada_en IS NULL`;
  119 |   const query = execFileSync('psql', ['-X', '--host=127.0.0.1', '--port=56428', '--username=apoqabase',
  120 |     '--dbname=apollo_apo28_qa', '--command', command], { windowsHide: true, encoding: 'utf8' });
  121 |   expect(query.trim()).toBe('UPDATE 1');
  122 |   const expired = page.waitForResponse((response) =>
  123 |     response.url().endsWith('/api/auth/refresh') && response.status() === 401);
  124 |   await page.reload();
  125 |   await expired;
  126 |   await expect(page).toHaveURL(/\/login$/);
  127 |   await expect(page.getByRole('button', { name: 'Ingresar', exact: true })).toBeVisible();
  128 |   await screenshot(page, info, 'expired');
  129 | });
  130 | 
  131 | test('CP-095 · APO-33 exige cambiar la contraseña temporal en el primer acceso', async ({ page }, info) => {
  132 |   await signIn(page, 'temporary');
```