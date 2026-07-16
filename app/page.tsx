import ConnectionTester from "./connection-tester";

export default function Home() {
  return (
    <main>
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      <section className="shell">
        <nav className="topbar" aria-label="Application header">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            <span>DB / REMOTE</span>
          </div>
          <span className="server-badge">
            <span className="pulse-dot" /> server-side probe
          </span>
        </nav>

        <div className="hero-grid">
          <div className="intro">
            <p className="eyebrow">Connection diagnostics</p>
            <h1>
              Can this server reach
              <span> your database?</span>
            </h1>
            <p className="lede">
              A focused connectivity check for PostgreSQL or MySQL/MariaDB hosted in cPanel.
              Your credentials stay in server environment variables—never in the browser.
            </p>

            <div className="flow" aria-label="Connection route">
              <div className="flow-node">
                <span className="node-icon">01</span>
                <div>
                  <strong>This app</strong>
                  <small>external host</small>
                </div>
              </div>
              <span className="flow-line"><i /></span>
              <div className="flow-node">
                <span className="node-icon">02</span>
                <div>
                  <strong>cPanel</strong>
                  <small>Postgres / MySQL</small>
                </div>
              </div>
            </div>
          </div>

          <ConnectionTester />
        </div>

        <footer>
          <span>READ-ONLY TEST</span>
          <span className="footer-line" />
          <span>SELECT 1 + SERVER METADATA</span>
        </footer>
      </section>
    </main>
  );
}
