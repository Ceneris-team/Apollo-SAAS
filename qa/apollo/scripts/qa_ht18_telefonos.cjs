// HT-18 en perfiles de teléfono (emulados): toque, arrastre a un destino fuera de pantalla y desplazamiento.
const { chromium, webkit, devices } = require(process.env.PW_TEST);
const fs = require('fs');
const SALIDA = `${process.env.HT18_SALIDA}/telefonos`;
const URL = 'http://localhost:5173/dev/ht-18';
const T = 'Pasillo libre de obstáculos';
const COL = 'Condición de riesgo';

(async () => {
  fs.mkdirSync(SALIDA, { recursive: true });
  const filas = [];
  const edge = await chromium.launch({ channel: 'msedge' });
  const safari = await webkit.launch();
  const perfiles = [['Pixel 7', edge], ['Galaxy S9+', edge], ['iPhone SE', edge], ['iPhone 14', edge], ['iPhone SE', safari], ['iPhone 14', safari]];
  for (const [nombre, nav] of perfiles) {
    const motor = nav === safari ? 'webkit' : 'chromium';
    const id = `${nombre.replace(/[^A-Za-z0-9]+/g, '-')}_${motor}`;
    const { defaultBrowserType, ...d } = devices[nombre];
    const ctx = await nav.newContext({ ...d, locale: 'es-PE' });
    const p = await ctx.newPage();
    await p.route(/example\.org/, (r) => r.abort());
    await p.goto(URL);
    const zona = p.getByRole('region', { name: 'Clasificación' });
    await zona.waitFor({ timeout: 30000 });
    const boton = (n) => zona.getByRole('button', { name: n, exact: true });
    const enColumna = (c, t) => zona.getByRole('list', { name: `Tarjetas en ${c}` }).getByText(t).count();
    const foto = (paso) => p.screenshot({ path: `${SALIDA}/${id}_${paso}.png` });
    const fila = { perfil: nombre, motor };
    await foto('1_inicio');
    await boton(T).tap();
    await foto('2_seleccion');
    await boton('Condición segura').tap();
    fila.tocar = (await enColumna('Condición segura', T)) === 1 ? 'Pasa' : 'Falla';
    await foto('3_colocada');
    if (motor === 'chromium') {
      await p.reload();
      await zona.waitFor();
      await p.evaluate(() => scrollTo(0, 0));
      const cdp = await ctx.newCDPSession(p);
      const toque = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
      const a = await zona.getByRole('button', { name: `Arrastrar ${T}`, exact: true }).boundingBox();
      const destino = boton(COL);
      const alto = p.viewportSize().height;
      let b = await destino.boundingBox();
      fila.destinoVisibleAlEmpezar = b.y + b.height <= alto ? 'Sí' : 'No';
      let x = a.x + a.width / 2;
      let y = a.y + a.height / 2;
      await toque('touchStart', x, y);
      await p.waitForTimeout(250);
      // El dedo sigue al destino (si no se ve, se queda en el borde para que la página avance)
      // y suelta solo cuando el destino se ilumina, como haría una persona.
      let encima = false;
      let seguidas = 0;
      for (let i = 0; i < 150 && !encima; i++) {
        b = await destino.boundingBox();
        const tx = b.x + b.width / 2;
        const ty = Math.min(b.y + b.height / 2, alto - 12);
        x += Math.max(-25, Math.min(25, tx - x));
        y += Math.max(-25, Math.min(25, ty - y));
        await toque('touchMove', x, y - (i % 2));
        await p.waitForTimeout(60);
        // Suelta solo si sigue iluminado un momento (la página ya dejó de desplazarse).
        seguidas = (await destino.getAttribute('data-sobre')) !== null ? seguidas + 1 : 0;
        encima = seguidas >= 8;
        if (i === 12) await foto('4_arrastrando');
      }
      fila.iluminado = encima ? 'Sí' : 'No';
      await toque('touchEnd');
      await p.waitForTimeout(400);
      fila.arrastre = (await enColumna(COL, T)) === 1 ? 'Pasa' : 'Falla';
      await foto('5_soltada');
      await p.reload();
      await zona.waitFor();
      await p.evaluate(() => scrollTo(0, 0));
      const c = await boton('Piso mojado sin aviso').boundingBox();
      const y0 = Math.min(c.y + 10, alto - 20);
      await toque('touchStart', 100, y0);
      for (let i = 1; i <= 10; i++) { await toque('touchMove', 100, y0 - i * 25); await p.waitForTimeout(16); }
      await toque('touchEnd');
      await p.waitForTimeout(600);
      fila.desplazar = (await p.evaluate(() => scrollY)) > 0 && (await zona.getByText('Sin clasificar').count()) === 4 ? 'Pasa' : 'Falla';
      await foto('6_desplazada');
    } else {
      fila.destinoVisibleAlEmpezar = fila.arrastre = fila.desplazar = 'No simulable';
    }
    filas.push(fila);
    await ctx.close();
  }
  const txt = ['Perfil | Motor | Tocar | Destino visible al empezar | Se ilumina | Arrastre | Desplazar', ...filas.map((f) => [f.perfil, f.motor, f.tocar, f.destinoVisibleAlEmpezar, f.iluminado || '-', f.arrastre, f.desplazar].join(' | '))].join('\n');
  fs.writeFileSync(`${SALIDA}/resultado.txt`, txt + '\n');
  console.log(txt);
  await edge.close();
  await safari.close();
})();
