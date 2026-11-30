# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apo28-browser.spec.cjs >> CP-089 · trabajador empresa B no debe recibir el inicio administrativo
- Location: ..\..\qa-run\apo28-browser.spec.cjs:75:3

# Error details

```
Error: expect(locator).toHaveCount(expected) failed

Locator:  getByRole('navigation', { name: 'Administración' })
Expected: 0
Received: 1
Timeout:  1500ms

Call log:
  - Expect "toHaveCount" getByRole('navigation', { name: 'Administración' }) with timeout 1500ms
  - waiting for getByRole('navigation', { name: 'Administración' })
    15 × locator resolved to 1 element
       - unexpected value "1"

```

# Page snapshot

```yaml
- generic [ref=f1e2]:
  - generic [ref=f1e3]:
    - complementary [ref=f1e4]:
      - generic [ref=f1e5]:
        - generic [ref=f1e7]:
          - img "Apollo" [ref=f1e8]
          - generic [ref=f1e9]:
            - generic [ref=f1e10]: APOLLO
            - generic [ref=f1e11]: Compliance OS
        - generic [ref=f1e12]: MODO EJECUTIVO
        - navigation "Administración" [ref=f1e16]:
          - link "01 Resumen General" [ref=f1e17] [cursor=pointer]:
            - /url: "#resumen"
            - generic [ref=f1e18]: "01"
            - generic [ref=f1e19]: Resumen General
          - link "02 Gestión de Trabajadores" [ref=f1e20] [cursor=pointer]:
            - /url: "#trabajadores"
            - generic [ref=f1e21]: "02"
            - generic [ref=f1e22]: Gestión de Trabajadores
          - generic [ref=f1e23]:
            - generic [ref=f1e24]: "03"
            - generic [ref=f1e25]: Control de Exámenes & Notas
          - generic [ref=f1e26]:
            - generic [ref=f1e27]: "04"
            - generic [ref=f1e28]: Certificados Emitidos
          - generic [ref=f1e29]:
            - generic [ref=f1e30]: "05"
            - generic [ref=f1e31]: Reportes & Cumplimiento
      - generic [ref=f1e32]:
        - generic [ref=f1e33]:
          - generic [aria-hidden] [ref=f1e34]: settings
          - generic [ref=f1e35]: Configuración de Empresa
        - generic [ref=f1e36]:
          - generic [ref=f1e37]: SST AUDIT v2.4
          - generic [ref=f1e38]: EN LÍNEA
    - generic [ref=f1e39]:
      - banner [ref=f1e40]:
        - generic [ref=f1e41]:
          - generic [ref=f1e42]:
            - generic [ref=f1e43]: corporate_fare
            - generic [ref=f1e44]: Empresa QA APO-28 B
          - generic [ref=f1e45]: LÍDER SST / EMPRESA
        - generic [ref=f1e47]:
          - generic [ref=f1e48]:
            - generic [ref=f1e49]: Ing. Roberto Mendoza
            - generic [ref=f1e50]: Supervisor Titular SST
          - generic [ref=f1e51]: person
      - main [ref=f1e53]:
        - generic [ref=f1e54]:
          - generic [ref=f1e55]:
            - generic [ref=f1e56]:
              - generic [ref=f1e57]:
                - generic [ref=f1e58]: Dotación Activa
                - generic [ref=f1e59]: badge
              - generic [ref=f1e60]:
                - generic [ref=f1e61]: "248"
                - generic [ref=f1e62]: +12 mes
              - generic [ref=f1e63]:
                - generic [ref=f1e64]: Planta cubrimiento
                - generic [ref=f1e65]: 98.0%
            - generic [ref=f1e66]:
              - generic [ref=f1e67]:
                - generic [ref=f1e68]: Cumplimiento Cursos
                - generic [ref=f1e69]: verified
              - generic [ref=f1e70]:
                - generic [ref=f1e71]: 86.4%
                - generic [ref=f1e72]: +4.2% trim
            - generic [ref=f1e75]:
              - generic [ref=f1e76]:
                - generic [ref=f1e77]: Promedio Evaluaciones
                - generic [ref=f1e78]: analytics
              - generic [ref=f1e79]:
                - generic [ref=f1e80]: "16.8"
                - generic [ref=f1e81]: / 20
              - generic [ref=f1e82]:
                - generic [ref=f1e83]: Corte aprobatorio
                - generic [ref=f1e84]: = 14.0
            - generic [ref=f1e85]:
              - generic [ref=f1e86]:
                - generic [ref=f1e87]: Certificados Vigentes
                - generic [ref=f1e88]: card_membership
              - generic [ref=f1e89]:
                - generic [ref=f1e90]: "215"
                - generic [ref=f1e91]: activos
              - generic [ref=f1e92]:
                - generic [ref=f1e93]: En curso / Pendientes
                - generic [ref=f1e94]: 21 / 12
          - generic [ref=f1e95]:
            - generic [ref=f1e96]:
              - generic [ref=f1e97]:
                - table [ref=f1e98]:
                  - rowgroup [ref=f1e99]:
                    - row [ref=f1e100]:
                      - columnheader "Trabajador / DNI" [ref=f1e101]
                      - columnheader "Cargo / Área" [ref=f1e102]
                      - columnheader "Capacitaciones" [ref=f1e103]
                      - columnheader "Últ. Nota" [ref=f1e104]
                      - columnheader "Estado SST" [ref=f1e105]
                      - columnheader "Acción" [ref=f1e106]
                  - rowgroup [ref=f1e107]:
                    - row [ref=f1e108] [cursor=pointer]:
                      - cell "CM Carlos Mendoza Valle DNI 74829103" [ref=f1e109]:
                        - generic [ref=f1e110]:
                          - generic [ref=f1e111]: CM
                          - generic [ref=f1e112]:
                            - generic [ref=f1e113]: Carlos Mendoza Valle
                            - generic [ref=f1e114]: DNI 74829103
                      - cell "Operador Jumbo Mina Subterránea" [ref=f1e115]:
                        - generic [ref=f1e116]:
                          - generic [ref=f1e117]: Operador Jumbo
                          - generic [ref=f1e118]: Mina Subterránea
                      - cell "5 / 5 100%" [ref=f1e119]:
                        - generic [ref=f1e121]:
                          - generic [ref=f1e122]: 5 / 5
                          - generic [ref=f1e123]: 100%
                      - cell "18.5" [ref=f1e126]
                      - cell "Al Día" [ref=f1e127]
                      - cell [ref=f1e128]:
                        - button "Ficha" [pressed] [ref=f1e129]
                    - row [ref=f1e130] [cursor=pointer]:
                      - cell "AR Andrea Rivas Santillán DNI 45192830" [ref=f1e131]:
                        - generic [ref=f1e132]:
                          - generic [ref=f1e133]: AR
                          - generic [ref=f1e134]:
                            - generic [ref=f1e135]: Andrea Rivas Santillán
                            - generic [ref=f1e136]: DNI 45192830
                      - cell "Técnico Mecánico Planta Conc." [ref=f1e137]:
                        - generic [ref=f1e138]:
                          - generic [ref=f1e139]: Técnico Mecánico
                          - generic [ref=f1e140]: Planta Conc.
                      - cell "4 / 5 80%" [ref=f1e141]:
                        - generic [ref=f1e143]:
                          - generic [ref=f1e144]: 4 / 5
                          - generic [ref=f1e145]: 80%
                      - cell "16.0" [ref=f1e148]
                      - cell "En Curso" [ref=f1e149]
                      - cell [ref=f1e150]:
                        - button "Ver" [ref=f1e151]
                    - row [ref=f1e152] [cursor=pointer]:
                      - cell "JP Juan Carlos Pérez DNI 45892104" [ref=f1e153]:
                        - generic [ref=f1e154]:
                          - generic [ref=f1e155]: JP
                          - generic [ref=f1e156]:
                            - generic [ref=f1e157]: Juan Carlos Pérez
                            - generic [ref=f1e158]: DNI 45892104
                      - cell "Electricista Mant. Superficie" [ref=f1e159]:
                        - generic [ref=f1e160]:
                          - generic [ref=f1e161]: Electricista Mant.
                          - generic [ref=f1e162]: Superficie
                      - cell "5 / 5 100%" [ref=f1e163]:
                        - generic [ref=f1e165]:
                          - generic [ref=f1e166]: 5 / 5
                          - generic [ref=f1e167]: 100%
                      - cell "19.5" [ref=f1e170]
                      - cell "Al Día" [ref=f1e171]
                      - cell [ref=f1e172]:
                        - button "Ver" [ref=f1e173]
                    - row [ref=f1e174] [cursor=pointer]:
                      - cell "MD Marcos Delgado Ruiz DNI 70291044" [ref=f1e175]:
                        - generic [ref=f1e176]:
                          - generic [ref=f1e177]: MD
                          - generic [ref=f1e178]:
                            - generic [ref=f1e179]: Marcos Delgado Ruiz
                            - generic [ref=f1e180]: DNI 70291044
                      - cell "—" [ref=f1e181]
                      - cell "3 / 5 60%" [ref=f1e182]:
                        - generic [ref=f1e184]:
                          - generic [ref=f1e185]: 3 / 5
                          - generic [ref=f1e186]: 60%
                      - cell "11.5" [ref=f1e189]
                      - cell "Pendiente" [ref=f1e190]
                      - cell [ref=f1e191]:
                        - button "Ver" [ref=f1e192]
                    - row [ref=f1e193] [cursor=pointer]:
                      - cell "SM Sofía Morales Valdivia DNI 42109855" [ref=f1e194]:
                        - generic [ref=f1e195]:
                          - generic [ref=f1e196]: SM
                          - generic [ref=f1e197]:
                            - generic [ref=f1e198]: Sofía Morales Valdivia
                            - generic [ref=f1e199]: DNI 42109855
                      - cell "Sup. Junior Seguridad Prevención SST" [ref=f1e200]:
                        - generic [ref=f1e201]:
                          - generic [ref=f1e202]: Sup. Junior Seguridad
                          - generic [ref=f1e203]: Prevención SST
                      - cell "5 / 5 100%" [ref=f1e204]:
                        - generic [ref=f1e206]:
                          - generic [ref=f1e207]: 5 / 5
                          - generic [ref=f1e208]: 100%
                      - cell "—" [ref=f1e211]
                      - cell "Al Día" [ref=f1e212]
                      - cell [ref=f1e213]:
                        - button "Ver" [ref=f1e214]
                - generic [ref=f1e215]:
                  - generic [ref=f1e216]: MOSTRANDO 1-5 DE 248 TRABAJADORES
                  - generic [ref=f1e217]:
                    - button "ANTERIOR" [disabled] [ref=f1e218]
                    - generic [ref=f1e219]: PÁG 1 / 50
                    - button "SIGUIENTE" [disabled] [ref=f1e220]
              - generic [ref=f1e221]:
                - generic [ref=f1e222]: verified_user
                - generic [ref=f1e223]:
                  - generic [ref=f1e224]: Auditoría DS 024-2016-EM Minería
                  - generic [ref=f1e225]: Todos los registros y firmas digitales cumplen con la normativa nacional de seguridad laboral.
                - generic [ref=f1e226]: SIN OBSERVACIONES
            - generic [ref=f1e228]:
              - generic [ref=f1e229]:
                - generic [ref=f1e233]:
                  - generic [ref=f1e234]:
                    - heading "Carlos Mendoza Valle" [level=3] [ref=f1e235]
                    - generic [ref=f1e236]: verified
                  - generic [ref=f1e237]: "DNI: 74829103 · ID: OP-9021"
                  - generic [ref=f1e238]: Operador de Maquinaria Pesada · Operaciones Mina
                - generic [ref=f1e239]: LOTE A
              - generic [ref=f1e240]:
                - generic [ref=f1e241]:
                  - generic [ref=f1e242]: event_available
                  - generic [ref=f1e243]: Acreditación Vigente
                - generic [ref=f1e244]: "Vence: 28 Feb 2026"
              - generic [ref=f1e245]:
                - generic [ref=f1e246]:
                  - generic [ref=f1e247]: Horas Lectivas
                  - generic [ref=f1e248]: 18 hrs
                  - generic [ref=f1e249]: 100% asistido
                - generic [ref=f1e250]:
                  - generic [ref=f1e251]: Prom. Histórico
                  - generic [ref=f1e252]: "18.2"
                  - generic [ref=f1e253]: Escala / 20
                - generic [ref=f1e254]:
                  - generic [ref=f1e255]: Intentos
                  - generic [ref=f1e256]: 1 / 3
                  - generic [ref=f1e257]: 1er Intento OK
              - generic [ref=f1e258]:
                - generic [ref=f1e259]:
                  - generic [ref=f1e260]: Cursos Obligatorios DS-024 (4 Asignados)
                  - generic [ref=f1e261]: 4 APROBADOS
                - generic [ref=f1e262]:
                  - generic [ref=f1e263]:
                    - generic [ref=f1e264]: Bloqueo y Etiquetado LOTO
                    - generic [ref=f1e265]:
                      - generic [ref=f1e266]: "Nota: 18.5/20"
                      - generic [ref=f1e267]: ·
                      - generic [ref=f1e268]: 4 hrs lectivas
                  - button "picture_as_pdf PDF" [disabled] [ref=f1e269]:
                    - generic [ref=f1e270]: picture_as_pdf
                    - generic [ref=f1e271]: PDF
  - region "Notifications alt+T"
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
  32  |   await expect(page).not.toHaveURL(/\/login$/);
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
> 79  |     await expect(page.getByRole('navigation', { name: 'Administración' })).toHaveCount(0, { timeout: 1500 });
      |                                                                            ^ Error: expect(locator).toHaveCount(expected) failed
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
  133 |   await expect(page).toHaveURL(/\/cambiar-password$/);
  134 |   await expect(page.getByRole('heading', { name: 'Crea tu nueva contraseña' })).toBeVisible();
  135 |   await screenshot(page, info, 'temporary');
  136 | });
  137 | 
  138 | test('CP-097 · el formulario exige usuario y contraseña', async ({ page }) => {
  139 |   await page.goto(loginUrl('edge'));
  140 |   await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  141 |   const missing = await page.locator('input:invalid').evaluateAll((inputs) => inputs.map(({ name }) => name));
  142 |   expect(missing).toEqual(['username', 'password']);
  143 |   await expect(page).toHaveURL(/\/login$/);
  144 | });
  145 | 
```