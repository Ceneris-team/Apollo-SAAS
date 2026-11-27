import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const prueba = 'http://127.0.0.1:5149';
const devTools = 'http://127.0.0.1:9249';
const argumentos = process.argv.slice(2);
const salida = resolve(
  argumentos.find((arg) => !arg.startsWith('--')) ??
    'qa/apollo/03_Evidencias/HU10',
);
const soloRegresion = argumentos.includes('--solo-regresion');
const password = process.env.APO49_FIXTURE_PASSWORD;
if (!password)
  throw new Error('Falta la contraseña efímera de los datos sintéticos');
await mkdir(salida, { recursive: true });

const version = await (await fetch(`${devTools}/json/version`)).json();
const tab = (await (await fetch(`${devTools}/json/list`)).json()).find(
  ({ type }) => type === 'page',
);
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((ok, fail) => {
  socket.addEventListener('open', ok, { once: true });
  socket.addEventListener('error', fail, { once: true });
});

let id = 0;
const pending = new Map();
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data);
  const callback = pending.get(message.id);
  if (callback) {
    pending.delete(message.id);
    if (message.error) callback.reject(new Error(message.error.message));
    else callback.resolve(message.result);
  }
});

function command(method, params = {}) {
  const current = ++id;
  return new Promise((resolve, reject) => {
    pending.set(current, { resolve, reject });
    socket.send(JSON.stringify({ id: current, method, params }));
  });
}

async function evaluate(fn, ...args) {
  const { result, exceptionDetails } = await command('Runtime.evaluate', {
    expression: `(${fn.toString()})(...${JSON.stringify(args)})`,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails)
    throw new Error(result.description ?? exceptionDetails.text);
  return result.value;
}

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

async function until(fn, ...args) {
  for (let i = 0; i < 160; i++) {
    try {
      const resultado = await evaluate(fn, ...args);
      if (resultado) return resultado;
    } catch (error) {
      if (!/context|navigation/i.test(error.message)) throw error;
    }
    await wait(25);
  }
  throw new Error(`No se presentó el estado esperado: ${fn.toString()}`);
}

async function instalarControles() {
  await evaluate(() => {
    window.qaActualizar = (selector, value) => {
      const el = document.querySelector(selector);
      if (!el) throw new Error(`Control ausente: ${selector}`);
      const proto =
        el instanceof HTMLSelectElement
          ? HTMLSelectElement.prototype
          : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
      el.dispatchEvent(
        new Event(el instanceof HTMLSelectElement ? 'change' : 'input', {
          bubbles: true,
        }),
      );
    };
    window.qaBoton = (texto) =>
      Array.from(document.querySelectorAll('button')).find(
        (button) => button.textContent.trim() === texto,
      );
    window.qaFilas = () =>
      [...document.querySelectorAll('tbody tr')].map((row) => row.innerText);
  });
}

async function limpiar() {
  await evaluate(() => window.qaBoton('Limpiar')?.click());
  await until(
    () =>
      document.body.innerText.includes('Busca usuarios de tu empresa') &&
      window.qaFilas().length === 0,
  );
}

async function captura(name) {
  const { data } = await command('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
  });
  await writeFile(join(salida, name), Buffer.from(data, 'base64'));
}

const casos = [];
async function caso(id, nombre, fn) {
  try {
    const detalle = await fn();
    casos.push({ id, nombre, estado: 'Aprobado', detalle });
  } catch (error) {
    casos.push({ id, nombre, estado: 'Fallido', detalle: error.message });
  }
  console.log(JSON.stringify(casos.at(-1)));
}

const casosMedicion = [
  {
    escenario: 'DNI exacto',
    filtros: [['#buscar-usuarios', '77004901']],
    total: 1,
    filas: 1,
    contiene: '77004901',
  },
  {
    escenario: 'Fragmento corto de nombre',
    filtros: [['#buscar-usuarios', 'Nu']],
    total: 6,
    filas: 6,
    contiene: '@qa49objetivo0',
  },
  {
    escenario: 'Estado de alta cardinalidad',
    filtros: [['#filtro-estado', 'activo']],
    total: 8004,
    filas: 20,
  },
  {
    escenario: 'Cinco filtros combinados',
    filtros: [
      ['#buscar-usuarios', 'Lucia Nunez'],
      ['#filtro-estado', 'activo'],
      ['#filtro-sede', '49000000-0000-4000-8000-000000000003'],
      ['#filtro-puesto', '49000000-0000-4000-8000-000000000005'],
      ['#filtro-documento', '770049'],
    ],
    total: 1,
    filas: 1,
    contiene: '77004901',
  },
];

const rendimiento = [];
const fallasRendimiento = [];

async function verificarRegresion() {
  await caso('CP-074', 'Alta, búsqueda y estado en navegador', async () => {
    await limpiar();
    await evaluate(() => window.qaBoton('Nuevo usuario').click());
    await until(() => Boolean(document.querySelector('#form-nuevo-usuario')));
    const campos = [
      ['#nombres', 'Daniel'],
      ['#apellidos', 'Regresion'],
      ['#usuario', 'qa49regresion'],
      ['#numeroDocumento', '77004980'],
      ['#nuevo-sedes', '49000000-0000-4000-8000-000000000003'],
      ['#nuevo-areas', '49000000-0000-4000-8000-000000000007'],
      ['#nuevo-puestos', '49000000-0000-4000-8000-000000000005'],
    ];
    for (const [campo, valor] of campos) {
      await evaluate(
        (campo, valor) => window.qaActualizar(campo, valor),
        campo,
        valor,
      );
    }
    await evaluate(() => window.qaBoton('Crear usuario').click());
    await until(() => {
      const errores = [
        ...document.querySelectorAll(
          '#form-nuevo-usuario [aria-invalid="true"], #form-nuevo-usuario [role="alert"]',
        ),
      ];
      if (errores.length)
        throw new Error(
          `El formulario marcó errores en: ${errores.map((elemento) => elemento.id || 'aviso general').join(', ')}`,
        );
      return Boolean(window.qaBoton('Entendido'));
    });
    await evaluate(() => window.qaBoton('Entendido').click());
    await until(
      () =>
        window.qaFilas().length === 1 &&
        window.qaFilas()[0].includes('77004980'),
    );
    await evaluate(() =>
      document
        .querySelector('button[aria-label="Acciones para Daniel Regresion"]')
        .click(),
    );
    await evaluate(() => window.qaBoton('Desactivar usuario').click());
    await evaluate(() => window.qaBoton('Desactivar').click());
    await until(() => window.qaFilas()[0]?.includes('Inactivo'));
    await evaluate(() => window.qaActualizar('#filtro-estado', 'inactivo'));
    await until(
      () =>
        window.qaFilas().length === 1 &&
        window.qaFilas()[0].includes('77004980'),
    );
    await captura('EV-CP-074_regresion_filtro_inactivo.png');
    await limpiar();
    await evaluate(() =>
      window.qaActualizar(
        '#filtro-sede',
        '49000000-0000-4000-8000-000000000004',
      ),
    );
    await until(
      () =>
        window.qaFilas().length === 20 &&
        document.body.innerText.includes(
          `de ${(2495).toLocaleString('es-PE')} registros`,
        ),
    );
    assert.equal(
      await evaluate(() =>
        window.qaFilas().every((fila) => fila.includes('Sede Sierra')),
      ),
      true,
    );
    return {
      creadoVisible: true,
      filtroInactivo: true,
      sedeInactivaVisible: true,
    };
  });
}

try {
  await command('Page.enable');
  await command('Page.navigate', { url: `${prueba}/login` });
  await until(() => Boolean(document.querySelector('#password')));
  const estadoLogin = await evaluate(async (password) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        usuario: 'qa49admin',
        subdominio: 'qa-apo49-alba',
        password,
      }),
    });
    if (res.ok)
      sessionStorage.setItem(
        'apollo-usuario-sesion',
        JSON.stringify((await res.json()).usuario),
      );
    return res.status;
  }, password);
  assert.equal(estadoLogin, 200);
  await command('Page.navigate', { url: `${prueba}/admin/usuarios` });
  await until(() => Boolean(document.querySelector('#buscar-usuarios')));
  await instalarControles();
  await evaluate(() => window.qaBoton('Filtros').click());
  await until(
    () => document.querySelector('#filtro-sede').options.length === 3,
  );

  if (soloRegresion) {
    await verificarRegresion();
  } else {
    await caso(
      'CP-069',
      'Flujo de búsqueda automática, página y limpieza',
      async () => {
        await limpiar();
        await evaluate(() =>
          window.qaActualizar('#buscar-usuarios', 'Paginable'),
        );
        await until(
          () =>
            window.qaFilas().length === 20 &&
            document.body.innerText.includes('de 21 registros'),
        );
        const boton = await evaluate(() =>
          Boolean(
            document.querySelector('form[role=search] button[type=submit]'),
          ),
        );
        await evaluate(() =>
          document
            .querySelector('button[aria-label="Página siguiente"]')
            .click(),
        );
        await until(
          () =>
            window.qaFilas().length === 1 &&
            window.qaFilas()[0].includes('@qa49pagina20'),
        );
        await captura('EV-CP-069_pagina_2.png');
        await evaluate(() =>
          window.qaActualizar('#buscar-usuarios', '77004901'),
        );
        await until(
          () =>
            window.qaFilas().length === 1 &&
            window.qaFilas()[0].includes('77004901') &&
            document.body.innerText.includes('1–1 de 1 registros'),
        );
        await evaluate(() =>
          window.qaActualizar('#buscar-usuarios', 'Noexistexyzqa'),
        );
        await until(
          () =>
            document.body.innerText.includes('Sin resultados') &&
            window.qaFilas().length === 0,
        );
        await limpiar();
        return {
          pagina2: 1,
          filtrosReinicianPagina: true,
          sinResultados: true,
          limpio: true,
          botonBuscar: boton,
        };
      },
    );

    await caso('CP-070', 'Respuesta tardía y recuperación de 503', async () => {
      await limpiar();
      try {
        await evaluate(() => {
          window.qaFetchOriginal = window.fetch.bind(window);
          window.qaDiferida = false;
          window.qaDiferidaEntregada = false;
          window.qaErrorPendiente = true;
          window.fetch = async (input, init) => {
            const url = new URL(
              input instanceof Request ? input.url : input,
              location.origin,
            );
            if (
              url.pathname === '/api/usuarios' &&
              url.searchParams.get('documento') === '77004902'
            ) {
              const respuesta = await window.qaFetchOriginal(input, init);
              window.qaDiferida = true;
              await new Promise((done) => setTimeout(done, 1100));
              window.qaDiferidaEntregada = true;
              return respuesta;
            }
            if (
              url.pathname === '/api/usuarios' &&
              url.searchParams.get('documento') === '77004903' &&
              window.qaErrorPendiente
            ) {
              window.qaErrorPendiente = false;
              return new Response(
                JSON.stringify({
                  message: 'Servicio QA temporalmente no disponible',
                }),
                {
                  status: 503,
                  headers: { 'Content-Type': 'application/json' },
                },
              );
            }
            return window.qaFetchOriginal(input, init);
          };
          window.qaActualizar('#buscar-usuarios', '77004902');
        });
        await until(() => window.qaDiferida);
        await evaluate(() =>
          window.qaActualizar('#buscar-usuarios', '77004901'),
        );
        await until(() => window.qaFilas()[0]?.includes('77004901'));
        await until(() => window.qaDiferidaEntregada);
        await wait(100);
        assert.equal(
          await evaluate(() => window.qaFilas()[0]?.includes('77004901')),
          true,
        );
        await evaluate(() =>
          window.qaActualizar('#buscar-usuarios', '77114903'),
        );
        await until(() => window.qaFilas()[0]?.includes('77114903'));
        await evaluate(() =>
          window.qaActualizar('#buscar-usuarios', '77004903'),
        );
        await until(() =>
          document.body.innerText.includes(
            'Servicio QA temporalmente no disponible',
          ),
        );
        await evaluate(() => window.qaBoton('Reintentar').click());
        await until(
          () =>
            document.body.innerText.includes('Sin resultados') &&
            !document.body.innerText.includes(
              'Servicio QA temporalmente no disponible',
            ),
        );
        return { respuestaObsoletaIgnorada: true, reintentoRecuperado: true };
      } finally {
        await evaluate(() => {
          window.fetch = window.qaFetchOriginal;
        });
      }
    });

    await caso('CP-071', 'Navegación básica por teclado', async () => {
      await limpiar();
      await evaluate(() => document.querySelector('#buscar-usuarios').focus());
      await command('Input.insertText', { text: '77004901' });
      await until(() => window.qaFilas()[0]?.includes('77004901'));
      await command('Input.dispatchKeyEvent', {
        type: 'keyDown',
        key: 'Tab',
        code: 'Tab',
        windowsVirtualKeyCode: 9,
      });
      await command('Input.dispatchKeyEvent', {
        type: 'keyUp',
        key: 'Tab',
        code: 'Tab',
        windowsVirtualKeyCode: 9,
      });
      const foco = await evaluate(() => document.activeElement.id);
      assert.equal(foco, 'filtro-estado');
      return { escribePorTeclado: true, focoSiguiente: foco };
    });

    for (const configuracion of casosMedicion) {
      await command('Page.navigate', { url: `${prueba}/admin/usuarios` });
      await until(
        () =>
          Boolean(document.querySelector('#buscar-usuarios')) &&
          document.querySelector('#filtro-sede')?.options.length === 3,
      );
      await instalarControles();
      await evaluate(() => window.qaBoton('Filtros').click());
      const medidas = [];
      for (let muestra = 0; muestra < 20; muestra++) {
        await limpiar();
        try {
          const resultado = await evaluate(
            async ({ filtros, total, filas, contiene }) => {
              performance.clearResourceTimings();
              const empezar = performance.now();
              for (const [selector, valor] of filtros)
                window.qaActualizar(selector, valor);
              const esperado = `de ${total.toLocaleString('es-PE')} registros`;
              while (performance.now() - empezar < 5000) {
                await new Promise((done) => requestAnimationFrame(done));
                const visibles = window.qaFilas();
                if (
                  visibles.length === filas &&
                  document.body.innerText.includes(esperado) &&
                  (!contiene ||
                    visibles.some((fila) => fila.includes(contiene)))
                ) {
                  const visibleMs = performance.now() - empezar;
                  const http = performance
                    .getEntriesByType('resource')
                    .filter(
                      (entry) =>
                        entry.name.includes('/api/usuarios?') &&
                        entry.name.includes('tamano=20'),
                    )
                    .at(-1);
                  return {
                    visibleMs: Math.round(visibleMs),
                    httpMs: http ? Math.round(http.duration) : null,
                    visibles: visibles.length,
                  };
                }
              }
              throw new Error(
                `No hubo resultado esperado en 5 s (total esperado ${total})`,
              );
            },
            configuracion,
          );
          medidas.push({ muestra: muestra + 1, ...resultado });
        } catch (error) {
          fallasRendimiento.push({
            escenario: configuracion.escenario,
            muestra: muestra + 1,
            error: error.message,
          });
          break;
        }
      }
      const orden = medidas
        .map(({ visibleMs }) => visibleMs)
        .sort((a, b) => a - b);
      rendimiento.push({
        escenario: configuracion.escenario,
        totalEsperado: configuracion.total,
        muestras: medidas.length,
        primeraMs: medidas[0]?.visibleMs ?? null,
        p95Ms: orden[Math.ceil(orden.length * 0.95) - 1] ?? null,
        maxMs: orden.at(-1) ?? null,
        incumplen: orden.filter((ms) => ms >= 2000).length,
        medidas,
      });
      if (
        configuracion.escenario === 'Cinco filtros combinados' &&
        medidas.length
      ) {
        await captura('EV-CP-073_cinco_filtros.png');
      }
    }
    console.log(
      JSON.stringify(rendimiento.map(({ medidas, ...resumen }) => resumen)),
    );
  }
} finally {
  const archivo = soloRegresion
    ? 'regresion-navegador-apo49.json'
    : 'navegador-apo49.json';
  await writeFile(
    join(salida, archivo),
    JSON.stringify(
      {
        navegador: version.Browser,
        modo: 'bundle de producción en Vite preview sobre loopback',
        criterioTiempo:
          'cambio de filtro hasta filas y contador visibles, incluye debounce',
        volumenEmpresa: soloRegresion ? null : 10000,
        umbralMs: soloRegresion ? null : 2000,
        casos,
        rendimiento,
        fallasRendimiento,
      },
      null,
      2,
    ),
  );
  if (
    casos.some(({ estado }) => estado !== 'Aprobado') ||
    fallasRendimiento.length ||
    rendimiento.some(({ incumplen }) => incumplen > 0)
  )
    process.exitCode = 1;
  socket.close();
}
