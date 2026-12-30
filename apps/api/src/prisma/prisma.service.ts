import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { AsyncLocalStorage } from 'node:async_hooks';
import { Prisma, PrismaClient } from '../generated/prisma/client';
import { createDatabaseConnectionString } from './database-url';

type TenantScope = {
  empresaId: string | null;
  plataforma: boolean;
  autenticacion: boolean;
  tx?: Prisma.TransactionClient;
};

/**
 * Modelos cuyas consultas corren dentro del contexto de la empresa (RLS). Toda
 * tabla con RLS debe estar aquí: si falta, con el rol restringido de la API sus
 * consultas fuera de una transacción no ven ninguna fila. Lo comprueba
 * delegados-rls.spec.ts.
 */
export const DELEGATES = new Set([
  'empresa',
  'usuario',
  'consentimientoBiometrico',
  'envioIdentidad',
  'verificacionIdentidad',
  'accesoFotoIdentidad',
  'limpiezaFotoIdentidad',
  'fotoPerfil',
  'preferenciasPerfil',
  'auditoriaEmpresa',
  'sede',
  'area',
  'puesto',
  'intentoLogin',
  'sesion',
  'capacitacion',
  'firmaCertificado',
  'firmaCapacitacion',
  'subidaS3',
  'trabajoAsync',
  'materialCapacitacion',
  'capsula',
  'juegoRevision',
  'intentoJuego',
  'pregunta',
  // DEF-28: aunque estas tablas no tienen RLS propia, sus consultas incluyen
  // tablas que sí (usuarios, capacitaciones, puestos…). Fuera del contexto del
  // tenant esas relaciones llegan como null con el rol restringido de la API.
  'plan',
  'configuracionIa',
  'costoOperacionIa',
  'movimientoCreditosIa',
  'usoIaModelo',
  'generacionPaqueteIa',
  'avisoLimite',
  'notificacion',
  'cambioLimitesEmpresa',
  'asignacionCapacitacion',
  'asignacionTrabajador',
  'avanceCapacitacion',
  'certificadoAnterior',
  // HU-77: aprobaciones vencidas (RLS por empresa).
  'recertificacion',
  'avanceCapsula',
  'eventoAprendizaje',
  // APO-411: auditoría de intentos de manipulación del avance (RLS por empresa).
  'intentoManipulacion',
  'historialPuesto',
  // HU-57: certificados, firmantes e imágenes de firma (RLS por empresa).
  'certificado',
  'firmanteCertificado',
  'imagenFirma',
  'sesionJuegoTemporizado',
  // HU-31: banco de imágenes de la empresa para juegos (RLS por empresa).
  'imagenBanco',
  // HU-73: bitácora administrativa inmutable (RLS por empresa y ámbito).
  'eventoBitacora',
  // HU-74: envíos del resumen semanal de pendientes a supervisores (RLS por empresa).
  'envioResumenSemanal',
]);

const QUERY_OPERATIONS = new Set([
  'aggregate',
  'count',
  'create',
  'createMany',
  'createManyAndReturn',
  'delete',
  'deleteMany',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'findUnique',
  'findUniqueOrThrow',
  'groupBy',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'upsert',
]);

const RAW_OPERATIONS = new Set([
  '$executeRaw',
  '$executeRawUnsafe',
  '$queryRaw',
  '$queryRawUnsafe',
]);

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  private readonly contextoTenant = new AsyncLocalStorage<TenantScope>();

  constructor() {
    const connectionString = createDatabaseConnectionString();
    if (!connectionString) {
      throw new Error(
        'Configure DATABASE_URL or the DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD variables.',
      );
    }

    super({
      adapter: new PrismaPg({ connectionString }),
    });

    return new Proxy(this, {
      get: (target, property, receiver) => {
        const scope = target.contextoTenant.getStore();
        if (scope && property === '$transaction') {
          return (operations: unknown) => {
            if (scope.tx) {
              if (typeof operations === 'function') return operations(scope.tx);
              return Promise.all(operations as Promise<unknown>[]);
            }
            if (typeof operations !== 'function') {
              throw new Error(
                'Array transactions must be converted to callback transactions in tenant scope.',
              );
            }
            return target.runTenantTransaction(scope, (tx) => operations(tx));
          };
        }

        if (scope && typeof property === 'string' && RAW_OPERATIONS.has(property)) {
          if (scope.tx) {
            const transactionOperation = Reflect.get(scope.tx, property, scope.tx) as (
              ...args: unknown[]
            ) => unknown;
            return (...args: unknown[]) => transactionOperation.apply(scope.tx, args);
          }
          return (...args: unknown[]) =>
            target.runTenantTransaction(scope, (tx) =>
              Reflect.get(tx, property, tx).apply(tx, args),
            );
        }

        if (scope && typeof property === 'string' && DELEGATES.has(property)) {
          const delegate = Reflect.get(target, property, target);
          if (scope.tx) return Reflect.get(scope.tx, property, scope.tx);
          if (typeof delegate !== 'object' || delegate === null) return delegate;
          return new Proxy(delegate, {
            get: (model, operation, modelReceiver) => {
              const method = Reflect.get(model, operation, modelReceiver);
              if (typeof operation !== 'string' || !QUERY_OPERATIONS.has(operation)) return method;
              return (...args: unknown[]) =>
                target.runTenantTransaction(scope, (tx) => {
                  const transactionDelegate = Reflect.get(tx, property, tx);
                  return Reflect.get(transactionDelegate, operation, transactionDelegate).apply(
                    transactionDelegate,
                    args,
                  );
                });
            },
          });
        }

        return Reflect.get(target, property, receiver);
      },
    });
  }

  withTenantContext<T>(
    empresaId: string | null,
    plataforma: boolean,
    action: () => Promise<T>,
    autenticacion = false,
  ): Promise<T> {
    const current = this.contextoTenant.getStore();
    if (current) {
      if (
        current.empresaId !== empresaId ||
        current.plataforma !== plataforma ||
        current.autenticacion !== autenticacion
      ) {
        throw new Error('Cannot change tenant context inside an active request scope.');
      }
      return action();
    }
    return this.contextoTenant.run({ empresaId, plataforma, autenticacion }, action);
  }

  private runTenantTransaction<T>(
    scope: TenantScope,
    action: (tx: Prisma.TransactionClient) => Promise<T>,
  ) {
    return super.$transaction(
      async (tx) => {
        await tx.$queryRaw`
          SELECT
            set_config('app.empresa_id', ${scope.empresaId ?? ''}, true),
            set_config('app.is_platform', ${scope.plataforma ? 'true' : 'false'}, true),
            set_config('app.is_auth', ${scope.autenticacion ? 'true' : 'false'}, true)
        `;
        return this.contextoTenant.run({ ...scope, tx }, () => action(tx));
      },
      { maxWait: 5_000, timeout: 60_000 },
    );
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
