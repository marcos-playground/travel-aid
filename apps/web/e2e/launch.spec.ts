import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

// On failure, attach and print the tail of the server logs written by scripts/serve-isolated.mjs.
test.afterEach(async ({}, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) return;
  for (const name of ["api", "web"]) {
    const text = await readFile(join(__dirname, "../.e2e/logs", `${name}.log`), "utf8").catch(() => "(no log)");
    const tail = text.split("\n").slice(-80).join("\n");
    await testInfo.attach(`${name}.log`, { body: tail, contentType: "text/plain" });
    console.log(`--- last ${name} log lines ---\n${tail}`);
  }
});

// Launch smoke test: the built app restores a session from PostgreSQL, sends a trip edit through
// the /api proxy, and renders the streamed reply. A form edit needs neither OpenAI nor Fli.
test("a trip edit round-trips through the API into the chat", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Find your flight" })).toBeVisible();

  const from = page.getByRole("button", { name: /^From/ });
  await from.click();
  await page.getByLabel("Leaving from").fill("SDQ");
  await page.getByRole("button", { name: "Save" }).click();

  // Written by the API's validation step, then streamed back over SSE.
  await expect(page.getByText(/^Please provide your destination airport/)).toBeVisible();
  await expect(from).toContainText("SDQ");
  // Scoped to <main>: Next.js renders its own empty route-announcer alert outside it.
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
});
