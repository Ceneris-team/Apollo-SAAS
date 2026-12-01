export function createDatabaseConnectionString(
  environment: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const configuredUrl = environment.DATABASE_URL?.trim();
  if (configuredUrl) {
    return configuredUrl;
  }

  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, DB_SSLMODE } = environment;
  if (![DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD].some(Boolean)) {
    return undefined;
  }

  if (!DB_HOST || !DB_PORT || !DB_NAME || !DB_USER || !DB_PASSWORD) {
    throw new Error(
      'Database connection settings must include DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD.',
    );
  }

  const port = Number(DB_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('DB_PORT must be a valid TCP port.');
  }

  const url = new URL('postgresql://');
  url.hostname = DB_HOST;
  url.port = String(port);
  url.pathname = `/${DB_NAME}`;
  url.username = DB_USER;
  url.password = DB_PASSWORD;
  url.searchParams.set('schema', 'public');
  if (DB_SSLMODE) {
    url.searchParams.set('sslmode', DB_SSLMODE);
  }

  return url.toString();
}
