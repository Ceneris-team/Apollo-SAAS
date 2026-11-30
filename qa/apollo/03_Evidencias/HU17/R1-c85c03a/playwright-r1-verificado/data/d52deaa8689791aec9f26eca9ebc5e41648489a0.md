# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apo84.spec.cjs >> CP-126 · el contrato de roles se cumple con sesiones reales
- Location: qa-run\apo84.spec.cjs:208:1

# Error details

```
Error: Inicio de sesión

expect(received).toBe(expected) // Object.is equality

Expected: 200
Received: 401
```

# Test source

```ts
  1   | const { test, expect, request } = require('C:/Proyectos/SIGMA/backend/node_modules/playwright/test');
  2   | const { randomUUID } = require('node:crypto');
  3   | const { join } = require('node:path');
  4   | const { PrismaService } = require('../apps/api/dist/prisma/prisma.service');
  5   | const { hashPassword } = require('../apps/api/dist/auth/password');
  6   | 
  7   | const db = new PrismaService();
  8   | const platform = 'http://127.0.0.1:51484';
  9   | const suffix = randomUUID().slice(0, 7);
  10  | const tenantA = 'apo84a-' + suffix;
  11  | const tenantB = 'apo84b-' + suffix;
  12  | const host = (tenant) => 'http://' + tenant + '.qa.localhost:51484';
  13  | const modulePath = '/api/capacitaciones';
  14  | const password = 'Qa8!' + randomUUID();
  15  | const valid = { descripcion: 'Seguridad en planta QA', categoria: 'Inducción', duracionMinutos: 60, intentos: 2 };
  16  | let companies;
  17  | let users;
  18  | 
  19  | test.beforeAll(async () => {
  20  |   const rucPrefix = String(Number.parseInt(suffix, 16)).padStart(9, '0');
  21  |   companies = {
  22  |     a: await db.empresa.create({ data: { ruc: rucPrefix + '01', subdominio: tenantA, razonSocial: 'Empresa ficticia QA A' } }),
  23  |     b: await db.empresa.create({ data: { ruc: rucPrefix + '02', subdominio: tenantB, razonSocial: 'Empresa ficticia QA B' } }),
  24  |   };
  25  |   const passwordHash = await hashPassword(password);
  26  |   const fixture = (usuario, rol, empresaId, debeCambiarPassword = false) =>
  27  |     db.usuario.create({ data: { usuario, nombres: 'Cuenta', apellidos: 'Prueba QA', rol, empresaId, passwordHash, debeCambiarPassword } });
  28  |   users = {
  29  |     admin: await fixture('qa84admin', 'ADMINISTRADOR_EMPRESA', companies.a.id),
  30  |     supervisor: await fixture('qa84supervisor', 'SUPERVISOR', companies.a.id),
  31  |     supervisorB: await fixture('qa84supervisorb', 'SUPERVISOR', companies.b.id),
  32  |     worker: await fixture('qa84trabajador', 'TRABAJADOR', companies.a.id),
  33  |     root: await fixture('qa84plataforma', 'SUPERADMIN', null),
  34  |     temporal: await fixture('qa84temporal', 'SUPERVISOR', companies.a.id, true),
  35  |   };
  36  | });
  37  | test.afterAll(() => db.$disconnect());
  38  | 
  39  | async function session(tenant, user, use) {
  40  |   const api = await request.newContext({ baseURL: platform });
  41  |   try {
  42  |     if (user) {
  43  |       const response = await api.post('/api/auth/login', {
  44  |         data: { usuario: user.usuario, password, ...(tenant ? { subdominio: tenant } : {}) },
  45  |       });
> 46  |       expect(response.status(), 'Inicio de sesión').toBe(200);
      |                                                     ^ Error: Inicio de sesión
  47  |     }
  48  |     return await use(api);
  49  |   } finally {
  50  |     await api.dispose();
  51  |   }
  52  | }
  53  | async function browserLogin(page, user) {
  54  |   await page.goto(host(tenantA) + '/login');
  55  |   await page.getByLabel('Usuario', { exact: true }).fill(user.usuario);
  56  |   await page.getByLabel('Contraseña', { exact: true }).fill(password);
  57  |   const response = page.waitForResponse((res) => res.url().endsWith('/api/auth/login'));
  58  |   await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  59  |   expect((await response).status(), 'Inicio de sesión visible').toBe(200);
  60  | }
  61  | async function screenshot(page, info, label) {
  62  |   const file = join(process.env.APO84_EVIDENCE, process.env.APO84_RUN + '-' + label + '.png');
  63  |   await page.screenshot({ path: file });
  64  |   await info.attach(label, { path: file, contentType: 'image/png' });
  65  | }
  66  | async function saveObservations(info, name, value) {
  67  |   await info.attach(name, { body: JSON.stringify(value, null, 2), contentType: 'application/json' });
  68  | }
  69  | async function freshForm(page) {
  70  |   await page.getByRole('button', { name: 'Nueva capacitación' }).click();
  71  | }
  72  | async function fillForm(page, title) {
  73  |   for (const [name, value] of Object.entries({ ...valid, titulo: title })) {
  74  |     await page.locator('#' + name).fill(String(value));
  75  |   }
  76  | }
  77  | function rowFor(title, user) {
  78  |   return db.capacitacion.findFirst({ where: { titulo: title, creadoPorId: user.id } });
  79  | }
  80  | async function create(api, title, note) {
  81  |   const response = await api.post(modulePath, {
  82  |     data: { ...valid, titulo: title, ...(note === undefined ? {} : { notaMinima: note }) },
  83  |   });
  84  |   expect(response.status(), 'Alta válida').toBe(201);
  85  |   const result = await response.json();
  86  |   expect(result).toMatchObject({ estado: 'DRAFT', notaMinima: note ?? 11 });
  87  |   return result;
  88  | }
  89  | 
  90  | test('CP-121 · nota 11 al omitirla con cada rol autorizado', async ({}, info) => {
  91  |   const observed = [];
  92  |   for (const role of ['admin', 'supervisor']) {
  93  |     const result = await session(tenantA, users[role], (api) => create(api, 'QA84 API default ' + role));
  94  |     const persisted = await rowFor(result.titulo, users[role]);
  95  |     expect(persisted).toMatchObject({ id: result.id, empresaId: companies.a.id, estado: 'DRAFT', notaMinima: 11 });
  96  |     observed.push({ role, http: 201, estado: persisted.estado, nota: persisted.notaMinima });
  97  |   }
  98  |   await saveObservations(info, 'respuesta-y-persistencia', observed);
  99  | });
  100 | 
  101 | for (const [role, landing, target] of [
  102 |   ['admin', '/admin/usuarios', '/admin/capacitaciones'],
  103 |   ['supervisor', '/supervisor/capacitaciones', '/supervisor/capacitaciones'],
  104 | ]) {
  105 |   test('CP-122 · creación visible y persistente como ' + role, async ({ page }, info) => {
  106 |     await browserLogin(page, users[role]);
  107 |     await expect(page).toHaveURL(host(tenantA) + landing);
  108 |     if (landing !== target) {
  109 |       await page.getByRole('link', { name: 'Capacitaciones', exact: true }).click();
  110 |       await expect(page).toHaveURL(host(tenantA) + target);
  111 |     }
  112 |     await freshForm(page);
  113 |     expect(await page.locator('#notaMinima').inputValue()).toBe('11');
  114 |     const title = 'QA84 UI ' + role;
  115 |     await fillForm(page, title);
  116 |     const response = page.waitForResponse((res) => res.url().endsWith(modulePath) && res.request().method() === 'POST');
  117 |     await page.getByRole('button', { name: 'Crear', exact: true }).click();
  118 |     expect((await response).status(), 'Guardado visible').toBe(201);
  119 |     await expect(page.getByRole('status')).toContainText('Capacitación creada en Borrador');
  120 |     await page.reload();
  121 |     const row = page.getByRole('row').filter({ hasText: title });
  122 |     await expect(row).toContainText('Borrador');
  123 |     await expect(row).toContainText('11 / 20');
  124 |     const persisted = await rowFor(title, users[role]);
  125 |     expect(persisted).toMatchObject({ empresaId: companies.a.id, estado: 'DRAFT', notaMinima: 11 });
  126 |     await screenshot(page, info, 'borrador-' + role);
  127 |   });
  128 | }
  129 | 
  130 | test('CP-123 · los seis campos obligatorios se resaltan y conservan el foco', async ({ page }, info) => {
  131 |   await browserLogin(page, users.supervisor);
  132 |   await expect(page).toHaveURL(host(tenantA) + '/supervisor/capacitaciones');
  133 |   const fields = ['titulo', 'descripcion', 'categoria', 'duracionMinutos', 'notaMinima', 'intentos'];
  134 |   const countsBefore = await db.capacitacion.count({ where: { creadoPorId: users.supervisor.id } });
  135 |   const posts = [];
  136 |   page.on('request', (req) => {
  137 |     if (req.url().endsWith(modulePath) && req.method() === 'POST') posts.push(req.method());
  138 |   });
  139 |   await freshForm(page);
  140 |   const observed = [];
  141 |   for (const field of fields) {
  142 |     await test.step(field + ' vacío', async () => {
  143 |       await fillForm(page, 'QA84 no guardar');
  144 |       await page.locator('#notaMinima').fill('11');
  145 |       const input = page.locator('#' + field);
  146 |       await input.fill('');
```