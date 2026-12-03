# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: retest.spec.cjs >> CP-088 · alta, desactivación y reactivación
- Location: ..\Apollo-SAAS\qa\apollo\_local\APO-54-R2-81bbdb3\retest.spec.cjs:151:1

# Error details

```
Error: Sesión revocada al desactivar

expect(received).toBe(expected) // Object.is equality

Expected: 401
Received: 403
```

# Test source

```ts
  1   | const { test, expect, request } = require('C:/Proyectos/SIGMA/backend/node_modules/playwright/test');
  2   | const { randomUUID } = require('node:crypto');
  3   | const { resolve } = require('node:path');
  4   | 
  5   | const app = process.env.APO54_APP;
  6   | const { PrismaService } = require(resolve(app, 'apps/api/dist/prisma/prisma.service.js'));
  7   | const { hashPassword, verifyPassword } = require(resolve(app, 'apps/api/dist/auth/password.js'));
  8   | const db = new URL(process.env.DATABASE_URL);
  9   | if (db.hostname !== '127.0.0.1' || db.port !== '55454' || db.pathname !== '/apollo54') {
  10  |   throw new Error('Se requiere la base local desechable de APO-54.');
  11  | }
  12  | const prisma = new PrismaService();
  13  | const web = 'http://127.0.0.1:5154';
  14  | const subdominio = 'qa-apo54-ui';
  15  | const suffix = randomUUID().slice(0, 8);
  16  | const original = 'QaOriginal!' + randomUUID();
  17  | const admin = 'qa54a' + suffix;
  18  | const worker = 'qa54w' + suffix;
  19  | const byAttempt = (i) => worker + i;
  20  | const panel = '/mis-capacitaciones';
  21  | const change = '/cambiar-password';
  22  | let fixture;
  23  | let adminApi;
  24  | 
  25  | const login = (ctx, usuario, password) =>
  26  |   ctx.post('/api/auth/login', { data: { usuario, password, subdominio } });
  27  | const reset = (ctx, id) => ctx.post('/api/usuarios/' + id + '/restablecer-password');
> 28  | const status = (response, expected, action) => expect(response.status(), action).toBe(expected);
      |                                                                                  ^ Error: Sesión revocada al desactivar
  29  | 
  30  | async function webLogin(page, usuario, password) {
  31  |   await page.goto('/login');
  32  |   await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  33  |   await page.getByLabel('Contraseña', { exact: true }).fill(password);
  34  |   const pending = page.waitForResponse(r => r.url().endsWith('/api/auth/login') && r.request().method() === 'POST');
  35  |   await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  36  |   status(await pending, 200, 'Inicio de sesión');
  37  | }
  38  | async function resetFromList(page, username) {
  39  |   await page.locator('#buscar-usuarios').fill(username);
  40  |   const row = page.getByRole('row').filter({ hasText: username });
  41  |   await row.getByRole('button', { name: /acciones para/i }).click();
  42  |   await page.getByRole('menuitem', { name: 'Restablecer clave', exact: true }).click();
  43  |   await page.getByRole('alertdialog').getByRole('button', { name: 'Restablecer', exact: true }).click();
  44  |   const dialog = page.getByRole('dialog', { name: 'Contraseña restablecida' });
  45  |   const temporal = await dialog.locator('code').textContent();
  46  |   expect(typeof temporal === 'string' && temporal.length === 12, 'Formato de la temporal').toBe(true);
  47  |   await dialog.getByRole('button', { name: 'Entendido' }).click();
  48  |   return temporal;
  49  | }
  50  | 
  51  | test.beforeAll(async () => {
  52  |   const existing = await prisma.empresa.findUnique({ where: { subdominio } });
  53  |   const empresa = existing ?? await prisma.empresa.create({
  54  |     data: { razonSocial: 'Empresa sintética QA APO-54', subdominio, ruc: '20990054003' },
  55  |   });
  56  |   const empresaId = empresa.id;
  57  |   const sede = await prisma.sede.create({ data: { empresaId, nombre: 'Sede ' + suffix } });
  58  |   const area = await prisma.area.create({ data: { empresaId, nombre: 'Área ' + suffix } });
  59  |   const puesto = await prisma.puesto.create({ data: { empresaId, areaId: area.id, nombre: 'Puesto ' + suffix } });
  60  |   const passwordHash = await hashPassword(original);
  61  |   const accounts = await prisma.usuario.createManyAndReturn({
  62  |     data: [admin, worker, ...[1, 2, 3, 4].map(byAttempt)].map((usuario) => ({
  63  |       usuario, empresaId, passwordHash, nombres: 'Cuenta', apellidos: 'Sintética',
  64  |       rol: usuario === admin ? 'ADMINISTRADOR_EMPRESA' : 'TRABAJADOR',
  65  |       ...(usuario === admin ? {} : { sedeId: sede.id, areaId: area.id, puestoId: puesto.id }),
  66  |       debeCambiarPassword: false,
  67  |     })),
  68  |     select: { usuario: true, id: true },
  69  |   });
  70  |   fixture = { sede, area, puesto, accounts };
  71  |   adminApi = await request.newContext({ baseURL: web });
  72  |   status(await login(adminApi, admin, original), 200, 'Inicio del administrador');
  73  | });
  74  | 
  75  | test.afterAll(async () => {
  76  |   await adminApi?.dispose();
  77  |   await prisma.$disconnect();
  78  | });
  79  | 
  80  | test('CP-079 · temporal, hash y revocación de la sesión anterior', async ({ request: trabajador }) => {
  81  |   const id = fixture.accounts.find(account => account.usuario === worker).id;
  82  |   status(await login(trabajador, worker, original), 200, 'Inicio previo');
  83  |   status(await trabajador.get('/api/auth/me'), 200, 'Sesión previa activa');
  84  |   const respuesta = await reset(adminApi, id);
  85  |   status(respuesta, 200, 'Restablecimiento');
  86  |   const { passwordTemporal } = await respuesta.json();
  87  |   expect(typeof passwordTemporal === 'string' && passwordTemporal.length === 12 && passwordTemporal !== original,
  88  |     'Nueva temporal de 12 caracteres').toBe(true);
  89  |   const almacenado = await prisma.usuario.findUniqueOrThrow({ where: { id } });
  90  |   expect(almacenado.passwordHash.startsWith('$argon2id$'), 'Hash Argon2id almacenado').toBe(true);
  91  |   expect(await verifyPassword(passwordTemporal, almacenado.passwordHash), 'El hash corresponde a la temporal').toBe(true);
  92  |   expect(almacenado.debeCambiarPassword).toBe(true);
  93  |   expect(almacenado.sesionesDesde).not.toBeNull();
  94  |   status(await trabajador.get('/api/auth/me'), 401, 'Sesión anterior revocada');
  95  |   status(await login(trabajador, worker, original), 401, 'Contraseña anterior rechazada');
  96  |   const nueva = await login(trabajador, worker, passwordTemporal);
  97  |   status(nueva, 200, 'Ingreso con temporal');
  98  |   expect((await nueva.json()).user.debeCambiarPassword).toBe(true);
  99  |   const listado = await adminApi.get('/api/usuarios', { params: { estado: 'activo', nombre: worker } });
  100 |   status(listado, 200, 'Listado');
  101 |   const item = (await listado.json()).items.find(u => u.usuario === worker);
  102 |   expect(Boolean(item), 'Cuenta encontrada').toBe(true);
  103 |   expect(Object.keys(item)).not.toContain('passwordTemporal');
  104 |   expect(Object.keys(item)).not.toContain('passwordHash');
  105 |   console.log('CP-079 · Reset 200; hash Argon2id; sesión y contraseña anteriores 401; temporal 200 con cambio pendiente.');
  106 | });
  107 | 
  108 | for (const i of [1, 2, 3, 4]) {
  109 |   test('CP-080 · cambio obligatorio en cuenta ' + i + ' de 4', async ({ page, browser }, info) => {
  110 |     const username = byAttempt(i);
  111 |     await webLogin(page, admin, original);
  112 |     await expect(page).toHaveURL(/\/admin\/usuarios$/);
  113 |     const temporal = await resetFromList(page, username);
  114 |     const context = await browser.newContext({ baseURL: web, viewport: { width: 1240, height: 860 } });
  115 |     try {
  116 |       const workerPage = await context.newPage();
  117 |       await webLogin(workerPage, username, temporal);
  118 |       await expect(workerPage).toHaveURL(web + change);
  119 |       await expect(workerPage.getByRole('heading', { name: 'Crea tu nueva contraseña' })).toBeVisible();
  120 |       await workerPage.screenshot({ path: info.outputPath('cambio-obligatorio.png') });
  121 |       status(await workerPage.request.get('/api/mis-capacitaciones'), 403, 'API de capacitaciones con cambio pendiente');
  122 |       await workerPage.goto(panel);
  123 |       await expect(workerPage).toHaveURL(web + change);
  124 |       const definitiva = 'QaNueva!' + randomUUID();
  125 |       await workerPage.locator('#password-actual').fill(temporal);
  126 |       await workerPage.locator('#password-nueva').fill(definitiva);
  127 |       await workerPage.locator('input[autocomplete="new-password"]').last().fill(definitiva);
  128 |       const save = workerPage.waitForResponse(r => r.url().endsWith('/api/auth/cambiar-password') && r.request().method() === 'POST');
```