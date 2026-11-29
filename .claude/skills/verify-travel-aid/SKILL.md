---
name: verify-travel-aid
description: "Launch, drive and capture evidence from Travel Aid's web planner (Next.js + FastAPI) against an isolated local database. Use to prove a user-visible change works in the real app, or to reproduce a bug a user reported."
---

# Verify Travel Aid

The surface is the web planner at `/`: trip tags (From, To, Dates, Adults, Flight budget), a chat, and flight results. Behind it, Next.js proxies `/api/*` to FastAPI, which stores sessions in PostgreSQL, calls OpenAI to read chat messages, and searches Google Flights through Fli.

## Launch

From the repo root, on Node 24 (`fnm use` reads `.nvmrc`):

```bash
pnpm e2e:db           # once per boot: throwaway Postgres 17 in Docker on 127.0.0.1:55432 (needs Docker running)
pnpm serve:isolated   # builds the web app, migrates the DB, serves web on :3200 and API on :8200
```

Run `pnpm serve:isolated` as a background process and keep its ID; cleanup needs it.

- State: the `travel-aid-e2e-postgres` container. Its storage is tmpfs, so data is gone when it stops. The launcher runs the API from an empty temp dir, so `apps/api/.env` (the Neon URL and the OpenAI key) is never read. The web build goes to `apps/web/.next/isolated` with analytics off.
- Never drive `localhost:3000` / `:8000`. Those are the developer's `pnpm dev`, backed by their Neon database.
- Seed data: none. Each new browser context gets a new cookie and an empty session. To get a trip into a given state, drive it there through the tags.
- Ready when `http://localhost:3200/api/health` returns `{"status":"ok"}`. That only answers once the web server, its proxy and the API are all up.
- Each code change needs a relaunch, because it serves a production build. Pass `E2E_SKIP_BUILD=1` only when you changed nothing under `apps/web` or `packages/`.
- If `next build` stops with a "known security vulnerability" upgrade notice, run the same command again. Next.js 16.4.3 stops every other build it detects is agent-driven; the rerun continues.
- Only one isolated instance runs at a time. To run a second one, set `E2E_WEB_PORT` and `E2E_API_PORT`.

## Doctor

```bash
pnpm doctor   # web serves /, /api proxies to the API, the API stores a session in Postgres
```

Run it before the first drive and again after anything surprising. It writes one empty session to the throwaway DB, and it refuses to target `:3000`.

## Drive

Tool: the harness's browser tool if it has one, otherwise a throwaway Playwright script. Put the script in `apps/web/.e2e/`, which is gitignored and can resolve `@playwright/test`, and run it with `node`.

- No sign-in. The planner is anonymous: a `travel_aid_session` cookie holds the plan. Use a fresh browser context to get a fresh plan.
- Use roles and labels: tag buttons are named by their label (`/^From/`, `/^To/`). Editors are labelled `Leaving from` and `Going to`, and save with `Save`. The chat box is `Message`. Status lines use `role="status"`, and planner errors use `role="alert"` inside `<main>` (Next.js also renders an empty `alert` outside it).
- Open screens by URL: `/` (the planner), `/preview/flights` and `/preview/results` (static sample data, no backend).
- Tag edits wait 350 ms, then send a turn with no text. The API validates it, saves it and replies, without calling OpenAI. Chat text goes through OpenAI.

## Stand-ins

- **OpenAI** (chat messages, flight curation): there is no fake. Leave `E2E_OPENAI_API_KEY` unset; then a chat message ends with "I couldn't finish that request…", and curation falls back to the deterministic rules. Drive through the tags instead. Set `E2E_OPENAI_API_KEY` only when the change depends on how the model reads a message, because it costs money.
- **Google Flights via Fli** (search): there is no fake or replay. A complete trip (From, To, Dates, Adults) runs a live search: it is free but slow (up to 75 s) and can be rate-limited. For purely visual work on results, use `/preview/flights` instead. The API tests in `apps/api/tests/test_planning.py` cover search logic with stubbed Fli results.
- **PostgreSQL / Neon**: the local container above.
- **PostHog and Phoenix**: the launcher forces both off.

## Evidence

- Save screenshots and videos to `apps/web/.e2e/evidence/` (gitignored), or the scratchpad. Upload them to the PR. Never commit them.
- Capture the action and the resulting state (for example, the tag being edited, then the reply), not just the final screen.
- Check side effects in the DB, not just the screen:
  `docker exec travel-aid-e2e-postgres psql -U travel_aid_test -d travel_aid_e2e -c "select revision, state->'trip', jsonb_array_length(state->'messages') from planning_sessions order by expires_at desc limit 3"`
- Server logs: `apps/web/.e2e/logs/api.log` and `web.log` (rewritten on each launch).
- UI change: before/after screenshots. Motion or timing: a short video.

## Cleanup

- Stop the `pnpm serve:isolated` process you started (SIGINT/SIGTERM). It stops both servers and deletes its temp dir. Never kill by process name or port: the developer's `pnpm dev` runs alongside it.
- `docker stop travel-aid-e2e-postgres` when you're done for the session. That deletes its data.
- Keep the evidence. Do not tear down while the user is still inspecting. The end of a turn is not teardown.
