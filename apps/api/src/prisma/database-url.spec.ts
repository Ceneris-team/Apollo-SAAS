import { createDatabaseConnectionString } from './database-url';

describe('createDatabaseConnectionString', () => {
  it('uses DATABASE_URL when configured', () => {
    expect(
      createDatabaseConnectionString({
        DATABASE_URL: 'postgresql://local/apollo',
        DB_HOST: 'ignored.example',
      }),
    ).toBe('postgresql://local/apollo');
  });

  it('builds a URL from ECS database settings and encodes credentials', () => {
    expect(
      createDatabaseConnectionString({
        DB_HOST: 'database.example',
        DB_PORT: '5432',
        DB_NAME: 'apollo',
        DB_USER: 'apollo app',
        DB_PASSWORD: 'pass@word',
        DB_SSLMODE: 'require',
      }),
    ).toBe(
      'postgresql://apollo%20app:pass%40word@database.example:5432/apollo?schema=public&sslmode=require',
    );
  });

  it('rejects partial or invalid settings instead of silently falling back', () => {
    expect(() => createDatabaseConnectionString({ DB_HOST: 'database.example' })).toThrow(
      'Database connection settings must include',
    );
    expect(() =>
      createDatabaseConnectionString({
        DB_HOST: 'database.example',
        DB_PORT: 'not-a-port',
        DB_NAME: 'apollo',
        DB_USER: 'apollo',
        DB_PASSWORD: 'secret',
      }),
    ).toThrow('DB_PORT must be a valid TCP port');
  });
});
