import { NextResponse } from "next/server";
import mysql, { type RowDataPacket } from "mysql2/promise";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type MysqlError = Error & { code?: string; errno?: number };

function friendlyError(error: MysqlError) {
  const code = error.code;
  const message = error.message.toLowerCase();

  if (message.includes("mysql_url is not configured")) {
    return {
      message: "MYSQL_URL is not configured.",
      hint: "Add MYSQL_URL to .env locally or to the deployment host's server environment variables.",
    };
  }
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") {
    return {
      message: "The MySQL hostname could not be resolved.",
      hint: "Use the remote MySQL hostname supplied by the cPanel provider, not 127.0.0.1 unless the app is on that same server.",
    };
  }
  if (code === "ECONNREFUSED") {
    return {
      message: "The MySQL server refused the connection.",
      hint: "Confirm the hostname and port. A service bound to 127.0.0.1 is not directly reachable from an externally hosted app.",
    };
  }
  if (code === "EACCES" || code === "EPERM") {
    return {
      message: "The operating environment denied the MySQL socket connection.",
      hint: "The app host or its sandbox blocks this network connection. Confirm outbound TCP access to port 3306; 127.0.0.1 only targets the app host itself.",
    };
  }
  if (code === "ETIMEDOUT" || message.includes("timeout")) {
    return {
      message: "The MySQL connection timed out.",
      hint: "Allowlist this app host's outbound IP in Remote MySQL and confirm that port 3306 is exposed by the hosting provider.",
    };
  }
  if (code === "ER_ACCESS_DENIED_ERROR") {
    return {
      message: "MySQL rejected the username, password, or source host.",
      hint: "Check the cPanel-prefixed username, its database privileges, the password, and the Remote MySQL host allowlist.",
    };
  }
  if (code === "ER_BAD_DB_ERROR") {
    return {
      message: "The requested MySQL database does not exist.",
      hint: "Use the full cPanel-prefixed database name shown under MySQL Databases.",
    };
  }
  if (code === "ER_HOST_NOT_PRIVILEGED" || code === "ER_HOST_IS_BLOCKED") {
    return {
      message: "MySQL does not permit connections from this host.",
      hint: "Add the app server's public outbound IP under cPanel's Remote MySQL settings.",
    };
  }
  if (message.includes("ssl") || message.includes("certificate")) {
    return {
      message: "The MySQL TLS/SSL negotiation failed.",
      hint: "Try MYSQL_SSL_MODE=require. Use verify-full only when the provider supplies a trusted matching certificate.",
    };
  }
  return {
    message: "MySQL could not complete the connection.",
    hint: "Review the server log, then verify the remote hostname, port, database, user privileges, TLS setting, and Remote MySQL allowlist.",
  };
}

function decodeUrlPart(value: string, label: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new Error(`MYSQL_URL contains invalid URL encoding in the ${label}.`);
  }
}

export async function POST() {
  const connectionString = process.env.MYSQL_URL;
  const sslMode = (process.env.MYSQL_SSL_MODE ?? "require").toLowerCase();
  const parsedTimeout = Number(process.env.MYSQL_CONNECT_TIMEOUT_MS ?? 8000);
  const connectTimeout = Number.isFinite(parsedTimeout)
    ? Math.min(Math.max(parsedTimeout, 1000), 30000)
    : 8000;

  if (!connectionString) {
    const friendly = friendlyError(new Error("MYSQL_URL is not configured"));
    return NextResponse.json({ ok: false, ...friendly }, { status: 503 });
  }

  let url: URL;
  try {
    url = new URL(connectionString);
    if (url.protocol !== "mysql:") throw new Error("MYSQL_URL must start with mysql://");
  } catch (error) {
    return NextResponse.json({
      ok: false,
      message: "MYSQL_URL is invalid.",
      hint: error instanceof Error ? error.message : "Use mysql://USER:PASSWORD@HOST:3306/DATABASE.",
    }, { status: 503 });
  }

  const startedAt = performance.now();
  let connection: mysql.Connection | undefined;

  try {
    connection = await mysql.createConnection({
      host: url.hostname,
      port: url.port ? Number(url.port) : 3306,
      user: decodeUrlPart(url.username, "username"),
      password: decodeUrlPart(url.password, "password"),
      database: decodeUrlPart(url.pathname.slice(1), "database name"),
      connectTimeout,
      ssl: sslMode === "disable" ? undefined : { rejectUnauthorized: sslMode === "verify-full" },
    });

    const [rows] = await connection.query<(RowDataPacket & {
      database: string;
      username: string;
      hostname: string;
      port: number;
      version: string;
    })[]>(`
      SELECT
        DATABASE() AS database,
        CURRENT_USER() AS username,
        @@hostname AS hostname,
        @@port AS port,
        VERSION() AS version
    `);
    const [sslRows] = await connection.query<(RowDataPacket & { Value: string })[]>(
      "SHOW STATUS LIKE 'Ssl_cipher'",
    );
    const row = rows[0];

    return NextResponse.json({
      ok: true,
      message: "MySQL connection established",
      details: {
        database: row.database,
        user: row.username,
        server: `${row.hostname}:${row.port}`,
        version: `MySQL/MariaDB ${row.version}`,
        ssl: Boolean(sslRows[0]?.Value),
        latencyMs: Math.round(performance.now() - startedAt),
        checkedAt: new Date().toISOString(),
      },
    });
  } catch (unknownError) {
    const error = unknownError as MysqlError;
    console.error("MySQL probe failed:", error.message, error.code ?? "NO_CODE");
    const friendly = friendlyError(error);
    return NextResponse.json(
      { ok: false, ...friendly, code: error.code ?? (error.errno ? String(error.errno) : undefined) },
      { status: 502 },
    );
  } finally {
    await connection?.end().catch(() => undefined);
  }
}
