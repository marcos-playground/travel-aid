#!/usr/bin/env node
// Build and serve the production web app plus the API on their own ports, against a throwaway
// local PostgreSQL. Used by the Playwright smoke test and the verify-travel-aid skill.
//
// Isolation, on purpose:
// - The API runs from an empty temp directory, so apps/api/.env (the Neon URL, the OpenAI key,
//   PostHog) is never loaded. Only the variables set below reach it.
// - The web build goes to .next/isolated with analytics off, so `pnpm build` output is untouched.
// - E2E_DATABASE_URL must point at localhost; it never falls back to DATABASE_URL.
//
// Env: E2E_DATABASE_URL, E2E_WEB_PORT (3200), E2E_API_PORT (8200), E2E_SKIP_BUILD=1,
// E2E_OPENAI_API_KEY (unset: chat messages fail fast; form edits still work).
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const web = join(root, "apps/web");
const api = join(root, "apps/api");
const databaseUrl =
  process.env.E2E_DATABASE_URL ??
  "postgresql://travel_aid_test:local_test_only@127.0.0.1:55432/travel_aid_e2e";
const webPort = process.env.E2E_WEB_PORT ?? "3200";
const apiPort = process.env.E2E_API_PORT ?? "8200";
const logDir = join(web, ".e2e/logs");

const host = new URL(databaseUrl).hostname;
if (!["127.0.0.1", "localhost", "::1"].includes(host)) {
  console.error(`E2E_DATABASE_URL must point at a local throwaway database, not ${host}.`);
  process.exit(1);
}

mkdirSync(logDir, { recursive: true });
const state = mkdtempSync(join(tmpdir(), "travel-aid-isolated-"));
const apiEnv = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  ENVIRONMENT: "test",
  DATABASE_URL: databaseUrl,
  DATABASE_URL_UNPOOLED: databaseUrl,
  OPENAI_API_KEY: process.env.E2E_OPENAI_API_KEY ?? "",
  WEB_ORIGIN: `http://localhost:${webPort}`,
  POSTHOG_ENABLED: "false",
  PHOENIX_TRACING: "false",
};
const webEnv = {
  ...process.env,
  API_URL: `http://127.0.0.1:${apiPort}`,
  NEXT_DIST_DIR: ".next/isolated",
  NEXT_PUBLIC_POSTHOG_ENABLED: "false",
  NEXT_TELEMETRY_DISABLED: "1",
};

function step(label, command, args, options) {
  console.log(`[isolated] ${label}`);
  const result = spawnSync(command, args, { stdio: "inherit", ...options });
  if (result.status !== 0) {
    rmSync(state, { recursive: true, force: true });
    process.exit(result.status ?? 1);
  }
}

const uv = ["run", "--project", api];
step("migrate", "uv", [...uv, "migrate"], { cwd: state, env: apiEnv });
if (process.env.E2E_SKIP_BUILD !== "1") {
  // The /api proxy target is fixed at build time, so this build is tied to apiPort.
  step(`build web for API on ${apiPort}`, "pnpm", ["exec", "next", "build"], { cwd: web, env: webEnv });
}

const children = [];
function serve(name, command, args, options) {
  const log = createWriteStream(join(logDir, `${name}.log`));
  const child = spawn(command, args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", (chunk) => {
      log.write(chunk);
      process.stdout.write(`[${name}] ${chunk}`);
    });
  }
  child.on("exit", (code, signal) => {
    console.log(`[isolated] ${name} exited (${signal ?? code})`);
    shutdown(code ?? 1);
  });
  children.push(child);
}

// Node exits once both children are gone; force-kill any child still up after 10 s.
let stopping = false;
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) if (child.exitCode === null) child.kill("SIGTERM");
  setTimeout(() => {
    for (const child of children) if (child.exitCode === null) child.kill("SIGKILL");
  }, 10_000).unref();
}
process.on("exit", () => rmSync(state, { recursive: true, force: true }));
process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

serve("api", "uv", [...uv, "uvicorn", "travel_aid.main:app", "--host", "127.0.0.1", "--port", apiPort], {
  cwd: state,
  env: apiEnv,
});
serve("web", "pnpm", ["exec", "next", "start", "-p", webPort], { cwd: web, env: webEnv });
console.log(`[isolated] logs in ${logDir}; ready when http://localhost:${webPort}/api/health answers`);
