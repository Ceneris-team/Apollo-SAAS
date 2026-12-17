import 'dotenv/config';
import { ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AlmacenFotosIdentidad } from './almacen-fotos-identidad';
import { CicloFotosIdentidad } from './ciclo-fotos-identidad';

export async function migrarFotosIdentidad(
  db: PrismaService,
  almacen: AlmacenFotosIdentidad,
  empresa?: string,
) {
  if (!almacen.bucket) throw new Error('Configura S3_IDENTIDAD_BUCKET antes de migrar.');
  const ciclo = new CicloFotosIdentidad(db, almacen);
  let total = 0;
  let ultimaEmpresa: string | undefined;
  while (true) {
    const empresas = await db.withTenantContext(null, true, () =>
      db.empresa.findMany({
        where: { id: { equals: empresa, gt: ultimaEmpresa } },
        orderBy: { id: 'asc' },
        take: 50,
        select: { id: true },
      }),
    );
    if (!empresas.length) return total;
    for (const { id: empresaId } of empresas) {
      await db.withTenantContext(empresaId, false, async () => {
        while (true) {
          const envio = await db.envioIdentidad.findFirst({
            where: { empresaId, objetoId: null },
            orderBy: [{ usuarioId: 'asc' }, { version: 'asc' }],
            select: {
              usuarioId: true,
              version: true,
              enviadoEn: true,
              anverso: true,
              reverso: true,
              selfie: true,
            },
          });
          if (!envio) return;
          const { usuarioId, version, enviadoEn, anverso, reverso, selfie } = envio;
          if (!anverso || !reverso || !selfie)
            throw new Error('Se encontró un envío histórico incompleto.');
          try {
            await ciclo.guardar(
              { empresaId, usuarioId },
              { anverso, reverso, selfie },
              null,
              (tx, datos) =>
                tx.envioIdentidad.updateMany({
                  where: { empresaId, usuarioId, version, enviadoEn, objetoId: null },
                  data: datos,
                }),
              true,
            );
            total++;
          } catch (error) {
            if (!(error instanceof ConflictException)) throw error;
            // Un reenvío o una migración concurrente ya cambió el registro.
          }
        }
      });
      ultimaEmpresa = empresaId;
    }
  }
}

async function ejecutar() {
  const db = new PrismaService();
  try {
    const total = await migrarFotosIdentidad(db, new AlmacenFotosIdentidad());
    console.log(`Envíos migrados y verificados: ${total}`);
  } finally {
    await db.$disconnect();
  }
}

if (require.main === module) {
  void ejecutar().catch(() => {
    console.error(
      'La migración se detuvo. Revisa la conexión, el bucket y sus permisos. Puedes repetirla.',
    );
    process.exitCode = 1;
  });
}
