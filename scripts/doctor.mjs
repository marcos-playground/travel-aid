#!/usr/bin/env node
// Is the isolated instance worth driving? Checks the web server, its /api proxy to the API, and
// session storage in PostgreSQL. Writes one anonymous session row to the throwaway database.
// Usage: node scripts/doctor.mjs [webUrl]   (default http://localhost:3200)
const base = (process.argv[2] ?? `http://localhost:${process.env.E2E_WEB_PORT ?? "3200"}`).replace(/\/$/, "");
if (/:3000$/.test(base)) {
  console.error("Refusing http://localhost:3000: that is the developer's `pnpm dev`, backed by Neon.");
  process.exit(1);
}
let failed = false;

async function check(label, run) {
  try {
    console.log(`ok   ${label}: ${await run()}`);
  } catch (error) {
    failed = true;
    console.log(`FAIL ${label}: ${error instanceof Error ? error.message : error}`);
  }
}

await check("web serves the planner", async () => {
  const response = await fetch(`${base}/`);
  const html = await response.text();
  if (!response.ok || !html.includes("Travel Aid")) throw new Error(`HTTP ${response.status}`);
  return `HTTP ${response.status}`;
});
await check("web proxies /api to the API", async () => {
  const response = await fetch(`${base}/api/health`);
  const body = await response.json();
  if (body.status !== "ok") throw new Error(JSON.stringify(body));
  return JSON.stringify(body);
});
await check("API stores a planning session", async () => {
  const response = await fetch(`${base}/api/planning/session`, { method: "POST", headers: { Origin: base } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`HTTP ${response.status} ${body.detail ?? ""}`);
  return `revision ${body.revision}, ${body.messages.length} messages`;
});

process.exit(failed ? 1 : 0);
