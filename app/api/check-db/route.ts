import { NextResponse } from "next/server";
import { Client } from "pg";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PgError = Error & { code?: string };

function getSslConfig(mode: string) {
  if (mode === "disable") return false;
  if (mode === "verify-full") return { rejectUnauthorized: true };
  return { rejectUnauthorized: false };
}

function friendlyError(error: PgError) {
  const code = error.code;
  const message = error.message.toLowerCase();

  if (message.includes("database_url is not configured")) {
    return {
      message: "DATABASE_URL is not configured.",
      hint: "Copy .env.example to .env.local locally, or add DATABASE_URL in your hosting provider's environment settings.",
    };
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return {
      message: "The database hostname could not be resolved.",
      hint: "Use the remote PostgreSQL hostname from your cPanel provider, not localhost.",
    };
  }
  if (code === "ECONNREFUSED") {
    return {
      message: "The database server refused the connection.",
      hint: "Confirm the hostname and port, and ask the cPanel host whether remote PostgreSQL connections are enabled.",
    };
  }
  if (code === "ETIMEDOUT" || message.includes("timeout")) {
    return {
      message: "The database connection timed out.",
      hint: "Allowlist this app host's outbound IP in cPanel and confirm that port 5432 is open to it.",
    };
  }
  if (code === "28P01") {
    return {
      message: "PostgreSQL rejected the username or password.",
      hint: "Check the cPanel-prefixed database username and URL-encode special characters in the password.",
    };
  }
  if (code === "3D000") {
    return {
      message: "The requested database does not exist.",
      hint: "Use the full cPanel-prefixed database name shown under PostgreSQL Databases.",
    };
  }
  if (code === "28000" || message.includes("pg_hba.conf")) {
    return {
      message: "The server does not allow this host or user.",
      hint: "Add the app server's outbound IP to cPanel's remote database access list, or ask the hosting provider to allow it.",
    };
  }
  if (message.includes("ssl") || message.includes("certificate")) {
    return {
      message: "The TLS/SSL negotiation failed.",
      hint: "Try DATABASE_SSL_MODE=require. Use verify-full only with a trusted certificate matching the hostname.",
    };
  }
  return {
    message: "PostgreSQL could not complete the connection.",
    hint: "Review the server logs for the full error, then verify the cPanel hostname, database, user, TLS setting, and IP allowlist.",
  };
}

export async function POST() {
  const connectionString = process.env.DATABASE_URL;
  const sslMode = (process.env.DATABASE_SSL_MODE ?? "require").toLowerCase();
  const parsedTimeout = Number(process.env.DATABASE_CONNECT_TIMEOUT_MS ?? 8000);
  const connectionTimeoutMillis = Number.isFinite(parsedTimeout)
    ? Math.min(Math.max(parsedTimeout, 1000), 30000)
    : 8000;

  if (!connectionString) {
    const friendly = friendlyError(new Error("DATABASE_URL is not configured"));
    return NextResponse.json({ ok: false, ...friendly }, { status: 503 });
  }

  const client = new Client({
    connectionString,
    ssl: getSslConfig(sslMode),
    connectionTimeoutMillis,
    query_timeout: connectionTimeoutMillis,
    application_name: "cpanel-postgres-check",
  });
  const startedAt = performance.now();

  try {
    await client.connect();
    const result = await client.query<{
      database: string;
      username: string;
      server_address: string | null;
      server_port: number | null;
      version: string;
      ssl: boolean;
    }>(`
      SELECT
        current_database() AS database,
        current_user AS username,
        inet_server_addr()::text AS server_address,
        inet_server_port() AS server_port,
        current_setting('server_version') AS version,
        COALESCE((SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()), false) AS ssl
    `);
    const row = result.rows[0];

    return NextResponse.json({
      ok: true,
      message: "Connection established",
      details: {
        database: row.database,
        user: row.username,
        server: row.server_address
          ? `${row.server_address}${row.server_port ? `:${row.server_port}` : ""}`
          : "local socket",
        version: `PostgreSQL ${row.version}`,
        ssl: row.ssl,
        latencyMs: Math.round(performance.now() - startedAt),
        checkedAt: new Date().toISOString(),
      },
    });
  } catch (unknownError) {
    const error = unknownError as PgError;
    console.error("PostgreSQL probe failed:", error.message, error.code ?? "NO_CODE");
    const friendly = friendlyError(error);
    return NextResponse.json(
      { ok: false, ...friendly, code: error.code },
      { status: 502 },
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}
