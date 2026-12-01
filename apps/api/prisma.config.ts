import 'dotenv/config';
import { defineConfig } from 'prisma/config';
import { createDatabaseConnectionString } from './src/prisma/database-url';

const databaseUrl = createDatabaseConnectionString();

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: databaseUrl ? { url: databaseUrl } : undefined,
});
