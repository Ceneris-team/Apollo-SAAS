import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.APO54_PLAYWRIGHT_PATH ?? 'playwright');
const { PrismaService } = require('../../../apps/api/dist/prisma/prisma.service.js');
const { hashPassword } = require('../../../apps/api/dist/auth/password.js');
const web = 'http://127.0.0.1:5154';
const subdominio = 'qa-apo54-ui';
const salida = resolve(process.argv[2] ?? 'qa/apollo/_trabajo/APO-54_r1/03_Evidencias/HU11');
const db = new URL(process.env.DATABASE_URL ?? 'postgresql://invalid/invalid');
assert.equal(db.hostname, '127.0.0.1');
assert.equal(db.port, '55454');
assert.equal(db.pathname, '/apollo54');

const password = randomUUID();
const secretos = [password];
const nombres = ['qa54uicancelar', 'qa54uitemporal', ...Array.from({ length: 4 }, (_, i) => `qa54uicambio${i + 1}`)];
const prisma = new PrismaService();
const resultados = [];
let browser;
let empresaId;

async function iniciar(page, usuario, clave) {
  await page.goto(`${web}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(clave);
  const peticion = page.waitForResponse((response) =>
    response.url() === `${web}/api/auth/login` && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  return peticion;
}

async function fila(page, usuario) {
  await page.locator('#buscar-usuarios').fill(usuario);
  const row = page.getByRole('row').filter({ hasText: usuario });
  await row.waitFor();
  return row;
}

async function accion(page, row, nombre) {
  await row.getByRole('button', { name: /acciones para/i }).click();
  await page.getByRole('menuitem', { name: nombre, exact: true }).click();
  return page.getByRole('alertdialog');
}

async function temporalDesdeListado(page, usuario, evidencia) {
  const row = await fila(page, usuario);
  const confirmar = await accion(page, row, 'Restablecer clave');
  await confirmar.getByRole('button', { name: 'Restablecer', exact: true }).click();
  const datos = page.getByRole('dialog', { name: 'Contraseña restablecida' });
  await datos.waitFor();
  const codigo = datos.locator('code');
  const temporal = await codigo.textContent();
  assert.ok(typeof temporal === 'string' && temporal.length === 12, 'Se espera una temporal de 12 caracteres');
  secretos.push(temporal);
  if (evidencia) await page.screenshot({
    path: resolve(salida, evidencia), mask: [codigo], maskColor: '#111827',
  });
  await datos.getByRole('button', { name: 'Entendido' }).click();
  await datos.waitFor({ state: 'hidden' });
  return temporal;
}

async function caso(id, admin, ejecutar, intento = 1) {
  try {
    await admin.goto(`${web}/admin/usuarios`);
    const detalle = await ejecutar();
    resultados.push({ id, intento, estado: 'Aprobado', detalle });
  } catch (error) {
    const detalle = secretos.reduce(
      (texto, secreto) => texto.replaceAll(secreto, '[enmascarado]'),
      String(error.message),
    );
    resultados.push({ id, intento, estado: 'Fallido', detalle });
  }
}

try {
  await mkdir(salida, { recursive: true });
  const empresa = await prisma.empresa.create({
    data: { razonSocial: 'QA APO54 Navegador', subdominio, ruc: '20990054003' },
  });
  empresaId = empresa.id;
  const passwordHash = await hashPassword(password);
  await prisma.usuario.createMany({
    data: ['qa54uiadmin', ...nombres].map((usuario) => ({
      usuario,
      empresaId,
      passwordHash,
      nombres: 'Cuenta',
      apellidos: 'Sintética',
      rol: usuario === 'qa54uiadmin' ? 'ADMINISTRADOR_EMPRESA' : 'TRABAJADOR',
      debeCambiarPassword: false,
    })),
  });
  browser = await chromium.launch({
    channel: process.env.APO54_BROWSER_CHANNEL ?? 'msedge',
    headless: true,
  });
  const admin = await browser.newPage({ viewport: { width: 1366, height: 960 } });
  admin.setDefaultTimeout(7_000);
  assert.equal((await iniciar(admin, 'qa54uiadmin', password)).status(), 200);
  await admin.waitForURL('**/admin/usuarios');
  await admin.locator('#buscar-usuarios').waitFor();

  await caso('CP-081', admin, async () => {
    const row = await fila(admin, 'qa54uicancelar');
    const dialogo = await accion(admin, row, 'Desactivar usuario');
    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await dialogo.waitFor({ state: 'hidden' });
    await row.getByText('Activo', { exact: true }).waitFor();
    const confirmado = await accion(admin, row, 'Desactivar usuario');
    await confirmado.getByRole('button', { name: 'Desactivar', exact: true }).click();
    await row.getByText('Inactivo', { exact: true }).waitFor();
    await admin.screenshot({ path: resolve(salida, 'EV-CP-081_usuario-inactivo.png') });
    await row.getByRole('button', { name: /acciones para/i }).click();
    const restaurar = admin.getByRole('menuitem', { name: 'Reactivar usuario' });
    await restaurar.waitFor();
    const reset = admin.getByRole('menuitem', { name: 'Restablecer clave' });
    assert.equal(await reset.getAttribute('aria-disabled'), 'true');
    await admin.keyboard.press('Escape');
    return 'Cancelar conservó Activo. Confirmar mostró Inactivo y deshabilitó el restablecimiento.';
  });

  await caso('CP-082', admin, async () => {
    const temporal = await temporalDesdeListado(admin, 'qa54uitemporal', 'EV-CP-082_credencial-enmascarada.png');
    await admin.reload();
    await fila(admin, 'qa54uitemporal');
    assert.equal(await admin.getByRole('dialog', { name: 'Contraseña restablecida' }).count(), 0);
    assert.equal((await admin.locator('body').innerText()).includes(temporal), false);
    return 'La credencial apareció tras confirmar. Se cerró y no reapareció al recargar el listado.';
  });

  for (let i = 1; i <= 4; i++) {
    await caso('CP-080', admin, async () => {
      const usuario = `qa54uicambio${i}`;
      const temporal = await temporalDesdeListado(admin, usuario);
      const trabajador = await browser.newPage({ viewport: { width: 1366, height: 850 } });
      trabajador.setDefaultTimeout(7_000);
      try {
        const ingreso = await iniciar(trabajador, usuario, temporal);
        assert.equal(ingreso.status(), 200);
        const panel = trabajador.locator('main#resumen');
        const nuevaClave = trabajador.getByLabel(/nueva contraseña/i).first();
        await panel.or(nuevaClave).first().waitFor();
        if (await panel.isVisible()) {
          const sesion = await trabajador.request.get(`${web}/api/auth/me`);
          assert.equal(sesion.status(), 200);
          assert.equal((await sesion.json()).debeCambiarPassword, true);
          if (i === 1) await trabajador.screenshot({ path: resolve(salida, 'EV-CP-080_panel-sin-cambio.png') });
          assert.fail(`Login y sesión devolvieron 200. Con debeCambiarPassword=true se abrió el panel en ${new URL(trabajador.url()).pathname} sin exigir el cambio.`);
        }
        const definitiva = randomUUID();
        secretos.push(definitiva);
        await nuevaClave.fill(definitiva);
        await trabajador.getByLabel(/confirm.*contraseña|repite.*contraseña/i).fill(definitiva);
        await trabajador.getByRole('button', { name: /cambiar contraseña|guardar/i }).click();
        await panel.waitFor();
        const siguiente = await browser.newPage();
        try {
          assert.equal((await iniciar(siguiente, usuario, definitiva)).status(), 200);
        } finally {
          await siguiente.close();
        }
        return 'El ingreso exigió el cambio antes del panel y la contraseña definitiva permitió volver a ingresar.';
      } finally {
        await trabajador.close();
      }
    }, i);
  }
} finally {
  await browser?.close();
  if (empresaId) {
    await prisma.usuario.deleteMany({ where: { empresaId } });
    await prisma.intentoLogin.deleteMany({ where: { claveEmpresa: subdominio } });
    await prisma.empresa.delete({ where: { id: empresaId } });
  }
  await prisma.$disconnect();
  await writeFile(resolve(salida, 'playwright-apo54.json'), JSON.stringify(resultados, null, 2) + '\n');
}

for (const resultado of resultados) console.log(JSON.stringify(resultado));
if (resultados.some(({ estado }) => estado === 'Fallido')) process.exitCode = 1;
