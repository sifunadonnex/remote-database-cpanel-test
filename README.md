# cPanel PostgreSQL Reachability Check

A small Next.js app that tests whether its **server** can reach PostgreSQL or MySQL/MariaDB hosted by a cPanel provider. It performs read-only metadata queries and displays a useful diagnosis without exposing database credentials to the browser.

## What it tests

1. DNS resolution of the database hostname
2. TCP reachability to PostgreSQL (normally port `5432`)
3. TLS negotiation
4. Database authentication and access
5. A read-only `SELECT` query

The query returns only the active database/user, PostgreSQL version, server address, and whether TLS is active. It does not inspect application tables.

## Run locally

Requirements: Node.js 20.9 or newer.

```powershell
pnpm.cmd install
Copy-Item .env.example .env.local
pnpm.cmd dev
```

Edit `.env.local`, then open `http://localhost:3000`.

## Environment variables

```dotenv
DATABASE_URL=postgresql://CPANEL_USER_DB_USER:PASSWORD@DB_HOST:5432/CPANEL_USER_DB_NAME
DATABASE_SSL_MODE=require
DATABASE_CONNECT_TIMEOUT_MS=8000

MYSQL_URL=mysql://CPANEL_USER_DB_USER:PASSWORD@DB_HOST:3306/CPANEL_USER_DB_NAME
MYSQL_SSL_MODE=require
MYSQL_CONNECT_TIMEOUT_MS=8000
```

- `DATABASE_URL` is required. URL-encode characters such as `@`, `:`, `/`, `#`, and `%` when they occur in the username or password.
- `DATABASE_SSL_MODE` can be `require`, `verify-full`, or `disable`. Start with `require` for most shared cPanel hosts. `verify-full` validates the certificate and hostname; `disable` should only be used if the provider explicitly requires an unencrypted connection.
- `DATABASE_CONNECT_TIMEOUT_MS` is optional and is restricted to 1–30 seconds.
- `MYSQL_URL` configures the separate MySQL/MariaDB test. Use the database and user names shown in cPanel's **MySQL Databases** area.
- `MYSQL_SSL_MODE` accepts the same three values. If the provider only permits a local unencrypted connection through an SSH tunnel, use `disable`.

Never prefix a variable with `NEXT_PUBLIC_`; doing so would expose it to browser code. Never commit `.env.local`.

## cPanel preparation

The exact menus depend on the hosting provider.

1. Open **PostgreSQL Databases** in cPanel.
2. Create a database and database user, then grant that user access to the database.
3. Record the full names. cPanel commonly prefixes both with the account name, such as `account_appdb`.
4. Find the provider's remote database hostname. `localhost` refers to the external app server after deployment, so it is usually wrong here.
5. Enable remote PostgreSQL access or ask the hosting provider to do it. Add the external app host's **outbound IP address** to the allowlist.
6. Confirm the PostgreSQL port (usually `5432`) and whether TLS is required.

For MySQL/MariaDB, use cPanel's **Remote MySQL** section and the provider's remote MySQL hostname, normally on port `3306`. A database address of `127.0.0.1` works only when this Next.js server runs on the same machine, or when an SSH tunnel maps a local port to the cPanel host.

Some serverless platforms use changing outbound IP addresses. If cPanel requires an IP allowlist, use a deployment plan with a static outbound IP, a network proxy with a stable egress IP, or a conventional VPS/container host.

## Deploy outside cPanel

Deploy as a normal Next.js Node application to a Node-capable VPS, container platform, or Next.js hosting provider, and add the three variables above in that provider's environment settings. Do not place the password in build logs or source control.

After deployment, open the app and select **Run connection test**. If it times out, the most common cause is the remote-access firewall or missing outbound-IP allowlist entry rather than the application itself.

## Security note

This is a diagnostic tool. Once the test succeeds, protect or remove the public endpoint before using the project as the base of a real app. The database user should have only the permissions the eventual application needs.
