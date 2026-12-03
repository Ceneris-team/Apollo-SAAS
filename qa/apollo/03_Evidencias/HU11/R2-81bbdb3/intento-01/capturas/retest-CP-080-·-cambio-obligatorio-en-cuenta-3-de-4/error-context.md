# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: retest.spec.cjs >> CP-080 · cambio obligatorio en cuenta 3 de 4
- Location: ..\Apollo-SAAS\qa\apollo\_local\APO-54-R2-81bbdb3\retest.spec.cjs:109:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Mis capacitaciones' })
Expected: visible
Timeout: 8500ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('heading', { name: 'Mis capacitaciones' }) with timeout 8500ms
  - waiting for getByRole('heading', { name: 'Mis capacitaciones' })

```

```yaml
- link "Saltar al contenido":
  - /url: "#contenido"
- banner:
  - img "Apollo"
  - text: Empresa sintética QA APO-54
  - button "Notificaciones"
  - 'button "Cambiar tema (actual: Sistema)"'
  - button "Menú de perfil de qa54w71b278333": qa54w71b278333 Trabajador
- main:
  - heading "Hola, Cuenta" [level=1]
  - paragraph: "Capacitaciones para tu puesto: Puesto 71b27833"
  - paragraph: No tienes capacitaciones asignadas
  - paragraph: Cuando tu empresa te asigne una, aparecerá aquí.
- region "Notifications alt+T"
```

# Test source

```ts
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
  129 |       await workerPage.locator('form button[type="submit"]').click();
  130 |       status(await save, 200, 'Cambio de contraseña');
  131 |       await expect(workerPage).toHaveURL(web + panel);
> 132 |       await expect(workerPage.getByRole('heading', { name: 'Hola, Cuenta' })).toBeVisible();
      |                                                                                     ^ Error: expect(locator).toBeVisible() failed
  133 |       await workerPage.screenshot({ path: info.outputPath('panel-tras-cambio.png') });
  134 |       status(await workerPage.request.get('/api/mis-capacitaciones'), 200, 'API de capacitaciones tras el cambio');
  135 |       const fresh = await request.newContext({ baseURL: web });
  136 |       try {
  137 |         status(await login(fresh, username, temporal), 401, 'Temporal invalidada');
  138 |         const relogin = await login(fresh, username, definitiva);
  139 |         status(relogin, 200, 'Ingreso nuevo con definitiva');
  140 |         expect((await relogin.json()).user.debeCambiarPassword).toBe(false);
  141 |       } finally {
  142 |         await fresh.dispose();
  143 |       }
  144 |       console.log('CP-080 · Formulario de cambio y API 403 antes; redirección desde el panel; acceso y API 200 tras el cambio.');
  145 |     } finally {
  146 |       await context.close();
  147 |     }
  148 |   });
  149 | }
  150 | 
  151 | test('CP-088 · alta, desactivación y reactivación', async ({ request: trabajador }) => {
  152 |   const usuario = worker + 'r';
  153 |   const alta = await adminApi.post('/api/usuarios', { data: {
  154 |     nombres: 'Cuenta', apellidos: 'Sintética', usuario, tipoDocumento: 'DNI',
  155 |     numeroDocumento: String(10_000_000 + (parseInt(suffix, 16) % 89_999_999)),
  156 |     rol: 'TRABAJADOR', sedeId: fixture.sede.id, areaId: fixture.area.id, puestoId: fixture.puesto.id,
  157 |   } });
  158 |   status(alta, 201, 'Alta');
  159 |   const { usuario: cuenta, passwordTemporal } = await alta.json();
  160 |   const url = '/api/usuarios/' + cuenta.id;
  161 |   status(await login(trabajador, usuario, passwordTemporal), 200, 'Ingreso tras el alta');
  162 |   status(await adminApi.patch(url + '/desactivar'), 200, 'Desactivación');
  163 |   status(await trabajador.get('/api/auth/me'), 401, 'Sesión revocada al desactivar');
  164 |   status(await login(trabajador, usuario, passwordTemporal), 403, 'Ingreso con cuenta inactiva');
  165 |   status(await adminApi.patch(url + '/reactivar'), 200, 'Reactivación');
  166 |   expect((await prisma.usuario.findUniqueOrThrow({ where: { id: cuenta.id } })).activo).toBe(true);
  167 |   status(await login(trabajador, usuario, passwordTemporal), 200, 'Ingreso tras reactivar');
  168 |   status(await trabajador.get('/api/auth/me'), 200, 'Sesión tras reactivar');
  169 |   console.log('CP-088 · Alta 201; ingreso 200, 403 tras desactivar y 200 después de reactivar.');
  170 | });
  171 | 
  172 | 
```