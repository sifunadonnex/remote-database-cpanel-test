"use client";

import { useState } from "react";

type ProbeDetails = {
  database: string;
  user: string;
  server: string;
  version: string;
  ssl: boolean;
  latencyMs: number;
  checkedAt: string;
};

type ProbeResponse =
  | { ok: true; message: string; details: ProbeDetails }
  | { ok: false; message: string; hint: string; code?: string };

export default function ConnectionTester() {
  const [engine, setEngine] = useState<"postgres" | "mysql">("postgres");
  const [state, setState] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [result, setResult] = useState<ProbeResponse | null>(null);

  function chooseEngine(nextEngine: "postgres" | "mysql") {
    if (state === "loading") return;
    setEngine(nextEngine);
    setState("idle");
    setResult(null);
  }

  async function runProbe() {
    setState("loading");
    setResult(null);

    try {
      const endpoint = engine === "postgres" ? "/api/check-db" : "/api/check-mysql";
      const response = await fetch(endpoint, { method: "POST" });
      const data = (await response.json()) as ProbeResponse;
      setResult(data);
      setState(data.ok ? "success" : "error");
    } catch {
      setResult({
        ok: false,
        message: "The diagnostic endpoint did not respond.",
        hint: "Check the app deployment logs and confirm the server is running.",
      });
      setState("error");
    }
  }

  const configMissing =
    state === "error" && result && !result.ok && result.message.includes("configured");

  return (
    <section className={`tester-card state-${state}`} aria-live="polite">
      <div className="card-header">
        <div>
          <p className="card-kicker">Live diagnostic</p>
          <h2>{engine === "postgres" ? "PostgreSQL" : "MySQL / MariaDB"} probe</h2>
        </div>
        <span className="status-light" title={state} />
      </div>

      <div className="engine-tabs" role="group" aria-label="Database engine">
        <button
          type="button"
          className={engine === "postgres" ? "active" : ""}
          aria-pressed={engine === "postgres"}
          onClick={() => chooseEngine("postgres")}
        >
          PostgreSQL <small>5432</small>
        </button>
        <button
          type="button"
          className={engine === "mysql" ? "active" : ""}
          aria-pressed={engine === "mysql"}
          onClick={() => chooseEngine("mysql")}
        >
          MySQL <small>3306</small>
        </button>
      </div>

      <div className="config-row">
        <span>Configuration</span>
        <strong>
          <i className={configMissing ? "off" : ""} />
          server environment
        </strong>
      </div>

      {state === "idle" && (
        <div className="result-panel idle-panel">
          <div className="terminal-icon" aria-hidden="true">&gt;_</div>
          <p>Ready to send one read-only query to {engine === "postgres" ? "PostgreSQL" : "MySQL/MariaDB"}.</p>
          <small>No tables or application data will be accessed.</small>
        </div>
      )}

      {state === "loading" && (
        <div className="result-panel loading-panel">
          <div className="loader"><span /><span /><span /></div>
          <p>Opening a secure connection…</p>
          <small>DNS → TCP → TLS → authentication → query</small>
        </div>
      )}

      {result?.ok && state === "success" && (
        <div className="result-panel success-panel">
          <div className="result-title">
            <span className="checkmark">✓</span>
            <div>
              <strong>{result.message}</strong>
              <small>Completed in {result.details.latencyMs} ms</small>
            </div>
          </div>
          <dl>
            <div><dt>Server</dt><dd>{result.details.server}</dd></div>
            <div><dt>Database</dt><dd>{result.details.database}</dd></div>
            <div><dt>User</dt><dd>{result.details.user}</dd></div>
            <div><dt>TLS</dt><dd>{result.details.ssl ? "encrypted" : "not encrypted"}</dd></div>
            <div className="wide"><dt>Version</dt><dd>{result.details.version}</dd></div>
          </dl>
        </div>
      )}

      {result && !result.ok && state === "error" && (
        <div className="result-panel error-panel">
          <div className="result-title">
            <span className="error-mark">!</span>
            <div>
              <strong>{result.message}</strong>
              {result.code && <small>Error code: {result.code}</small>}
            </div>
          </div>
          <p className="hint">{result.hint}</p>
        </div>
      )}

      <button className="probe-button" type="button" onClick={runProbe} disabled={state === "loading"}>
        <span>{state === "loading" ? "Testing connection" : "Run connection test"}</span>
        <span className="button-arrow" aria-hidden="true">↗</span>
      </button>

      <p className="security-note">
        <span>◆</span> Credentials are read only by the deployed server.
      </p>
    </section>
  );
}
