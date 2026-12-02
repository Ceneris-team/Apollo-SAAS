const { Client } = require('pg')

function connectionConfig() {
  if (process.env.DATABASE_URL) return { connectionString: process.env.DATABASE_URL }

  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = process.env
  if (![DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD].every(Boolean)) {
    throw new Error(
      'Configure DATABASE_URL or all DB_HOST, DB_PORT, DB_NAME, DB_USER and DB_PASSWORD values.',
    )
  }
  const url = new URL('postgresql://localhost')
  url.hostname = DB_HOST
  url.port = DB_PORT
  url.pathname = `/${DB_NAME}`
  url.username = DB_USER
  url.password = DB_PASSWORD
  if (process.env.DB_SSLMODE) url.searchParams.set('sslmode', process.env.DB_SSLMODE)
  return { connectionString: url.toString() }
}

async function main() {
  const role = process.env.APP_DB_USER
  const password = process.env.APP_DB_PASSWORD
  if (!role || !password || role.length > 63) {
    throw new Error('APP_DB_USER and APP_DB_PASSWORD are required for the restricted API role.')
  }

  const client = new Client(connectionConfig())
  await client.connect()
  let lockAcquired = false
  try {
    await client.query('SELECT pg_advisory_lock(1346454348, 5)')
    lockAcquired = true

    const existing = await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role])
    const statement = await client.query(
      existing.rowCount
        ? `SELECT format(
            'ALTER ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS',
            $1::text, $2::text
          ) AS sql`
        : `SELECT format(
            'CREATE ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS',
            $1::text, $2::text
          ) AS sql`,
      [role, password],
    )
    await client.query(statement.rows[0].sql)

    const memberships = await client.query(
      `SELECT granted.rolname
       FROM pg_auth_members AS membership
       JOIN pg_roles AS granted ON granted.oid = membership.roleid
       JOIN pg_roles AS member ON member.oid = membership.member
       WHERE member.rolname = $1`,
      [role],
    )
    for (const membership of memberships.rows) {
      const revoke = await client.query(
        `SELECT format('REVOKE %I FROM %I', $1::text, $2::text) AS sql`,
        [membership.rolname, role],
      )
      await client.query(revoke.rows[0].sql)
    }

    const grants = await client.query(
      `SELECT format(
         'GRANT CONNECT ON DATABASE %I TO %I',
         current_database(), $1::text
       ) AS sql`,
      [role],
    )
    await client.query(grants.rows[0].sql)
    await client.query(`GRANT USAGE ON SCHEMA public TO ${quoteIdentifier(role)}`)
    await client.query(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${quoteIdentifier(role)}`,
    )
    await client.query(
      `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${quoteIdentifier(role)}`,
    )
    const userDefinedTypes = await client.query(
      `SELECT format('GRANT USAGE ON TYPE %I.%I TO %I', n.nspname, t.typname, $1::text) AS sql
       FROM pg_type AS t
       JOIN pg_namespace AS n ON n.oid = t.typnamespace
       WHERE n.nspname = 'public'
         AND t.typtype IN ('d', 'e')`,
      [role],
    )
    for (const type of userDefinedTypes.rows) await client.query(type.sql)

    const defaultGrants = await client.query(
      `SELECT format(
         'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I',
         current_user, $1::text
       ) AS tables,
       format(
         'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO %I',
         current_user, $1::text
       ) AS sequences,
       format(
         'ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT USAGE ON TYPES TO %I',
         current_user, $1::text
       ) AS types`,
      [role],
    )
    await client.query(defaultGrants.rows[0].tables)
    await client.query(defaultGrants.rows[0].sequences)
    await client.query(defaultGrants.rows[0].types)

    const migrationsTable = await client.query(
      `SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS exists`,
    )
    if (migrationsTable.rows[0].exists) {
      await client.query(
        `REVOKE ALL ON TABLE public."_prisma_migrations" FROM ${quoteIdentifier(role)}`,
      )
    }
  } finally {
    try {
      if (lockAcquired) await client.query('SELECT pg_advisory_unlock(1346454348, 5)')
    } finally {
      await client.end()
    }
  }
}

function quoteIdentifier(identifier) {
  return `"${identifier.replaceAll('"', '""')}"`
}

main().catch((error) => {
  console.error('Could not configure the restricted database role.', error)
  process.exitCode = 1
})
