/**
 * Crea (una sola vez) el usuario SUPERADMIN de la plataforma.
 *   pnpm --filter api crear-superadmin -- --email tu@correo.com --nombres Ana --apellidos Rojas
 * La contraseña se toma de SUPERADMIN_PASSWORD o se genera y se imprime una vez.
 */
import 'dotenv/config';
import { generarPasswordTemporal } from '../empresas/empresas.service';
import { PrismaService } from '../prisma/prisma.service';
import { hashPassword } from '../auth/password';

function argumento(nombre: string): string | undefined {
  const i = process.argv.indexOf(`--${nombre}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const email = argumento('email')?.trim().toLowerCase();
  const nombres = argumento('nombres') ?? 'Superadministrador';
  const apellidos = argumento('apellidos') ?? 'Apollo';
  if (!email) throw new Error('Falta --email');

  const prisma = new PrismaService();
  try {
    // empresaId es null para el SUPERADMIN: el índice único no aplica a NULL, se valida aquí.
    const existe = await prisma.withTenantContext(null, true, () =>
      prisma.usuario.findFirst({ where: { email, empresaId: null } }),
    );
    if (existe) {
      console.log(`Ya existe un superadministrador con ${email}. No se hizo nada.`);
      return;
    }
    const password = process.env.SUPERADMIN_PASSWORD || generarPasswordTemporal(16);
    const passwordHash = await hashPassword(password);
    await prisma.withTenantContext(null, true, () =>
      prisma.usuario.create({
        data: {
          email,
          usuario: email
            .split('@')[0]
            .replace(/[^a-z0-9._-]/g, '')
            .padEnd(3, '0')
            .slice(0, 50),
          nombres,
          apellidos,
          rol: 'SUPERADMIN',
          empresaId: null,
          passwordHash,
          debeCambiarPassword: !process.env.SUPERADMIN_PASSWORD,
        },
      }),
    );
    console.log(`Superadministrador creado: ${email}`);
    if (!process.env.SUPERADMIN_PASSWORD)
      console.log(`Contraseña (guárdala, no se vuelve a mostrar): ${password}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error.message ?? error);
  process.exit(1);
});
