import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { createDatabaseConnectionString } from './database-url';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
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
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
