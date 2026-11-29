# Travel Aid

Plan a vacation through a natural conversation and compare flights and hotels within a budget.

Product requirements and architecture decisions live in the wiki:

- [MVP Requirements](https://github.com/marcos-playground/travel-aid/wiki/MVP)
- [Architecture](https://github.com/marcos-playground/travel-aid/wiki/Architecture)
- [Fli dependency review](https://github.com/marcos-playground/travel-aid/wiki/Fli-Dependency-Review)

The first integration is flight search through [Fli](https://github.com/punitarani/fli)
(Python package `flights`, import `fli`). The FastAPI backend calls its pinned Python library
through an application-owned adapter. A LangGraph workflow uses OpenAI `gpt-6-luna` to interpret
chat messages, validates trip details, searches flights, and streams results to the homepage.
Anonymous plans and selections persist in PostgreSQL (Neon through Vercel). Hotel integration
follows the flight flow. PostHog links product events, AI traces and errors per anonymous plan.

## Repository layout

```text
apps/web/              Next.js + TypeScript frontend
apps/api/              Python + FastAPI backend (modular monolith)
packages/api-client/   TypeScript client generated from the FastAPI OpenAPI schema
.github/workflows/     CI
```

## Prerequisites

- Node.js 24 (see `.nvmrc`) and pnpm 11 (`corepack enable`)
- [uv](https://docs.astral.sh/uv/) (installs Python 3.12 automatically)

## Setup

```bash
pnpm install
cd apps/api && uv sync && cd ../..
cp apps/web/.env.example apps/web/.env.local
cp apps/api/.env.example apps/api/.env
```

To enable planning, connect Neon through Vercel and fill in `OPENAI_API_KEY` and pooled
`DATABASE_URL` in `apps/api/.env`. Optionally set direct `DATABASE_URL_UNPOOLED` for migrations;
the migration command falls back to `DATABASE_URL`. Then run:

```bash
cd apps/api
uv run migrate
```

Without credentials the homepage renders and reports planning as unavailable. No fake search
or process-local persistence is used as a production fallback. `/preview/results` remains the
separate sample flights-and-hotels screen.

## Development

Run the backend and frontend together from the repository root:

```bash
pnpm dev
```

Both servers share the terminal; press Ctrl+C to stop them.
You can also run either server individually:

```bash
pnpm dev:api   # FastAPI on http://127.0.0.1:8000 (docs at /docs)
pnpm dev:web   # Next.js on http://localhost:3000
```

The web app proxies `/api/*` to the backend, so the browser always talks to one origin.
Check the connection at http://localhost:3000/api/health.

### Tracing a planning turn locally (Arize Phoenix)

To debug a planning turn step by step, send its full trace to a local
[Phoenix](https://arize.com/docs/phoenix) server:

```bash
pnpm phoenix   # UI on http://localhost:6006; data stays in ~/.phoenix
```

Then set `PHOENIX_TRACING=true` in `apps/api/.env` and restart `pnpm dev`. Each chat turn
appears in the `travel-aid` project as one trace. The **Sessions** tab groups the turns of one
plan, so you can follow the whole user journey. Inside a turn:

| Span | Shows |
| --- | --- |
| `planning turn` | The user's text or form edit, then the final status, reply and picks |
| `ai: gather trip details` | The context sent to the model (local date, trip, preferences, recent messages, recommendations, offers) and the JSON it returned |
| `validate: accepted` / `rejected` | The accepted trip, the airports searched, and anything still missing |
| `search: cache decision` | Whether earlier results were reused, and why |
| `google flights: <cabin>` | Offers kept, rows rejected with a reason, and duplicate fares that were dropped |
| `google flights request: <sort>` | The filters sent to Fli, every Google Flights URL fetched (under Metadata), and the raw rows returned |
| `ai: curate <category>` | The options and context the curator saw, and its picks with reasons |
| `recommend: <category>` | The candidates, the final picks, and whether the rules or the model chose them |

The `ChatOpenAI` spans show the exact prompts, token counts and latency. Traces contain
unredacted user messages, so tracing only runs with `ENVIRONMENT=development`, never on Vercel.

## Common tasks

```bash
pnpm lint                  # lint the web app
pnpm typecheck             # type-check TypeScript packages
pnpm build                 # production build of the web app
pnpm generate:api-client   # regenerate the TypeScript client after backend API changes
pnpm --filter @travel-aid/web test  # stream decoder and analytics privacy tests (Node 24)
pnpm check                 # lint, types and tests for what your branch changed (vs origin/main)
pnpm e2e:db                # throwaway Postgres for e2e in Docker (once per boot)
pnpm e2e                   # Playwright against the production build on :3200 and the API on :8200
```

How changes are verified, and the rule for bug fixes, are in [AGENTS.md](AGENTS.md#verifying).

Backend checks run from `apps/api` (see its [README](apps/api/README.md)).

## Deployment (Vercel)

The repository deploys as **one Vercel project** using [Vercel Services](https://vercel.com/docs/services)
(beta), configured in the root [`vercel.json`](vercel.json):

| Service | Root        | Serves   | Built as                                                      |
| ------- | ----------- | -------- | ------------------------------------------------------------- |
| `web`   | `apps/web/` | `/*`     | Next.js, installed from the pnpm workspace root               |
| `api`   | `apps/api/` | `/api/*` | One Python function from `asgi:app`, dependencies from `uv.lock` |

Production keeps the same single origin as local development. Vercel routes `/api/*` to FastAPI
before Next.js sees the request, so the browser never calls the backend cross-origin and no CORS
setup is needed. The Next.js `/api` rewrite (driven by `API_URL`) only applies locally and is
skipped on Vercel. Both services deploy, preview and roll back together, so every preview pairs a
frontend with its matching backend.

[`apps/api/asgi.py`](apps/api/asgi.py) is the Vercel entrypoint. It re-exports
`travel_aid.main:app` because Vercel resolves entrypoints relative to `apps/api`, not `src/`.
FastAPI's `/docs` and `/openapi.json` are not under `/api`, so they are not public in deployments.

### Project settings

Configure these once in the Vercel dashboard:

- **Team:** the personal `marcoscocas-projects` team.
- **Root Directory:** the repository root (leave empty).
- **Framework Preset:** Services. Vercel only builds `services` when this preset is selected.
- **Node.js version:** 24.x.
- **Build, Install and Output commands:** leave empty, because each service builds itself.

pnpm needs no override. The lockfile installs with Vercel's pnpm, and pnpm 10 switches to the
version pinned in `packageManager` on its own.

### Environment variables

In Services mode, project environment variables are shared by both services. Server-side
secrets are visible to the Next.js server runtime too, but only variables prefixed
`NEXT_PUBLIC_` reach the browser.

| Variable      | Used by | Value on Vercel                                                     |
| ------------- | ------- | ------------------------------------------------------------------- |
| `ENVIRONMENT` | api     | `production` for Production, `preview` for Preview                  |
| `API_URL`     | web     | Leave unset. It is only for the local proxy to `uv run fastapi dev` |
| `OPENAI_API_KEY` | api | OpenAI server credential; never prefix with `NEXT_PUBLIC_` |
| `CHAT_MODEL` | api | `gpt-6-luna` (default) |
| `DATABASE_URL` | api | Neon pooled PostgreSQL connection, supplied by the Vercel integration |
| `DATABASE_URL_UNPOOLED` | migration | Neon direct connection; run `uv run migrate` before enabling planning |
| `WEB_ORIGIN` | api | Your frontend origin, e.g. `https://your-domain.example`; local default `http://localhost:3000` |

Use separate Neon branches and credentials for Preview and Production. Fli requires no API key.
Authentication and hotel-provider credentials come later. Additional planning settings are
listed in [`apps/api/.env.example`](apps/api/.env.example).

### Limits checked against the Vercel docs (October 2026)

- **Python:** 3.12, read from `apps/api/.python-version`. Vercel also supports 3.13 and 3.14.
- **Bundle size:** 500 MB uncompressed per function. Recheck bundle size after dependency changes.
  Tests and `src/` are excluded because the installed package is bundled.
- **Duration:** `maxDuration` is 300 s, the maximum on Hobby. Pro allows up to 800 s, and
  1800 s in beta. Raise it in `vercel.json` only together with a plan change. Work that must
  outlive a request needs durable execution, not a longer timeout.
- **Streaming:** enabled by default for Python functions. FastAPI lifespan shutdown gets at
  most 500 ms.

If the frontend and backend later need independent releases, split them into two Vercel
projects with Root Directories `apps/web` and `apps/api`. Then set `API_URL` on the web project
to the API's URL, and the existing Next.js rewrite proxies `/api/*` to it.
