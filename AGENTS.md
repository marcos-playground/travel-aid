# Travel Aid

Requirements and architecture live in the [wiki](https://github.com/marcos-playground/travel-aid/wiki); setup and commands are in the [README](README.md). Use Node 24 (`.nvmrc`).

## Verifying

- Before you push, run `pnpm check`. It runs lint, types and tests for the packages your branch changes, compared with `origin/main`. Do not run repo-wide suites by hand; CI owns them.
- While you iterate, run one file: `cd apps/api && uv run pytest tests/test_planning.py -k <name>`, or `node --test apps/web/tests/<name>.test.mjs`.
- **Every logic bug fix adds a test to the PR that fails without the fix and passes with it.** This covers logic, data, state, component behavior and whole-app bugs. Write the test first, run it on the unfixed code and watch it fail for the reason the bug describes, then apply the fix and watch it pass. No test, no bug fix. Purely visual bugs are the exception: before/after screenshots are their proof.
- Every change ships proof. Test at the lowest layer that fails without the change:

  | Change | Proof |
  |---|---|
  | Logic, data or state bug | A unit test that fails before the fix: `apps/api/tests/` (pytest) or `apps/web/tests/` (`node --test`) |
  | One component (focus, keyboard, layout) | No component runner yet: an e2e test in `apps/web/e2e/` |
  | Bug only visible with the whole app running (proxy, sessions, SSE streaming, startup, migrations) | An e2e test in `apps/web/e2e/` that fails before the fix |
  | Purely visual (spacing, colour, alignment) | Before/after screenshots; no test |
  | Refactor | The existing tests |

- Use an e2e test only when nothing lower reproduces the bug. Run them with `pnpm e2e:db` (once; needs Docker), then `pnpm e2e`.
- User-visible changes get one pass in the real app with the `verify-travel-aid` skill (`.claude/skills/verify-travel-aid/`). Put before/after screenshots in the PR, and a short video for motion or timing. Upload evidence; never commit it. "Tests pass" is not evidence.
- No OpenAI or Google Flights fakes exist. Drive through the trip tags, which skip the model; use `/preview/flights` for results UI. Use the real OpenAI or Fli only when the change depends on their behavior.
- A failing test is a finding. Never weaken a test, an assertion or a scenario to make it pass.
- No sleeps, retries or per-test timeouts to make a test pass. Wait on the event or state that marks the milestone.
- Never run against real user data: not the Neon `DATABASE_URL`, not `pnpm dev` on :3000. Kill only processes you started.
- If the `verify-travel-aid` skill or a doc is wrong, fix it in the same PR.
- Write down only what the code cannot tell a reader. Prefer a test or a lint rule to a paragraph.
