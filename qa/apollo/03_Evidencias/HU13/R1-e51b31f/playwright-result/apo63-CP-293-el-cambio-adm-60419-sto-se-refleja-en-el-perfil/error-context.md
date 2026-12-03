# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: apo63.spec.cjs >> CP-293 el cambio administrativo de sede y puesto se refleja en el perfil
- Location: qa-run\apo63.spec.cjs:112:1

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 200
Received: 401
```

# Page snapshot

```yaml
- generic [ref=e2]:
  - main [ref=e3]:
    - generic [ref=e4]:
      - region "Acceso a Apollo" [ref=e5]:
        - generic [ref=e6]:
          - link "Apollo inicio" [ref=e7] [cursor=pointer]:
            - /url: /login
            - img "Apollo" [ref=e8]
          - 'button "Cambiar tema (actual: Sistema)" [ref=e9] [cursor=pointer]'
        - generic [ref=e12]:
          - paragraph [ref=e13]: Tu espacio de aprendizaje
          - heading "Qué bueno tenerte de vuelta" [level=1] [ref=e14]
          - paragraph [ref=e15]: Ingresa tus datos para continuar con tu formación.
          - alert [ref=e17]: Usuario o contraseña incorrectos.
          - generic [ref=e18]:
            - generic [ref=e19]:
              - generic [ref=e20]: Usuario
              - textbox "Usuario" [ref=e22]:
                - /placeholder: Tu nombre de usuario
                - text: hu13.trabajador
            - generic [ref=e23]:
              - generic [ref=e24]: Contraseña
              - generic [ref=e25]:
                - textbox "Contraseña" [ref=e26]:
                  - /placeholder: Tu contraseña
                  - text: Qa!3483fb3b15254
                - button "Mostrar contraseña" [ref=e27] [cursor=pointer]
            - generic [ref=e31]:
              - generic [ref=e32]:
                - checkbox "Recordar mi usuario" [ref=e33]
                - text: Recordar mi usuario
              - link "¿Necesitas ayuda?" [ref=e34] [cursor=pointer]:
                - /url: mailto:soporte@apollo.app
            - button "Ingresar" [ref=e35] [cursor=pointer]
            - paragraph [ref=e36]: Acceso seguro para tu organización
        - paragraph [ref=e40]: © 2026 Apollo · Formación que impulsa tu futuro
      - complementary "Aprendizaje y crecimiento" [ref=e41]:
        - generic [ref=e42]:
          - heading "Aprende. Crece. Avanza." [level=2] [ref=e47]
          - paragraph [ref=e48]: Todo tu desarrollo profesional, en un solo lugar. Continúa donde lo dejaste y alcanza tu próximo objetivo.
          - generic [ref=e49]: Un paso más cerca de tu próximo logro
  - region "Notifications alt+T"
```

# Test source

```ts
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
> 124 |     expect(await uiLogin(page, worker, updated)).toBe(200);
      |                                                  ^ Error: expect(received).toBe(expected) // Object.is equality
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
  147 |   expect(await uiLogin(page, negative, initial)).toBe(200);
  148 |   await openSecurity(page);
  149 |   await fillChange(page, wrong, updated, updated);
  150 |   const response = passwordResponse(page);
  151 |   await savePassword(page).click();
  152 |   const status = (await response).status();
  153 |   expect([400, 401, 403]).toContain(status);
  154 |   await expect(page.getByRole('alert')).toContainText(/contraseña|credenciales/i);
  155 |   await screen(page, 'cp294-clave-incorrecta.png');
  156 |   const fresh = await apiContext();
  157 |   try {
  158 |     expect((await apiLogin(fresh, negative, initial)).status()).toBe(200);
  159 |   } finally {
  160 |     await fresh.dispose();
  161 |   }
  162 | });
  163 | 
  164 | test('CP-295 rechaza confirmación distinta y conserva la clave vigente', async ({ page }) => {
  165 |   expect(await uiLogin(page, negative, initial)).toBe(200);
  166 |   await openSecurity(page);
  167 |   await fillChange(page, initial, updated, wrong);
  168 |   await savePassword(page).click();
  169 |   await expect(page.getByText('Las contraseñas nuevas no coinciden.')).toBeVisible();
  170 |   await screen(page, 'cp295-confirmacion-distinta.png');
  171 |   const fresh = await apiContext();
  172 |   try {
  173 |     expect((await apiLogin(fresh, negative, initial)).status()).toBe(200);
  174 |   } finally {
  175 |     await fresh.dispose();
  176 |   }
  177 | });
  178 | 
  179 | test('CP-296 exige completar los campos y conserva la clave vigente', async ({ page }) => {
  180 |   expect(await uiLogin(page, negative, initial)).toBe(200);
  181 |   await openSecurity(page);
  182 |   await fillChange(page, initial, updated, '');
  183 |   const required = page.getByLabel('Confirmar nueva contraseña', { exact: true });
  184 |   await expect(required).toHaveAttribute('required', '');
  185 |   await savePassword(page).click();
  186 |   expect(await required.evaluate(input => input.validity.valueMissing)).toBe(true);
  187 |   await screen(page, 'cp296-campo-obligatorio.png');
  188 |   const fresh = await apiContext();
  189 |   try {
  190 |     expect((await apiLogin(fresh, negative, initial)).status()).toBe(200);
  191 |   } finally {
  192 |     await fresh.dispose();
  193 |   }
  194 | });
  195 | 
```