/**
 * DEF-184 (HU-20 · CA2): vuelve a encolar la generación de diapositivas de los
 * materiales cuyo render es anterior a la versión de 5120 px. Sin esa imagen, en
 * pantallas de alta densidad la diapositiva ya se dibuja con más píxeles físicos
 * que los que tiene la mayor, así que el visor no puede ampliar sin estirarla.
 *
 * Es idempotente y seguro de repetir: solo toca materiales LISTO con un manifiesto
 * sin 5120, y mientras el worker los regenera el visor sigue mostrando el render
 * anterior (las imágenes viejas no se borran y el manifiesto se cambia al final).
 *
 *   pnpm --filter api reprocesar-renders            # solo informa
 *   pnpm --filter api reprocesar-renders -- --aplicar
 *   ... -- --aplicar --limite 20                    # por tandas, para no saturar al worker
 */
import 'dotenv/config';
import { PrismaService } from '../prisma/prisma.service';
import { necesitaReproceso, type ManifiestoRender } from '../materiales/render';

function argumento(nombre: string): string | undefined {
  const i = process.argv.indexOf(`--${nombre}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const aplicar = process.argv.includes('--aplicar');
  const limite = Number(argumento('limite') ?? 0) || undefined;
  const prisma = new PrismaService();
  try {
    const materiales = await prisma.withTenantContext(null, true, () =>
      prisma.materialCapacitacion.findMany({
        where: { estado: 'LISTO', renderEstado: 'LISTO' },
        select: { id: true, nombre: true, empresaId: true, render: true },
        orderBy: { creadoEn: 'asc' },
      }),
    );
    const antiguos = materiales
      .filter((m) => necesitaReproceso(m.render as unknown as ManifiestoRender | null))
      .slice(0, limite);
    if (!antiguos.length) {
      console.log('No hay renders anteriores a la alta resolución: no se hizo nada.');
      return;
    }
    console.log(`Materiales con render anterior a 5120 px: ${antiguos.length}`);
    for (const m of antiguos) console.log(`  ${m.id}  ${m.nombre}`);
    if (!aplicar) {
      console.log('\nEn seco: vuelve a ejecutarlo con --aplicar para encolarlos.');
      return;
    }
    let encolados = 0;
    for (const m of antiguos) {
      const r = await prisma.withTenantContext(null, true, () =>
        prisma.materialCapacitacion.updateMany({
          // renderEstado en el where: si el worker ya lo tomó, no se pisa.
          where: { id: m.id, renderEstado: 'LISTO' },
          data: {
            renderEstado: 'PENDIENTE',
            renderMotivo: null,
            renderIntentos: 0,
            renderLeaseHasta: null,
            renderLeaseToken: null,
          },
        }),
      );
      encolados += r.count;
    }
    console.log(`\nEncolados ${encolados} materiales para volver a generar.`);
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
